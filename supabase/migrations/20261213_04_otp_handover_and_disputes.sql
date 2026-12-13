-- ====================================================================
-- SECOND SHELF - Migration 04: OTP Handover Verification & Immutable Dispute Evidence
-- Safe, Additive, Reversible Migration
-- ====================================================================

-- 1. Transaction-Specific Single-Use Hashed Handover OTPs
CREATE TABLE IF NOT EXISTS public.handover_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  book_request_id UUID NOT NULL REFERENCES public.book_requests(id) ON DELETE CASCADE,
  seller_user_id UUID NOT NULL REFERENCES public.profiles(id),
  stall_user_id UUID NOT NULL REFERENCES public.profiles(id),
  otp_hash TEXT NOT NULL,
  otp_salt TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'owner_verified', 'completed', 'expired', 'locked', 'cancelled')),
  owner_verified_at TIMESTAMPTZ,
  seller_confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handover_otps_trx ON public.handover_otps(transaction_id, status);
ALTER TABLE public.handover_otps ENABLE ROW LEVEL SECURITY;

-- IMPORTANT: Never expose otp_hash or otp_salt directly to stall_user_id or anonymous callers
DROP POLICY IF EXISTS "Seller can view own handover metadata" ON public.handover_otps;
CREATE POLICY "Seller can view own handover metadata" ON public.handover_otps
  FOR SELECT TO authenticated USING (seller_user_id = auth.uid() OR public.is_admin());

-- 2. Handover OTP Audit Events
CREATE TABLE IF NOT EXISTS public.handover_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  book_request_id UUID REFERENCES public.book_requests(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id),
  event_type TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.handover_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Handover events participants select" ON public.handover_events;
CREATE POLICY "Handover events participants select" ON public.handover_events
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id AND (t.user_id = auth.uid() OR t.partner_user_id = auth.uid() OR public.is_admin())
    )
  );

-- 3. Immutable Dispute Evidence Snapshots
CREATE TABLE IF NOT EXISTS public.dispute_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('book', 'scrap')),
  request_id UUID NOT NULL,
  seller_details_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  original_photos_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_assessment_snapshot JSONB DEFAULT '{}'::jsonb,
  stall_inspection_snapshot JSONB DEFAULT '{}'::jsonb,
  agreed_price NUMERIC(10, 2),
  handover_status TEXT,
  otp_audit_snapshot JSONB DEFAULT '[]'::jsonb,
  dispute_reason TEXT NOT NULL,
  admin_decision TEXT CHECK (admin_decision IN ('pending', 'favor_seller', 'favor_partner', 'split_settlement', 'dismissed')) DEFAULT 'pending',
  decision_notes TEXT,
  decided_by UUID REFERENCES public.profiles(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.dispute_evidence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dispute evidence view" ON public.dispute_evidence;
CREATE POLICY "Dispute evidence view" ON public.dispute_evidence
  FOR SELECT TO authenticated USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND (c.filed_by = auth.uid() OR c.against_user_id = auth.uid()))
  );

DROP POLICY IF EXISTS "Dispute evidence insert" ON public.dispute_evidence;
CREATE POLICY "Dispute evidence insert" ON public.dispute_evidence
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.filed_by = auth.uid())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Dispute evidence admin decision" ON public.dispute_evidence;
CREATE POLICY "Dispute evidence admin decision" ON public.dispute_evidence
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Immutability Trigger: Nobody (even Admin) can overwrite original submitted evidence snapshots
CREATE OR REPLACE FUNCTION public.prevent_evidence_tampering()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Security Violation: Dispute evidence records are immutable and cannot be deleted.';
  END IF;

  NEW.seller_details_snapshot := OLD.seller_details_snapshot;
  NEW.original_photos_snapshot := OLD.original_photos_snapshot;
  NEW.ai_assessment_snapshot := OLD.ai_assessment_snapshot;
  NEW.stall_inspection_snapshot := OLD.stall_inspection_snapshot;
  NEW.agreed_price := OLD.agreed_price;
  NEW.handover_status := OLD.handover_status;
  NEW.otp_audit_snapshot := OLD.otp_audit_snapshot;
  NEW.dispute_reason := OLD.dispute_reason;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_dispute_evidence ON public.dispute_evidence;
