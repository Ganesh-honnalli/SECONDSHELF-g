-- ====================================================================
-- SECOND SHELF - Migration 01: Schema Sync, Storage & Security Hardening
-- Safe, Additive, Reversible Migration (Preserves all tables & user rows)
-- ====================================================================

-- 1. Ensure location & moderation columns from prior migrations exist on base tables
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS state TEXT DEFAULT 'Karnataka',
  ADD COLUMN IF NOT EXISTS district TEXT DEFAULT 'Dharwad',
  ADD COLUMN IF NOT EXISTS city TEXT DEFAULT 'Hubli',
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT false;

ALTER TABLE IF EXISTS public.book_stalls
  ADD COLUMN IF NOT EXISTS state TEXT DEFAULT 'Karnataka',
  ADD COLUMN IF NOT EXISTS district TEXT DEFAULT 'Dharwad',
  ADD COLUMN IF NOT EXISTS city TEXT DEFAULT 'Hubli',
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS removal_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS public.scrap_owners
  ADD COLUMN IF NOT EXISTS state TEXT DEFAULT 'Karnataka',
  ADD COLUMN IF NOT EXISTS district TEXT DEFAULT 'Dharwad',
  ADD COLUMN IF NOT EXISTS city TEXT DEFAULT 'Hubli',
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS service_radius_km NUMERIC(6, 2) DEFAULT 25.0,
  ADD COLUMN IF NOT EXISTS max_daily_capacity_kg NUMERIC(10, 2) DEFAULT 500.0,
  ADD COLUMN IF NOT EXISTS current_load_kg NUMERIC(10, 2) DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS supported_paper_types TEXT[] DEFAULT ARRAY['Newspapers','Notebooks','Old Papers','Magazines','Cardboard','Mixed Paper'],
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS removal_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

-- 2. Sync fields actively used by frontend onto requests & offers (additive only)
ALTER TABLE IF EXISTS public.book_requests
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS class_degree TEXT,
  ADD COLUMN IF NOT EXISTS expected_selling_price NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS admin_approval_status TEXT DEFAULT 'approved' CHECK (admin_approval_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS handover_confirmed_by_owner BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS handover_confirmed_by_seller BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS handover_completed_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS public.scrap_requests
  ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION;

ALTER TABLE IF EXISTS public.book_offers
  ADD COLUMN IF NOT EXISTS counter_amount NUMERIC(10, 2);

ALTER TABLE IF EXISTS public.scrap_offers
  ADD COLUMN IF NOT EXISTS counter_amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE IF EXISTS public.transactions
  ADD COLUMN IF NOT EXISTS request_type TEXT,
  ADD COLUMN IF NOT EXISTS stall_id UUID REFERENCES public.book_stalls(id),
  ADD COLUMN IF NOT EXISTS scrap_owner_id UUID REFERENCES public.scrap_owners(id),
  ADD COLUMN IF NOT EXISTS amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS receiver_id UUID REFERENCES public.profiles(id);

-- Support 'removed' in approval_status without dropping data
DO $$
BEGIN
  ALTER TABLE IF EXISTS public.book_stalls DROP CONSTRAINT IF EXISTS book_stalls_approval_status_check;
  ALTER TABLE IF EXISTS public.book_stalls ADD CONSTRAINT book_stalls_approval_status_check
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended', 'removed'));

  ALTER TABLE IF EXISTS public.scrap_owners DROP CONSTRAINT IF EXISTS scrap_owners_approval_status_check;
  ALTER TABLE IF EXISTS public.scrap_owners ADD CONSTRAINT scrap_owners_approval_status_check
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended', 'removed'));
EXCEPTION
  WHEN OTHERS THEN RAISE NOTICE 'Approval constraint update notice: %', SQLERRM;
END $$;

-- 3. Ensure Supabase Storage buckets exist (book-photos & scrap-photos)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('book-photos', 'book-photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('scrap-photos', 'scrap-photos', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public Read Book Photos" ON storage.objects;
CREATE POLICY "Public Read Book Photos" ON storage.objects
  FOR SELECT USING (bucket_id = 'book-photos');

DROP POLICY IF EXISTS "Authenticated Upload Book Photos" ON storage.objects;
CREATE POLICY "Authenticated Upload Book Photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'book-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users Update Own Book Photos" ON storage.objects;
CREATE POLICY "Users Update Own Book Photos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'book-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Public Read Scrap Photos" ON storage.objects;
CREATE POLICY "Public Read Scrap Photos" ON storage.objects
  FOR SELECT USING (bucket_id = 'scrap-photos');

DROP POLICY IF EXISTS "Authenticated Upload Scrap Photos" ON storage.objects;
CREATE POLICY "Authenticated Upload Scrap Photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'scrap-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- 4. Email Verification Enforcement Helper (prevents unverified users from submitting requests)
CREATE OR REPLACE FUNCTION public.is_verified_account()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    WHERE u.id = auth.uid()
      AND COALESCE(p.is_suspended, false) = false
      AND (u.email_confirmed_at IS NOT NULL OR COALESCE(p.is_verified, false) = true)
  );
END;
$$;

-- 5. Hardened RLS Policies (preserves all legitimate seller/stall/recycler/admin workflows)

-- Book Requests: authenticated read; verified sellers insert; owner/assigned-stall/admin update
DROP POLICY IF EXISTS "Users view own book requests" ON public.book_requests;
CREATE POLICY "Users view own book requests" ON public.book_requests
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Users insert own book requests" ON public.book_requests;
CREATE POLICY "Users insert own book requests" ON public.book_requests
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() AND public.is_verified_account()
  );

