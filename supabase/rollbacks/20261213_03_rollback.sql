-- ====================================================================
-- ROLLBACK 03: Revert Account Risk, Disposable Domains, Reviews & Trust Score Additions
-- ====================================================================

DROP FUNCTION IF EXISTS public.recompute_user_trust_score(UUID);
DROP TABLE IF EXISTS public.reviews;
DROP TABLE IF EXISTS public.trust_appeals;
DROP TABLE IF EXISTS public.trust_scores;
DROP TABLE IF EXISTS public.account_risk_events;
DROP TABLE IF EXISTS public.disposable_email_domains;