CREATE TRIGGER trg_immutable_dispute_evidence
  BEFORE UPDATE OR DELETE ON public.dispute_evidence
  FOR EACH ROW EXECUTE FUNCTION public.prevent_evidence_tampering();

-- 4. Secure Server-Side OTP Functions (CSPRNG + SHA-256 salted hash + expiry + single-use + max attempts)
CREATE OR REPLACE FUNCTION public.generate_handover_otp(p_transaction_id UUID, p_ttl_minutes INT DEFAULT 15)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trx public.transactions;
  v_otp TEXT;
  v_salt TEXT;
  v_hash TEXT;
  v_expires TIMESTAMPTZ;
  v_otp_id UUID;
BEGIN
  SELECT * INTO v_trx FROM public.transactions WHERE id = p_transaction_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  IF auth.uid() IS NULL OR (auth.uid() <> v_trx.user_id AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'Only the seller (or admin) can generate the handover OTP for this transaction.';
  END IF;

  IF v_trx.transaction_type <> 'book' THEN
    RAISE EXCEPTION 'Book handover OTP applies to textbook transactions.';
  END IF;

  IF LOWER(v_trx.status) = 'completed' OR LOWER(v_trx.status) = 'cancelled' THEN
    RAISE EXCEPTION 'Transaction is already finalized.';
  END IF;

  -- Cancel previous unused pending OTPs for this transaction so old OTPs cannot be reused
  UPDATE public.handover_otps
  SET status = 'cancelled'
  WHERE transaction_id = p_transaction_id AND status = 'pending';

  -- Generate 6-digit OTP from CSPRNG bytes
  v_otp := LPAD(((get_byte(gen_random_bytes(4), 0) * 16777216
                + get_byte(gen_random_bytes(4), 1) * 65536
                + get_byte(gen_random_bytes(4), 2) * 256
                + get_byte(gen_random_bytes(4), 3)) % 900000 + 100000)::TEXT, 6, '0');
  v_salt := encode(gen_random_bytes(16), 'hex');
  v_hash := encode(digest(v_otp || ':' || v_salt || ':' || p_transaction_id::TEXT, 'sha256'), 'hex');
  v_expires := NOW() + make_interval(mins => GREATEST(5, LEAST(60, COALESCE(p_ttl_minutes, 15))));

  INSERT INTO public.handover_otps (
    transaction_id, book_request_id, seller_user_id, stall_user_id, otp_hash, otp_salt, expires_at, status
  ) VALUES (
    p_transaction_id, v_trx.request_id, v_trx.user_id, v_trx.partner_user_id, v_hash, v_salt, v_expires, 'pending'
  ) RETURNING id INTO v_otp_id;

  -- Mark book request awaiting handover (do NOT mark completed just because OTP was generated!)
  UPDATE public.book_requests
  SET status = 'Awaiting Book', updated_at = NOW()
  WHERE id = v_trx.request_id AND status IN ('Accepted', 'Offer Received');

  INSERT INTO public.handover_events (transaction_id, book_request_id, actor_id, event_type, details)
  VALUES (p_transaction_id, v_trx.request_id, auth.uid(), 'OTP_GENERATED', jsonb_build_object('otp_id', v_otp_id, 'expires_at', v_expires));

  RETURN jsonb_build_object(
    'success', true,
    'otp_id', v_otp_id,
    'otp', v_otp,
    'expires_at', v_expires
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_handover_otp_by_owner(p_transaction_id UUID, p_otp TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.handover_otps;
  v_cand_hash TEXT;
  v_remaining INT;
BEGIN
  SELECT * INTO v_row
  FROM public.handover_otps
  WHERE transaction_id = p_transaction_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'No handover OTP has been generated for this transaction.');
  END IF;

  IF auth.uid() IS NULL OR (auth.uid() <> v_row.stall_user_id AND NOT public.is_admin()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Only the assigned book stall owner can verify handover OTP.');
  END IF;

  IF v_row.status IN ('owner_verified', 'completed') THEN
    RETURN jsonb_build_object('success', false, 'error', 'This OTP has already been used and cannot be reused.');
  END IF;

  IF v_row.status = 'locked' THEN
    RETURN jsonb_build_object('success', false, 'error', 'OTP locked due to exceeding maximum verification attempts. Seller must generate a new OTP.');
  END IF;

  IF v_row.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This OTP was superseded. Ask the seller for the latest OTP.');
  END IF;

  IF NOW() > v_row.expires_at THEN
    UPDATE public.handover_otps SET status = 'expired' WHERE id = v_row.id;
    INSERT INTO public.handover_events (transaction_id, book_request_id, actor_id, event_type, details)
    VALUES (p_transaction_id, v_row.book_request_id, auth.uid(), 'OTP_EXPIRED', jsonb_build_object('otp_id', v_row.id));
    RETURN jsonb_build_object('success', false, 'error', 'Handover OTP has expired. Ask the seller to generate a fresh OTP.');
  END IF;

  v_cand_hash := encode(digest(TRIM(COALESCE(p_otp, '')) || ':' || v_row.otp_salt || ':' || p_transaction_id::TEXT, 'sha256'), 'hex');

  IF v_cand_hash <> v_row.otp_hash THEN
    UPDATE public.handover_otps
    SET attempts = attempts + 1,
        status = CASE WHEN attempts + 1 >= max_attempts THEN 'locked' ELSE status END
    WHERE id = v_row.id
    RETURNING (max_attempts - attempts) INTO v_remaining;

    INSERT INTO public.handover_events (transaction_id, book_request_id, actor_id, event_type, details)
    VALUES (p_transaction_id, v_row.book_request_id, auth.uid(), 'OTP_FAILED_ATTEMPT', jsonb_build_object('attempts_remaining', GREATEST(0, v_remaining)));

    IF v_remaining <= 0 THEN
      RETURN jsonb_build_object('success', false, 'locked', true, 'error', 'Maximum OTP attempts exceeded. OTP is now locked.');
    END IF;
    RETURN jsonb_build_object('success', false, 'attempts_remaining', v_remaining, 'error', 'Incorrect OTP. ' || v_remaining || ' attempt(s) remaining.');
  END IF;

  -- Valid single-use OTP match: owner verified physical handover
  UPDATE public.handover_otps
  SET status = 'owner_verified',
      owner_verified_at = NOW()
  WHERE id = v_row.id;

  UPDATE public.book_requests
  SET handover_confirmed_by_owner = true,
      status = 'Received',
      updated_at = NOW()
  WHERE id = v_row.book_request_id;

  INSERT INTO public.handover_events (transaction_id, book_request_id, actor_id, event_type, details)
  VALUES (p_transaction_id, v_row.book_request_id, auth.uid(), 'OTP_OWNER_VERIFIED', jsonb_build_object('otp_id', v_row.id));

  RETURN jsonb_build_object(
    'success', true,
    'status', 'owner_verified',
    'message', 'OTP verified! Physical handover recorded. Waiting for Seller confirmation & payment settlement.'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_handover_by_seller(p_transaction_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.handover_otps;
BEGIN
  SELECT * INTO v_row
  FROM public.handover_otps
  WHERE transaction_id = p_transaction_id AND status = 'owner_verified'
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Book stall owner has not verified the handover OTP yet.');
  END IF;

  IF auth.uid() IS NULL OR (auth.uid() <> v_row.seller_user_id AND NOT public.is_admin()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the seller can confirm physical handover completion.');
  END IF;

  UPDATE public.handover_otps
  SET status = 'completed',
      seller_confirmed_at = NOW()
  WHERE id = v_row.id;

  UPDATE public.book_requests
  SET handover_confirmed_by_seller = true,
      handover_completed_at = NOW(),
      status = 'Payment Pending',
      updated_at = NOW()
  WHERE id = v_row.book_request_id;

  UPDATE public.transactions
  SET status = 'payment_pending',
      updated_at = NOW()
  WHERE id = p_transaction_id;

  INSERT INTO public.handover_events (transaction_id, book_request_id, actor_id, event_type, details)
  VALUES (p_transaction_id, v_row.book_request_id, auth.uid(), 'HANDOVER_SELLER_CONFIRMED', jsonb_build_object('otp_id', v_row.id));

  RETURN jsonb_build_object('success', true, 'status', 'completed', 'message', 'Two-party handover confirmed! Ready for payment confirmation.');
END;
$$;