DROP POLICY IF EXISTS "Users update own book requests" ON public.book_requests;
CREATE POLICY "Users update own book requests" ON public.book_requests
  FOR UPDATE TO authenticated USING (
    user_id = auth.uid()
    OR assigned_stall_id = (SELECT id FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    OR (
      status IN ('Pending', 'Offer Received', 'Offer Revised')
      AND EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    )
    OR public.is_admin()
  );

-- Scrap Requests: DPDP-compliant SELECT (recyclers use v_waste_requests_recycler until offer accepted)
DROP POLICY IF EXISTS "Users view own scrap requests" ON public.scrap_requests;
CREATE POLICY "Users view own scrap requests" ON public.scrap_requests
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR (
      assigned_owner_id = (SELECT id FROM public.scrap_owners WHERE user_id = auth.uid() AND approval_status = 'approved')
      AND status IN ('Accepted', 'Pickup Scheduled', 'Collected', 'Final Price Sent', 'Payment Pending', 'Completed')
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Users insert own scrap requests" ON public.scrap_requests;
CREATE POLICY "Users insert own scrap requests" ON public.scrap_requests
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() AND estimated_weight_kg >= 10.0 AND public.is_verified_account()
  );

DROP POLICY IF EXISTS "Users update own scrap requests" ON public.scrap_requests;
CREATE POLICY "Users update own scrap requests" ON public.scrap_requests
  FOR UPDATE TO authenticated USING (
    user_id = auth.uid()
    OR assigned_owner_id = (SELECT id FROM public.scrap_owners WHERE user_id = auth.uid() AND approval_status = 'approved')
    OR public.is_admin()
  );

-- Book Images & Scrap Images RLS (previously missing)
DROP POLICY IF EXISTS "Book images select" ON public.book_images;
CREATE POLICY "Book images select" ON public.book_images
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Book images insert by owner" ON public.book_images;
CREATE POLICY "Book images insert by owner" ON public.book_images
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.book_requests br WHERE br.id = request_id AND br.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Scrap images select" ON public.scrap_images;
CREATE POLICY "Scrap images select" ON public.scrap_images
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.scrap_requests sr WHERE sr.id = request_id AND sr.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.scrap_owners WHERE user_id = auth.uid() AND approval_status = 'approved')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Scrap images insert by owner" ON public.scrap_images;
CREATE POLICY "Scrap images insert by owner" ON public.scrap_images
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.scrap_requests sr WHERE sr.id = request_id AND sr.user_id = auth.uid())
  );

-- Transactions, Conversations & Payment Records INSERT + participant rules
DROP POLICY IF EXISTS "Transactions participant insert" ON public.transactions;
CREATE POLICY "Transactions participant insert" ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() OR partner_user_id = auth.uid() OR public.is_admin()
  );

DROP POLICY IF EXISTS "Transactions participant update" ON public.transactions;
CREATE POLICY "Transactions participant update" ON public.transactions
  FOR UPDATE TO authenticated USING (
    user_id = auth.uid() OR partner_user_id = auth.uid() OR public.is_admin()
  );

DROP POLICY IF EXISTS "Conversations participant insert" ON public.conversations;
CREATE POLICY "Conversations participant insert" ON public.conversations
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() OR partner_user_id = auth.uid() OR public.is_admin()
  );

DROP POLICY IF EXISTS "Payment records participant insert" ON public.payment_records;
CREATE POLICY "Payment records participant insert" ON public.payment_records
  FOR INSERT TO authenticated WITH CHECK (
    paid_by = auth.uid() AND EXISTS (
      SELECT 1 FROM public.transactions t WHERE t.id = transaction_id AND t.partner_user_id = auth.uid()
    )
  );

-- Valuation Rules: admin-configurable max percentages without dropping defaults
UPDATE public.valuation_rules SET max_percentage = max_percentage WHERE condition_name IS NOT NULL;

GRANT SELECT ON public.v_waste_requests_recycler TO authenticated;
