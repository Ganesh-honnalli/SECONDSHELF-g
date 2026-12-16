-- Rollback for Migration 07: Real-Time Notifications & Triggers
DROP TRIGGER IF EXISTS trg_notify_comp_evt ON public.complaints;
DROP TRIGGER IF EXISTS trg_notify_dup_evt ON public.duplicate_alerts;
DROP TRIGGER IF EXISTS trg_notify_risk_evt ON public.account_risk_events;
DROP TRIGGER IF EXISTS trg_notify_scrap_owners_evt ON public.scrap_owners;
DROP TRIGGER IF EXISTS trg_notify_book_stalls_evt ON public.book_stalls;
DROP TRIGGER IF EXISTS trg_notify_transactions_evt ON public.transactions;
DROP TRIGGER IF EXISTS trg_notify_payment_records_evt ON public.payment_records;
DROP TRIGGER IF EXISTS trg_notify_handover_events_evt ON public.handover_events;
DROP TRIGGER IF EXISTS trg_notify_scrap_offers_evt ON public.scrap_offers;
DROP TRIGGER IF EXISTS trg_notify_scrap_requests_evt ON public.scrap_requests;
DROP TRIGGER IF EXISTS trg_notify_book_offers_evt ON public.book_offers;
DROP TRIGGER IF EXISTS trg_notify_book_verifications_evt ON public.book_verifications;
DROP TRIGGER IF EXISTS trg_notify_book_requests_evt ON public.book_requests;

DROP FUNCTION IF EXISTS public.trg_notify_admin_security_events();
DROP FUNCTION IF EXISTS public.trg_notify_partner_lifecycle();
DROP FUNCTION IF EXISTS public.trg_notify_transactions_and_payments();
DROP FUNCTION IF EXISTS public.trg_notify_handover_events();
DROP FUNCTION IF EXISTS public.trg_notify_scrap_offers();
DROP FUNCTION IF EXISTS public.trg_notify_scrap_requests();
DROP FUNCTION IF EXISTS public.trg_notify_book_offers();
DROP FUNCTION IF EXISTS public.trg_notify_book_verifications();
DROP FUNCTION IF EXISTS public.trg_notify_book_requests();
DROP FUNCTION IF EXISTS public.notify_admins(TEXT, TEXT, TEXT, UUID, TEXT, TEXT, UUID, JSONB);
DROP FUNCTION IF EXISTS public.enqueue_notification(UUID, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, UUID, JSONB);

DROP INDEX IF EXISTS idx_notifications_user_unread_ts;
DROP INDEX IF EXISTS idx_notifications_dedupe_unique;

ALTER TABLE IF EXISTS public.notifications
  DROP COLUMN IF EXISTS metadata,
  DROP COLUMN IF EXISTS read_at,
  DROP COLUMN IF EXISTS actor_user_id,
  DROP COLUMN IF EXISTS action_target,
  DROP COLUMN IF EXISTS dedupe_key;
