-- ====================================================================
-- ROLLBACK 04: Revert OTP Handover & Immutable Dispute Evidence Additions
-- ====================================================================

DROP FUNCTION IF EXISTS public.confirm_handover_by_seller(UUID);
DROP FUNCTION IF EXISTS public.verify_handover_otp_by_owner(UUID, TEXT);
DROP FUNCTION IF EXISTS public.generate_handover_otp(UUID, INT);
DROP TRIGGER IF EXISTS trg_immutable_dispute_evidence ON public.dispute_evidence;
DROP FUNCTION IF EXISTS public.prevent_evidence_tampering();
DROP TABLE IF EXISTS public.dispute_evidence;
DROP TABLE IF EXISTS public.handover_events;
DROP TABLE IF EXISTS public.handover_otps;
