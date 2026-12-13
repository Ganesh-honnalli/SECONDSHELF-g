-- ====================================================================
-- SECOND SHELF - Migration 02: Book Verification, AI Condition, Quality & Duplicates
-- Safe, Additive, Reversible Migration
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. Extend book_requests with verification, AI assessment & valuation explanation metadata
ALTER TABLE IF EXISTS public.book_requests
  ADD COLUMN IF NOT EXISTS content_hash TEXT,
  ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending_review'
    CHECK (verification_status IN ('pending_review', 'auto_verified', 'needs_manual_review', 'verified_by_human', 'mismatch_flagged', 'rejected')),
  ADD COLUMN IF NOT EXISTS ai_condition_grade TEXT CHECK (ai_condition_grade IN ('A', 'B', 'C', 'D')),
  ADD COLUMN IF NOT EXISTS ai_condition_label TEXT,
  ADD COLUMN IF NOT EXISTS ai_condition_confidence NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS ai_detected_issues JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_limitations_note TEXT DEFAULT 'Visual AI only evaluates visible surfaces in uploaded photographs; missing pages or internal damage not shown cannot be inferred.',
  ADD COLUMN IF NOT EXISTS stall_final_condition TEXT CHECK (stall_final_condition IN ('Like New', 'Good', 'Used', 'Old or Damaged')),
  ADD COLUMN IF NOT EXISTS stall_inspection_notes TEXT,
  ADD COLUMN IF NOT EXISTS stall_overrode_ai BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS estimated_price_min NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS estimated_price_max NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS valuation_explanation JSONB;

-- 2. Extend book_images with spine/ISBN photo types, quality checks, live camera evidence & pHash
DO $$
BEGIN
  ALTER TABLE IF EXISTS public.book_images DROP CONSTRAINT IF EXISTS book_images_image_type_check;
  ALTER TABLE IF EXISTS public.book_images ADD CONSTRAINT book_images_image_type_check
    CHECK (image_type IN ('front_cover', 'back_cover', 'inside_page', 'isbn_barcode', 'book_spine', 'other'));
EXCEPTION
  WHEN OTHERS THEN RAISE NOTICE 'book_images_image_type_check notice: %', SQLERRM;
END $$;

ALTER TABLE IF EXISTS public.book_images
  ADD COLUMN IF NOT EXISTS phash TEXT,
  ADD COLUMN IF NOT EXISTS sha256_hash TEXT,
  ADD COLUMN IF NOT EXISTS blur_score NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS brightness_score NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS quality_status TEXT DEFAULT 'passed' CHECK (quality_status IN ('passed', 'warning', 'rejected')),
  ADD COLUMN IF NOT EXISTS quality_warnings JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_live_camera BOOLEAN DEFAULT false;

-- 3. Book Verifications Ledger (tracks OCR, ISBN-10/13, metadata comparison, AI vs human override)
CREATE TABLE IF NOT EXISTS public.book_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.book_requests(id) ON DELETE CASCADE UNIQUE,
  submitted_isbn TEXT,
  extracted_isbn TEXT,
  isbn_10 TEXT,
  isbn_13 TEXT,
  isbn_valid BOOLEAN DEFAULT false,
  ocr_text TEXT,
  ocr_engine TEXT,
  ocr_confidence NUMERIC(5, 2),
  extracted_title TEXT,
  extracted_author TEXT,
  extracted_publisher TEXT,
  extracted_edition TEXT,
  title_similarity NUMERIC(5, 2),
  author_similarity NUMERIC(5, 2),
  mismatches JSONB DEFAULT '[]'::jsonb,
  missing_fields JSONB DEFAULT '[]'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'needs_manual_review'
    CHECK (verification_status IN ('needs_manual_review', 'verified', 'mismatch_detected', 'rejected')),
  manual_corrected_data JSONB,
  ai_condition_prediction TEXT CHECK (ai_condition_prediction IN ('A', 'B', 'C', 'D')),
  ai_confidence NUMERIC(5, 2),
  ai_visual_issues JSONB DEFAULT '[]'::jsonb,
  human_override_condition TEXT CHECK (human_override_condition IN ('Like New', 'Good', 'Used', 'Old or Damaged')),
  human_inspector_id UUID REFERENCES public.profiles(id),
  human_inspection_notes TEXT,
  human_inspected_at TIMESTAMPTZ,
  reviewed_by_admin UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Duplicate Book Detection Alerts (allows multi-copy listings without blind auto-rejection)
CREATE TABLE IF NOT EXISTS public.duplicate_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.book_requests(id) ON DELETE CASCADE,
  matched_request_id UUID REFERENCES public.book_requests(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  matched_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  detection_method TEXT NOT NULL,
  similarity_score NUMERIC(5, 2) DEFAULT 0,
  phash_distance INT,
  same_isbn BOOLEAN DEFAULT false,
  legitimate_multi_copy BOOLEAN DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'legitimate_multi_copy', 'confirmed_duplicate', 'dismissed')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for fast duplicate, ISBN, hash & trigram lookup
CREATE INDEX IF NOT EXISTS idx_book_requests_isbn ON public.book_requests(isbn);
CREATE INDEX IF NOT EXISTS idx_book_requests_content_hash ON public.book_requests(content_hash);
CREATE INDEX IF NOT EXISTS idx_book_requests_title_trgm ON public.book_requests USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_book_images_phash ON public.book_images(phash);
CREATE INDEX IF NOT EXISTS idx_book_images_sha256 ON public.book_images(sha256_hash);
CREATE INDEX IF NOT EXISTS idx_duplicate_alerts_status ON public.duplicate_alerts(status, created_at DESC);

-- RLS Policies
ALTER TABLE public.book_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duplicate_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Book verifications view" ON public.book_verifications;
CREATE POLICY "Book verifications view" ON public.book_verifications
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.book_requests br WHERE br.id = request_id AND br.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Book verifications insert" ON public.book_verifications;
CREATE POLICY "Book verifications insert" ON public.book_verifications
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.book_requests br WHERE br.id = request_id AND br.user_id = auth.uid())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Book verifications update" ON public.book_verifications;
CREATE POLICY "Book verifications update" ON public.book_verifications
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.book_requests br WHERE br.id = request_id AND br.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Duplicate alerts admin and owner select" ON public.duplicate_alerts;
CREATE POLICY "Duplicate alerts admin and owner select" ON public.duplicate_alerts
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Duplicate alerts insert authenticated" ON public.duplicate_alerts;
CREATE POLICY "Duplicate alerts insert authenticated" ON public.duplicate_alerts
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Duplicate alerts admin update" ON public.duplicate_alerts;
CREATE POLICY "Duplicate alerts admin update" ON public.duplicate_alerts
  FOR UPDATE TO authenticated USING (public.is_admin());
