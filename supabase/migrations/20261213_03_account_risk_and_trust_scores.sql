-- ====================================================================
-- SECOND SHELF - Migration 03: Account Verification, Risk Detection, Reviews & Trust Score
-- Safe, Additive, Reversible Migration
-- ====================================================================

-- 1. Updatable Disposable Email Domain List (Admin-manageable)
CREATE TABLE IF NOT EXISTS public.disposable_email_domains (
  domain TEXT PRIMARY KEY,
  category TEXT DEFAULT 'disposable',
  is_active BOOLEAN DEFAULT true,
  added_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.disposable_email_domains (domain, category)
VALUES
  ('mailinator.com', 'disposable'),
  ('tempmail.com', 'disposable'),
  ('temp-mail.org', 'disposable'),
  ('guerrillamail.com', 'disposable'),
  ('yopmail.com', 'disposable'),
  ('10minutemail.com', 'disposable'),
  ('throwawaymail.com', 'disposable'),
  ('trashmail.com', 'disposable'),
  ('getnada.com', 'disposable'),
  ('fakeinbox.com', 'disposable'),
  ('sharklasers.com', 'disposable'),
  ('dispostable.com', 'disposable'),
  ('maildrop.cc', 'disposable'),
  ('mohmal.com', 'disposable'),
  ('mintemail.com', 'disposable')
ON CONFLICT (domain) DO NOTHING;

-- 2. Suspicious Account & Risk Detection Events
CREATE TABLE IF NOT EXISTS public.account_risk_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  event_type TEXT NOT NULL,
  risk_score INT NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  signals JSONB NOT NULL DEFAULT '[]'::jsonb,
  requires_additional_verification BOOLEAN DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'cleared', 'confirmed_fraud', 'suspended')),
  reviewed_by UUID REFERENCES public.profiles(id),
  resolution_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Persistent Trust Scores (Users, Book Stalls, Scrap Owners — Max 100, Zero Penalty for No History)
