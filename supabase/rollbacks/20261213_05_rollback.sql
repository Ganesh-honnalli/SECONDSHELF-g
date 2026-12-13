-- ====================================================================
-- ROLLBACK 05: Revert Smart Recycler Assignment & Collection Routes Additions
-- ====================================================================

DROP TABLE IF EXISTS public.collection_routes;
DROP TABLE IF EXISTS public.scrap_assignments;
