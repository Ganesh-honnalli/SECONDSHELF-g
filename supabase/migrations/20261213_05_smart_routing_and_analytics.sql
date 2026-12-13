-- ====================================================================
-- SECOND SHELF - Migration 05: Smart Recycler Assignment & Dijkstra Routes
-- Safe, Additive, Reversible Migration
-- ====================================================================

-- 1. Smart Recycler Assignment History & Capacity-Aware Rankings
CREATE TABLE IF NOT EXISTS public.scrap_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.scrap_requests(id) ON DELETE CASCADE,
  scrap_owner_id UUID NOT NULL REFERENCES public.scrap_owners(id) ON DELETE CASCADE,
  match_score NUMERIC(6, 2) NOT NULL,
  distance_km NUMERIC(8, 2),
  remaining_capacity_kg NUMERIC(10, 2),
  performance_score NUMERIC(5, 2),
  match_reasons JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'recommended'
    CHECK (status IN ('recommended', 'offered', 'accepted', 'declined', 'expired')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Saved Scrap Collection Routes (Dijkstra Shortest Path Records)
CREATE TABLE IF NOT EXISTS public.collection_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scrap_owner_id UUID NOT NULL REFERENCES public.scrap_owners(id) ON DELETE CASCADE,
  algorithm TEXT NOT NULL DEFAULT 'dijkstra',
  routing_source TEXT NOT NULL DEFAULT 'road_graph',
  origin_label TEXT NOT NULL,
  origin_node JSONB NOT NULL,
  destination_nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ordered_path JSONB NOT NULL DEFAULT '[]'::jsonb,
  alternative_routes JSONB DEFAULT '[]'::jsonb,
  total_distance_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
  estimated_duration_min NUMERIC(8, 1) DEFAULT 0,
  execution_time_ms NUMERIC(8, 3) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scrap_assignments_req ON public.scrap_assignments(request_id, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_collection_routes_owner ON public.collection_routes(scrap_owner_id, created_at DESC);

ALTER TABLE public.scrap_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_routes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Scrap assignments view" ON public.scrap_assignments;
CREATE POLICY "Scrap assignments view" ON public.scrap_assignments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.scrap_requests sr WHERE sr.id = request_id AND sr.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.scrap_owners so WHERE so.id = scrap_owner_id AND so.user_id = auth.uid())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Scrap assignments insert authenticated" ON public.scrap_assignments;
CREATE POLICY "Scrap assignments insert authenticated" ON public.scrap_assignments
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.scrap_requests sr WHERE sr.id = request_id AND sr.user_id = auth.uid())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Collection routes owner and admin access" ON public.collection_routes;
CREATE POLICY "Collection routes owner and admin access" ON public.collection_routes
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.scrap_owners so WHERE so.id = scrap_owner_id AND so.user_id = auth.uid())
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.scrap_owners so WHERE so.id = scrap_owner_id AND so.user_id = auth.uid())
    OR public.is_admin()
  );