CREATE TABLE IF NOT EXISTS public.trust_scores (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_scope TEXT NOT NULL DEFAULT 'seller',
  score NUMERIC(5, 2) NOT NULL DEFAULT 75.00 CHECK (score >= 0 AND score <= 100),
  verified_email_pts NUMERIC(5, 2) DEFAULT 0,
  verified_phone_pts NUMERIC(5, 2) DEFAULT 0,
  completed_tx_pts NUMERIC(5, 2) DEFAULT 0,
  consistency_pts NUMERIC(5, 2) DEFAULT 0,
  confirmed_dispute_penalty NUMERIC(5, 2) DEFAULT 0,
  cancellation_penalty NUMERIC(5, 2) DEFAULT 0,
  confirmed_fraud_penalty NUMERIC(5, 2) DEFAULT 0,
  risk_indicators JSONB DEFAULT '[]'::jsonb,
  score_reasons JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'good' CHECK (status IN ('excellent', 'good', 'caution', 'restricted')),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Trust Score Appeals (Admin Review & Appeal Mechanism)
CREATE TABLE IF NOT EXISTS public.trust_appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_score NUMERIC(5, 2),
  appeal_reason TEXT NOT NULL,
  supporting_details TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'approved', 'rejected')),
  admin_decision_notes TEXT,
  score_adjustment NUMERIC(5, 2) DEFAULT 0,
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 5. Dedicated Transaction Reviews Table (replaces storing public reviews inside admin_audit_logs)
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE CASCADE,
  book_request_id UUID REFERENCES public.book_requests(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  stall_id UUID REFERENCES public.book_stalls(id) ON DELETE CASCADE,
  scrap_owner_id UUID REFERENCES public.scrap_owners(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (transaction_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_account_risk_status ON public.account_risk_events(status, risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_trust_scores_score ON public.trust_scores(score DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_stall ON public.reviews(stall_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee ON public.reviews(reviewee_id);

-- RLS Policies
ALTER TABLE public.disposable_email_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_risk_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Disposable domains readable" ON public.disposable_email_domains;
CREATE POLICY "Disposable domains readable" ON public.disposable_email_domains
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Disposable domains admin manage" ON public.disposable_email_domains;
CREATE POLICY "Disposable domains admin manage" ON public.disposable_email_domains
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Risk events admin and self view" ON public.account_risk_events;
CREATE POLICY "Risk events admin and self view" ON public.account_risk_events
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Risk events insert" ON public.account_risk_events;
CREATE POLICY "Risk events insert" ON public.account_risk_events
  FOR INSERT TO anon, authenticated WITH CHECK (user_id IS NULL OR user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Risk events admin update" ON public.account_risk_events;
CREATE POLICY "Risk events admin update" ON public.account_risk_events
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Trust scores readable authenticated" ON public.trust_scores;
CREATE POLICY "Trust scores readable authenticated" ON public.trust_scores
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Trust scores admin manage" ON public.trust_scores;
CREATE POLICY "Trust scores admin manage" ON public.trust_scores
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Trust appeals view" ON public.trust_appeals;
CREATE POLICY "Trust appeals view" ON public.trust_appeals
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Trust appeals insert own" ON public.trust_appeals;
CREATE POLICY "Trust appeals insert own" ON public.trust_appeals
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Trust appeals admin update" ON public.trust_appeals;
CREATE POLICY "Trust appeals admin update" ON public.trust_appeals
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Reviews public authenticated select" ON public.reviews;
CREATE POLICY "Reviews public authenticated select" ON public.reviews
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Reviews insert participant" ON public.reviews;
CREATE POLICY "Reviews insert participant" ON public.reviews
  FOR INSERT TO authenticated WITH CHECK (reviewer_id = auth.uid());

-- 6. Server-Side Weighted Trust Score Calculation RPC
-- Max 100. Zero penalty for new accounts without transaction history.
CREATE OR REPLACE FUNCTION public.recompute_user_trust_score(p_user_id UUID)
RETURNS public.trust_scores
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email_verified BOOLEAN := false;
  v_phone TEXT;
  v_phone_verified BOOLEAN := false;
  v_completed_tx INT := 0;
  v_confirmed_disputes INT := 0;
  v_repeated_cancels INT := 0;
  v_confirmed_fraud INT := 0;
  v_mismatch_count INT := 0;
  v_role TEXT := 'seller';
  v_email_pts NUMERIC(5,2) := 0;
  v_phone_pts NUMERIC(5,2) := 0;
  v_tx_pts NUMERIC(5,2) := 0;
  v_consistency_pts NUMERIC(5,2) := 20.0;
  v_dispute_pen NUMERIC(5,2) := 0;
  v_cancel_pen NUMERIC(5,2) := 0;
  v_fraud_pen NUMERIC(5,2) := 0;
  v_final NUMERIC(5,2);
  v_status TEXT := 'good';
  v_reasons JSONB := '[]'::jsonb;
  v_indicators JSONB := '[]'::jsonb;
  v_result public.trust_scores;
BEGIN
  SELECT COALESCE(p.is_verified, false) OR (u.email_confirmed_at IS NOT NULL),
         NULLIF(TRIM(COALESCE(p.phone, '')), ''),
         COALESCE(p.phone_verified, false)
  INTO v_email_verified, v_phone, v_phone_verified
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE p.id = p_user_id;

  SELECT COALESCE(ur.role, 'seller') INTO v_role
  FROM public.user_roles ur WHERE ur.user_id = p_user_id LIMIT 1;

  -- Positive Signals (Baseline for zero-history verified account = 60-75 without penalty)
  v_email_pts := CASE WHEN v_email_verified THEN 25.0 ELSE 0.0 END;
  v_phone_pts := CASE WHEN (v_phone_verified OR LENGTH(COALESCE(v_phone, '')) >= 10) THEN 15.0 ELSE 0.0 END;

  SELECT COUNT(*) INTO v_completed_tx
  FROM public.transactions
  WHERE (user_id = p_user_id OR partner_user_id = p_user_id)
    AND LOWER(status) = 'completed';

  -- Neutral baseline 20 pts for zero history; grows up to 40 pts with completed transactions
  v_tx_pts := LEAST(40.0, 20.0 + (v_completed_tx * 4.0));

  -- Consistency of submitted info (max 20 pts; deduct only on confirmed mismatches)
  SELECT COUNT(*) INTO v_mismatch_count
  FROM public.book_verifications bv
  JOIN public.book_requests br ON br.id = bv.request_id
  WHERE br.user_id = p_user_id AND bv.verification_status IN ('mismatch_detected', 'rejected');

  v_consistency_pts := GREATEST(0.0, 20.0 - (v_mismatch_count * 5.0));

  -- Penalties ONLY for confirmed negative evidence
  SELECT COUNT(*) INTO v_confirmed_disputes
  FROM public.complaints
  WHERE against_user_id = p_user_id AND LOWER(status) IN ('resolved', 'confirmed');

  SELECT COUNT(*) INTO v_repeated_cancels
  FROM public.book_requests
  WHERE user_id = p_user_id AND LOWER(status) = 'cancelled';

  SELECT COUNT(*) INTO v_confirmed_fraud
  FROM public.account_risk_events
  WHERE user_id = p_user_id AND status = 'confirmed_fraud';

  v_dispute_pen := v_confirmed_disputes * 12.0;
  v_cancel_pen := CASE WHEN v_repeated_cancels > 2 THEN (v_repeated_cancels - 2) * 5.0 ELSE 0.0 END;
  v_fraud_pen := v_confirmed_fraud * 35.0;

  v_final := GREATEST(0.0, LEAST(100.0, v_email_pts + v_phone_pts + v_tx_pts + v_consistency_pts - v_dispute_pen - v_cancel_pen - v_fraud_pen));

  v_status := CASE
    WHEN v_final >= 85 THEN 'excellent'
    WHEN v_final >= 65 THEN 'good'
    WHEN v_final >= 40 THEN 'caution'
    ELSE 'restricted'
  END;

  v_reasons := jsonb_build_array(
    jsonb_build_object('factor', 'Verified Email (+25 max)', 'points', v_email_pts),
    jsonb_build_object('factor', 'Phone Contact / Verification (+15 max)', 'points', v_phone_pts),
    jsonb_build_object('factor', 'Completed Transactions (20 neutral + 4/order, max 40)', 'points', v_tx_pts),
    jsonb_build_object('factor', 'Metadata Consistency (+20 max)', 'points', v_consistency_pts),
    jsonb_build_object('factor', 'Confirmed Dispute Penalty', 'points', -v_dispute_pen),
    jsonb_build_object('factor', 'Excess Cancellation Penalty (>2)', 'points', -v_cancel_pen),
    jsonb_build_object('factor', 'Confirmed Fraud Penalty', 'points', -v_fraud_pen)
  );

  IF NOT v_email_verified THEN
    v_indicators := v_indicators || jsonb_build_array('Email verification pending');
  END IF;
  IF v_mismatch_count > 0 THEN
    v_indicators := v_indicators || jsonb_build_array(v_mismatch_count || ' metadata mismatch(es) flagged');
  END IF;
  IF v_confirmed_disputes > 0 THEN
    v_indicators := v_indicators || jsonb_build_array(v_confirmed_disputes || ' confirmed dispute(s)');
  END IF;
  IF v_confirmed_fraud > 0 THEN
    v_indicators := v_indicators || jsonb_build_array('Confirmed fraudulent activity recorded');
  END IF;

  INSERT INTO public.trust_scores (
    user_id, role_scope, score, verified_email_pts, verified_phone_pts, completed_tx_pts, consistency_pts,
    confirmed_dispute_penalty, cancellation_penalty, confirmed_fraud_penalty,
    risk_indicators, score_reasons, status, updated_at
  ) VALUES (
    p_user_id, v_role, v_final, v_email_pts, v_phone_pts, v_tx_pts, v_consistency_pts,
    v_dispute_pen, v_cancel_pen, v_fraud_pen,
    v_indicators, v_reasons, v_status, NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    role_scope = EXCLUDED.role_scope,
    score = EXCLUDED.score,
    verified_email_pts = EXCLUDED.verified_email_pts,
    verified_phone_pts = EXCLUDED.verified_phone_pts,
    completed_tx_pts = EXCLUDED.completed_tx_pts,
    consistency_pts = EXCLUDED.consistency_pts,
    confirmed_dispute_penalty = EXCLUDED.confirmed_dispute_penalty,
    cancellation_penalty = EXCLUDED.cancellation_penalty,
    confirmed_fraud_penalty = EXCLUDED.confirmed_fraud_penalty,
    risk_indicators = EXCLUDED.risk_indicators,
    score_reasons = EXCLUDED.score_reasons,
    status = EXCLUDED.status,
    updated_at = NOW()
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;
