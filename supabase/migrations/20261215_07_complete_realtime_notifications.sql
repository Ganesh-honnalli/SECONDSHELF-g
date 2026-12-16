-- ====================================================================
-- SECOND SHELF - Migration 07: Complete 4-Role Real-Time Notifications,
-- Deduplication, Trusted DB Triggers & Strict Recipient RLS
-- Safe, Additive, Reversible (Preserves all existing users & records)
-- ====================================================================

-- 1. Extend existing public.notifications cleanly without duplicating tables
ALTER TABLE IF EXISTS public.notifications
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT,
  ADD COLUMN IF NOT EXISTS action_target TEXT,
  ADD COLUMN IF NOT EXISTS actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Partial unique index enforces idempotency whenever dedupe_key is supplied
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe_unique
  ON public.notifications(user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_ts
  ON public.notifications(user_id, is_read, created_at DESC);

-- 2. Trusted Server-Side Enqueue Helper (Deduplicates + Never Breaks Parent Transaction)
CREATE OR REPLACE FUNCTION public.enqueue_notification(
  p_user_id UUID,
  p_title TEXT,
  p_message TEXT,
  p_type TEXT,
  p_reference_id UUID DEFAULT NULL,
  p_dedupe_key TEXT DEFAULT NULL,
  p_action_target TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (
    user_id, title, message, notification_type, reference_id,
    dedupe_key, action_target, actor_user_id, metadata, is_read
  ) VALUES (
    p_user_id,
    COALESCE(NULLIF(TRIM(p_title), ''), 'Notification'),
    COALESCE(p_message, ''),
    COALESCE(NULLIF(TRIM(p_type), ''), 'system'),
    p_reference_id,
    p_dedupe_key,
    p_action_target,
    p_actor_id,
    COALESCE(p_metadata, '{}'::jsonb),
    false
  )
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
EXCEPTION
  WHEN OTHERS THEN
    -- Critical rule: notification failures must NEVER abort transactions, offers, or uploads
    RAISE WARNING 'enqueue_notification suppressed error: %', SQLERRM;
END;
$$;

-- 3. Trusted Admin Fanout Helper (Authorized Admins Only)
CREATE OR REPLACE FUNCTION public.notify_admins(
  p_title TEXT,
  p_message TEXT,
  p_type TEXT,
  p_reference_id UUID DEFAULT NULL,
  p_dedupe_prefix TEXT DEFAULT NULL,
  p_action_target TEXT DEFAULT 'admin:analytics',
  p_actor_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
BEGIN
  FOR v_admin_id IN
    SELECT DISTINCT ur.user_id
    FROM public.user_roles ur
    WHERE ur.role = 'admin' AND COALESCE(ur.is_approved, true) = true
    UNION
    SELECT p.id FROM public.profiles p WHERE LOWER(p.email) = 'ganeshhonnalli07@gmail.com'
  LOOP
    PERFORM public.enqueue_notification(
      v_admin_id,
      p_title,
      p_message,
      p_type,
      p_reference_id,
      CASE WHEN p_dedupe_prefix IS NOT NULL THEN p_dedupe_prefix || '_' || v_admin_id::TEXT ELSE NULL END,
      p_action_target,
      p_actor_id,
      p_metadata
    );
  END LOOP;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'notify_admins suppressed error: %', SQLERRM;
END;
$$;

-- 4A. Trigger on public.book_requests (Seller upload confirm, Verification/Review results, Approved Stalls feed)
CREATE OR REPLACE FUNCTION public.trg_notify_book_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stall RECORD;
  v_held BOOLEAN;
BEGIN
  v_held := COALESCE(NEW.ai_review_status, 'pending') IN ('AI Review Required', 'admin_rejected');

  IF TG_OP = 'INSERT' THEN
    -- Confirm upload to User
    PERFORM public.enqueue_notification(
      NEW.user_id,
      'Book Upload Confirmed (' || NEW.request_number || ')',
      'Your textbook "' || NEW.title || '" has been submitted. Est. valuation cap: Rs ' || NEW.total_estimated_payout || '.',
      'book_upload_confirmed',
      NEW.id,
      'book_up_' || NEW.id::TEXT,
      'seller:book',
      NEW.user_id
    );

    -- If held by AI screening -> alert Admin ONLY; otherwise notify approved Book Stalls
    IF v_held THEN
      PERFORM public.notify_admins(
        'Book Flagged: AI Review Required (' || NEW.request_number || ')',
        'Listing "' || NEW.title || '" is held pending Admin AI verification review.',
        'ai_review_required',
        NEW.id,
        'ai_hold_' || NEW.id::TEXT,
        'admin:book-verification',
        NEW.user_id
      );
    ELSE
      FOR v_stall IN SELECT user_id FROM public.book_stalls WHERE approval_status = 'approved' AND user_id <> NEW.user_id LOOP
        PERFORM public.enqueue_notification(
          v_stall.user_id,
          'New Used Textbook Available (' || NEW.request_number || ')',
          '"' || NEW.title || '" by ' || NEW.author || ' | Ref Cap: Rs ' || NEW.total_estimated_payout,
          'new_book_request',
          NEW.id,
          'stall_book_' || NEW.id::TEXT || '_' || v_stall.user_id::TEXT,
          'stall:book',
          NEW.user_id
        );
      END LOOP;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.ai_review_status IS DISTINCT FROM OLD.ai_review_status THEN
      IF NEW.ai_review_status = 'admin_approved' THEN
        PERFORM public.enqueue_notification(
          NEW.user_id,
          'Book Inspection Approved (' || NEW.request_number || ')',
          'Administrator verified and published "' || NEW.title || '" to approved Book Stalls.',
          'book_verification_result',
          NEW.id,
          'book_rev_ok_' || NEW.id::TEXT,
          'seller:book'
        );
        FOR v_stall IN SELECT user_id FROM public.book_stalls WHERE approval_status = 'approved' AND user_id <> NEW.user_id LOOP
          PERFORM public.enqueue_notification(
            v_stall.user_id,
            'Verified Textbook Now Available (' || NEW.request_number || ')',
            '"' || NEW.title || '" cleared verification and is open for offers.',
            'new_book_request',
            NEW.id,
            'stall_book_' || NEW.id::TEXT || '_' || v_stall.user_id::TEXT,
            'stall:book',
            NEW.user_id
          );
        END LOOP;
      ELSIF NEW.ai_review_status IN ('admin_rejected', 'new_photos_requested', 'appealed') THEN
        PERFORM public.enqueue_notification(
          NEW.user_id,
          'Book Verification Update (' || NEW.request_number || ')',
          'Inspection status updated to: ' || NEW.ai_review_status || '.',
          'book_verification_result',
          NEW.id,
          'book_rev_' || NEW.ai_review_status || '_' || NEW.id::TEXT,
          'seller:book'
        );
        IF NEW.ai_review_status = 'appealed' THEN
          PERFORM public.notify_admins(
            'Seller Appealed AI Flag (' || NEW.request_number || ')',
            'User submitted an appeal on "' || NEW.title || '".',
            'ai_appeal',
            NEW.id,
            'ai_appeal_' || NEW.id::TEXT,
            'admin:book-verification',
            NEW.user_id
          );
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_book_requests_evt ON public.book_requests;
CREATE TRIGGER trg_notify_book_requests_evt
  AFTER INSERT OR UPDATE ON public.book_requests
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_book_requests();

-- 4B. Trigger on public.book_verifications (Verification outcome notification to User)
CREATE OR REPLACE FUNCTION public.trg_notify_book_verifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
BEGIN
  SELECT id, user_id, request_number, title INTO v_req FROM public.book_requests WHERE id = NEW.request_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND (NEW.review_status IS DISTINCT FROM OLD.review_status OR NEW.condition_category IS DISTINCT FROM OLD.condition_category)) THEN
    PERFORM public.enqueue_notification(
      v_req.user_id,
      'AI Verification Complete (' || COALESCE(v_req.request_number, 'BOOK') || ')',
      'Status: ' || COALESCE(NEW.review_status, NEW.verification_status) || COALESCE(' • AI Condition: ' || NEW.condition_category || ' (' || NEW.condition_score || '/100)', ''),
      'book_verification_result',
      v_req.id,
      'verif_' || NEW.id::TEXT || '_' || COALESCE(NEW.review_status, NEW.verification_status),
      'seller:book_ai'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_book_verifications_evt ON public.book_verifications;
CREATE TRIGGER trg_notify_book_verifications_evt
  AFTER INSERT OR UPDATE ON public.book_verifications
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_book_verifications();

-- 4C. Trigger on public.book_offers (Offers, Counteroffers, Accepts, Rejects)
CREATE OR REPLACE FUNCTION public.trg_notify_book_offers()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
  v_stall RECORD;
BEGIN
  SELECT id, user_id, request_number, title INTO v_req FROM public.book_requests WHERE id = NEW.request_id;
  SELECT id, user_id, stall_name INTO v_stall FROM public.book_stalls WHERE id = NEW.stall_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_notification(
      v_req.user_id,
      'New Stall Offer on ' || v_req.request_number,
      COALESCE(v_stall.stall_name, 'Book Stall') || ' offered Rs ' || NEW.offered_amount || ' for "' || v_req.title || '".',
      'new_offer',
      v_req.id,
      'boffer_new_' || NEW.id::TEXT,
      'seller:book',
      v_stall.user_id
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'Offer Revised' AND OLD.status IS DISTINCT FROM 'Offer Revised' THEN
      PERFORM public.enqueue_notification(
        v_stall.user_id,
        'Seller Counteroffer on ' || v_req.request_number,
        'Seller proposed Rs ' || COALESCE(NEW.counter_amount, NEW.offered_amount) || ' for "' || v_req.title || '".',
        'counter_offer',
        v_req.id,
        'boffer_cnt_' || NEW.id::TEXT || '_' || COALESCE(NEW.counter_amount::TEXT, '0'),
        'stall:offer',
        v_req.user_id
      );
    ELSIF NEW.status = 'Accepted' AND OLD.status IS DISTINCT FROM 'Accepted' THEN
      PERFORM public.enqueue_notification(
        v_stall.user_id,
        'Book Offer Accepted! (' || v_req.request_number || ')',
        'Seller accepted Rs ' || COALESCE(NEW.counter_amount, NEW.offered_amount) || ' for "' || v_req.title || '".',
        'offer_accepted',
        v_req.id,
        'boffer_acc_' || NEW.id::TEXT,
        'stall:offer',
        v_req.user_id
      );
      PERFORM public.enqueue_notification(
        v_req.user_id,
        'Offer Acceptance Confirmed (' || v_req.request_number || ')',
        'You accepted ' || COALESCE(v_stall.stall_name, 'Book Stall') || '''s offer of Rs ' || COALESCE(NEW.counter_amount, NEW.offered_amount) || '. Generate Handover OTP when ready.',
        'offer_accepted',
        v_req.id,
        'boffer_acc_sel_' || NEW.id::TEXT,
        'seller:book'
      );
    ELSIF NEW.status = 'Rejected' AND OLD.status IS DISTINCT FROM 'Rejected' THEN
      PERFORM public.enqueue_notification(
        v_stall.user_id,
        'Offer Declined (' || v_req.request_number || ')',
        'Your offer on "' || v_req.title || '" was declined.',
        'offer_rejected',
        v_req.id,
        'boffer_rej_st_' || NEW.id::TEXT,
        'stall:offer',
        v_req.user_id
      );
      PERFORM public.enqueue_notification(
        v_req.user_id,
        'Offer Status Updated (' || v_req.request_number || ')',
        'The offer on "' || v_req.title || '" was closed/declined.',
        'offer_rejected',
        v_req.id,
        'boffer_rej_sel_' || NEW.id::TEXT,
        'seller:book',
        v_stall.user_id
      );
    ELSIF NEW.offered_amount IS DISTINCT FROM OLD.offered_amount THEN
      PERFORM public.enqueue_notification(
        v_req.user_id,
        'Stall Revised Offer on ' || v_req.request_number,
        COALESCE(v_stall.stall_name, 'Book Stall') || ' revised offer to Rs ' || NEW.offered_amount || '.',
        'counter_offer',
        v_req.id,
        'boffer_rev_' || NEW.id::TEXT || '_' || NEW.offered_amount::TEXT,
        'seller:book',
        v_stall.user_id
      );
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_book_offers_evt ON public.book_offers;
CREATE TRIGGER trg_notify_book_offers_evt
  AFTER INSERT OR UPDATE ON public.book_offers
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_book_offers();

-- 4D. Trigger on public.scrap_requests & public.scrap_offers (Strict >= 10 kg gate)
CREATE OR REPLACE FUNCTION public.trg_notify_scrap_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner RECORD;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_notification(
      NEW.user_id,
      'Scrap Request Submitted (' || NEW.request_number || ')',
      NEW.estimated_weight_kg || ' kg of ' || NEW.paper_type || ' published for approved recyclers.',
      'scrap_upload_confirmed',
      NEW.id,
      'scrap_up_' || NEW.id::TEXT,
      'seller:scrap',
      NEW.user_id
    );
    IF NEW.estimated_weight_kg >= 10.0 THEN
      FOR v_owner IN SELECT user_id FROM public.scrap_owners WHERE approval_status = 'approved' AND user_id <> NEW.user_id LOOP
        PERFORM public.enqueue_notification(
          v_owner.user_id,
          'New Scrap Pickup (>=10kg) (' || NEW.request_number || ')',
          NEW.estimated_weight_kg || ' kg ' || NEW.paper_type || ' • ' || NEW.pickup_area,
          'new_scrap_request',
          NEW.id,
          'scrap_own_' || NEW.id::TEXT || '_' || v_owner.user_id::TEXT,
          'scrap:pickup',
          NEW.user_id
        );
      END LOOP;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.enqueue_notification(
      NEW.user_id,
      'Scrap Pickup Update (' || NEW.request_number || ')',
      'Your scrap pickup status changed to: ' || NEW.status || '.',
      CASE WHEN NEW.status = 'Received' THEN 'collection_scheduled' ELSE 'scrap_update' END,
      NEW.id,
      'scrap_st_' || NEW.id::TEXT || '_' || REPLACE(NEW.status, ' ', '_'),
      'seller:scrap'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_scrap_requests_evt ON public.scrap_requests;
CREATE TRIGGER trg_notify_scrap_requests_evt
  AFTER INSERT OR UPDATE ON public.scrap_requests
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_scrap_requests();

CREATE OR REPLACE FUNCTION public.trg_notify_scrap_offers()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
  v_owner RECORD;
BEGIN
  SELECT id, user_id, request_number, paper_type INTO v_req FROM public.scrap_requests WHERE id = NEW.request_id;
  SELECT id, user_id, business_name INTO v_owner FROM public.scrap_owners WHERE id = NEW.scrap_owner_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM public.enqueue_notification(
      v_req.user_id,
      'New Scrap Quote (' || v_req.request_number || ')',
      COALESCE(v_owner.business_name, 'Scrap Dealer') || ' quoted Rs ' || NEW.rate_per_kg || '/kg.',
      'new_offer',
      v_req.id,
      'soffer_new_' || NEW.id::TEXT,
      'seller:scrap',
      v_owner.user_id
    );
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN ('Accepted', 'Rejected', 'Offer Revised') THEN
      PERFORM public.enqueue_notification(
        v_owner.user_id,
        'Scrap Quote ' || NEW.status || ' (' || v_req.request_number || ')',
        'Seller updated quote status for ' || v_req.paper_type || ' to ' || NEW.status || '.',
        CASE WHEN NEW.status = 'Accepted' THEN 'offer_accepted' WHEN NEW.status = 'Rejected' THEN 'offer_rejected' ELSE 'counter_offer' END,
        v_req.id,
        'soffer_' || NEW.status || '_' || NEW.id::TEXT,
        'scrap:quote',
        v_req.user_id
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_scrap_offers_evt ON public.scrap_offers;
CREATE TRIGGER trg_notify_scrap_offers_evt
  AFTER INSERT OR UPDATE ON public.scrap_offers
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_scrap_offers();

-- 4E. Triggers on Handover Events, Payments, Transactions
CREATE OR REPLACE FUNCTION public.trg_notify_handover_events()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trx RECORD;
BEGIN
  SELECT id, transaction_number, user_id, partner_user_id, request_id INTO v_trx
  FROM public.transactions WHERE id = NEW.transaction_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF NEW.event_type = 'OTP_GENERATED' THEN
    PERFORM public.enqueue_notification(
      v_trx.partner_user_id,
      'Handover OTP Ready (' || COALESCE(v_trx.transaction_number, 'TXN') || ')',
      'Seller generated a physical handover OTP. Verify it upon receiving the book(s).',
      'handover_update',
      v_trx.request_id,
      'ho_gen_' || NEW.id::TEXT,
      'stall:handover',
      NEW.actor_id
    );
  ELSIF NEW.event_type = 'OTP_VERIFIED_BY_OWNER' THEN
    PERFORM public.enqueue_notification(
      v_trx.user_id,
      'Stall Verified Handover OTP (' || COALESCE(v_trx.transaction_number, 'TXN') || ')',
      'Book Stall confirmed your OTP. Click "Confirm Handover" to finalize physical delivery.',
      'handover_update',
      v_trx.request_id,
      'ho_ver_' || NEW.id::TEXT,
      'seller:handover',
      NEW.actor_id
    );
  ELSIF NEW.event_type = 'HANDOVER_COMPLETED' THEN
    PERFORM public.enqueue_notification(
      v_trx.partner_user_id,
      'Physical Handover Confirmed (' || COALESCE(v_trx.transaction_number, 'TXN') || ')',
      'Seller confirmed physical handover completion.',
      'handover_update',
      v_trx.request_id,
      'ho_done_' || NEW.id::TEXT,
      'stall:payment',
      NEW.actor_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_handover_events_evt ON public.handover_events;
CREATE TRIGGER trg_notify_handover_events_evt
  AFTER INSERT ON public.handover_events
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_handover_events();

CREATE OR REPLACE FUNCTION public.trg_notify_transactions_and_payments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trx RECORD;
BEGIN
  IF TG_TABLE_NAME = 'payment_records' AND TG_OP = 'INSERT' THEN
    SELECT id, transaction_number, user_id, partner_user_id, request_id INTO v_trx
    FROM public.transactions WHERE id = NEW.transaction_id;
    IF FOUND THEN
      PERFORM public.enqueue_notification(
        v_trx.user_id,
        'Payment Recorded (' || COALESCE(v_trx.transaction_number, 'TXN') || ')',
        'Partner recorded Rs ' || NEW.amount || ' (' || UPPER(NEW.payment_method) || '). Confirm receipt.',
        'payment_recorded',
        v_trx.id,
        'pay_rec_' || NEW.id::TEXT,
        'seller:payment_confirm',
        NEW.paid_by
      );
    END IF;
  ELSIF TG_TABLE_NAME = 'transactions' AND TG_OP = 'UPDATE' THEN
    IF LOWER(NEW.status) = 'completed' AND LOWER(COALESCE(OLD.status, '')) <> 'completed' THEN
      PERFORM public.enqueue_notification(
        NEW.partner_user_id,
        'Order Completed (' || NEW.transaction_number || ')',
        'Two-party payment confirmation finished for Rs ' || COALESCE(NEW.final_amount, NEW.agreed_amount) || '.',
        'order_completed',
        NEW.id,
        'trx_done_p_' || NEW.id::TEXT,
        'partner:transactions'
      );
      PERFORM public.enqueue_notification(
        NEW.user_id,
        'Order Finalized (' || NEW.transaction_number || ')',
        'Transaction completed cleanly for Rs ' || COALESCE(NEW.final_amount, NEW.agreed_amount) || '.',
        'order_completed',
        NEW.id,
        'trx_done_u_' || NEW.id::TEXT,
        'seller:transactions'
      );
      PERFORM public.notify_admins(
        'Transaction Completed (' || NEW.transaction_number || ')',
        'Rs ' || COALESCE(NEW.final_amount, NEW.agreed_amount) || ' settled cleanly (' || NEW.transaction_type || ').',
        'transaction_completed',
        NEW.id,
        'adm_trx_' || NEW.id::TEXT,
        'admin:website'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_payment_records_evt ON public.payment_records;
CREATE TRIGGER trg_notify_payment_records_evt
  AFTER INSERT ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_transactions_and_payments();

DROP TRIGGER IF EXISTS trg_notify_transactions_evt ON public.transactions;
CREATE TRIGGER trg_notify_transactions_evt
  AFTER UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_transactions_and_payments();

-- 4F. Triggers on Book Stalls & Scrap Owners Registrations / Admin Status Changes
CREATE OR REPLACE FUNCTION public.trg_notify_partner_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_label TEXT;
  v_biz_name TEXT;
BEGIN
  IF TG_TABLE_NAME = 'book_stalls' THEN
    v_label := 'Book Stall';
    v_biz_name := NEW.stall_name;
  ELSE
    v_label := 'Scrap Owner';
    v_biz_name := NEW.business_name;
  END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_admins(
      'New ' || v_label || ' Registration Request',
      COALESCE(NEW.owner_name, 'Applicant') || ' applied for "' || v_biz_name || '" (' || COALESCE(NEW.licence_number, 'Licence Pending') || ').',
      'admin_approval',
      NEW.user_id,
      'adm_reg_' || TG_TABLE_NAME || '_' || NEW.id::TEXT,
      'admin:approvals',
      NEW.user_id
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    IF NEW.approval_status = 'approved' THEN
      PERFORM public.enqueue_notification(
        NEW.user_id,
        v_label || ' Approved!',
        'Your business "' || v_biz_name || '" is verified. Partner console unlocked.',
        'account_approved',
        NEW.id,
        'part_ok_' || NEW.id::TEXT || '_' || NEW.approval_status,
        'partner:console'
      );
    ELSIF NEW.approval_status IN ('rejected', 'suspended', 'removed') THEN
      PERFORM public.enqueue_notification(
        NEW.user_id,
        v_label || ' Account ' || INITCAP(NEW.approval_status),
        'Your partner status for "' || v_biz_name || '" is now ' || NEW.approval_status || '.',
        'account_' || NEW.approval_status,
        NEW.id,
        'part_' || NEW.approval_status || '_' || NEW.id::TEXT,
        'seller:dashboard'
      );
      IF NEW.approval_status IN ('suspended', 'removed') THEN
        PERFORM public.notify_admins(
          'Owner Account ' || INITCAP(NEW.approval_status) || ': ' || v_biz_name,
          v_label || ' "' || v_biz_name || '" was marked ' || NEW.approval_status || '.',
          'owner_status_audit',
          NEW.id,
          'adm_st_' || NEW.approval_status || '_' || NEW.id::TEXT,
          'admin:owner-management'
        );
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_book_stalls_evt ON public.book_stalls;
CREATE TRIGGER trg_notify_book_stalls_evt
  AFTER INSERT OR UPDATE ON public.book_stalls
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_partner_lifecycle();

DROP TRIGGER IF EXISTS trg_notify_scrap_owners_evt ON public.scrap_owners;
CREATE TRIGGER trg_notify_scrap_owners_evt
  AFTER INSERT OR UPDATE ON public.scrap_owners
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_partner_lifecycle();

-- 4G. Suspicious Activity, Duplicate Alerts & Complaints -> Admins Only
CREATE OR REPLACE FUNCTION public.trg_notify_admin_security_events()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'account_risk_events' AND NEW.risk_score >= 25 THEN
    PERFORM public.notify_admins(
      'Suspicious Account Alert (Risk ' || NEW.risk_score || '/100)',
      'Account ' || NEW.email || ' triggered ' || NEW.event_type || '.',
      'security_alert',
      NEW.id,
      'adm_risk_' || NEW.id::TEXT,
      'admin:security-alerts',
      NEW.user_id
    );
  ELSIF TG_TABLE_NAME = 'duplicate_alerts' THEN
    PERFORM public.notify_admins(
      'Potential Duplicate Listing Flagged',
      'Detection: ' || NEW.detection_method || ' (Similarity ' || NEW.similarity_score || '%).',
      'duplicate_alert',
      NEW.request_id,
      'adm_dup_' || NEW.id::TEXT,
      'admin:book-verification',
      NEW.user_id
    );
  ELSIF TG_TABLE_NAME = 'complaints' THEN
    PERFORM public.notify_admins(
      'New Support Dispute / Ticket (' || NEW.ticket_number || ')',
      NEW.subject,
      'platform_alert',
      NEW.id,
      'adm_comp_' || NEW.id::TEXT,
      'admin:complaints',
      NEW.filed_by
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_risk_evt ON public.account_risk_events;
CREATE TRIGGER trg_notify_risk_evt
  AFTER INSERT ON public.account_risk_events
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_admin_security_events();

DROP TRIGGER IF EXISTS trg_notify_dup_evt ON public.duplicate_alerts;
CREATE TRIGGER trg_notify_dup_evt
  AFTER INSERT ON public.duplicate_alerts
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_admin_security_events();

DROP TRIGGER IF EXISTS trg_notify_comp_evt ON public.complaints;
CREATE TRIGGER trg_notify_comp_evt
  AFTER INSERT ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.trg_notify_admin_security_events();

-- 5. Strict Recipient-Only RLS Policies on public.notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_pol RECORD;
BEGIN
  FOR v_pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'notifications'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.notifications', v_pol.policyname);
  END LOOP;
END $$;

-- Strict privacy: EVERY user (including Admins) reads ONLY notifications addressed to their own user_id
CREATE POLICY "User views own notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "User updates own notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Prevent clients from forging notifications to OTHER users or spoofing admin alerts
CREATE POLICY "Users can insert self notifications only" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Service role full access on notifications" ON public.notifications
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- 6. Ensure Supabase Realtime pushes full row deltas on public.notifications
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;
