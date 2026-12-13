-- ====================================================================
-- ROLLBACK 01: Revert Storage / Helper Additions (Safe & Non-Destructive)
-- Preserves all user rows, profiles, requests, and transactions.
-- ====================================================================

DROP POLICY IF EXISTS "Payment records participant insert" ON public.payment_records;
DROP POLICY IF EXISTS "Conversations participant insert" ON public.conversations;
DROP POLICY IF EXISTS "Transactions participant update" ON public.transactions;
DROP POLICY IF EXISTS "Transactions participant insert" ON public.transactions;
DROP POLICY IF EXISTS "Scrap images insert by owner" ON public.scrap_images;
DROP POLICY IF EXISTS "Scrap images select" ON public.scrap_images;
DROP POLICY IF EXISTS "Book images insert by owner" ON public.book_images;
DROP POLICY IF EXISTS "Book images select" ON public.book_images;
DROP FUNCTION IF EXISTS public.is_verified_account();
