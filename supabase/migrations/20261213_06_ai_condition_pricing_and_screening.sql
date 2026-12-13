-- ====================================================================
-- SECOND SHELF - Migration 06: AI Condition Assessment, Dynamic Pricing & Fraud Screening
-- Safe, Additive, Reversible Migration (Preserves all existing users & records)
-- ====================================================================

-- 1. Extend book_requests with 0-100 AI condition score, 6-tier category, payout %, price disputes & review holds
ALTER TABLE IF EXISTS public.book_requests
  ADD COLUMN IF NOT EXISTS ai_condition_score NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS ai_condition_category TEXT
    CHECK (ai_condition_category IN ('Excellent', 'Very Good', 'Good', 'Fair', 'Poor', 'Very Poor')),
  ADD COLUMN IF NOT EXISTS ai_payout_percentage NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS ai_estimated_amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS ai_confidence_score NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS ai_review_status TEXT DEFAULT 'pending'
    CHECK (ai_review_status IN ('pending', 'assessed', 'unable_to_assess', 'AI Review Required', 'admin_approved', 'admin_rejected', 'new_photos_requested', 'appealed')),
  ADD COLUMN IF NOT EXISTS ai_model_version TEXT,
  ADD COLUMN IF NOT EXISTS price_dispute_status TEXT DEFAULT 'none'
    CHECK (price_dispute_status IN ('none', 'accepted', 'disputed', 'resolved')),
  ADD COLUMN IF NOT EXISTS price_dispute_reason TEXT;

-- 2. Extend book_images check constraint to include damage_area close-ups
DO $$
BEGIN
  ALTER TABLE IF EXISTS public.book_images DROP CONSTRAINT IF EXISTS book_images_image_type_check;
  ALTER TABLE IF EXISTS public.book_images ADD CONSTRAINT book_images_image_type_check
    CHECK (image_type IN ('front_cover', 'back_cover', 'inside_page', 'isbn_barcode', 'book_spine', 'damage_area', 'other'));
EXCEPTION
  WHEN OTHERS THEN RAISE NOTICE 'book_images_image_type_check notice: %', SQLERRM;
END $$;

-- 3. Extend book_verifications (central structured AI Inspection & Admin Audit Record)
ALTER TABLE IF EXISTS public.book_verifications
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS ai_model_name TEXT DEFAULT 'SecondShelf-BookConditionCNN-v2 + OpenCV-DefectRegionCV',
  ADD COLUMN IF NOT EXISTS ai_model_version TEXT DEFAULT '2.0.0',
  ADD COLUMN IF NOT EXISTS image_references JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS condition_score NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS condition_category TEXT
    CHECK (condition_category IN ('Excellent', 'Very Good', 'Good', 'Fair', 'Poor', 'Very Poor')),
  ADD COLUMN IF NOT EXISTS detected_defects JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS fraud_signals JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS missing_pages_report JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS handwriting_report JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS limitations JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reference_book_value NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS payout_percentage NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS estimated_seller_amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS review_status TEXT DEFAULT 'assessed'
    CHECK (review_status IN ('assessed', 'unable_to_assess', 'AI Review Required', 'admin_approved', 'admin_rejected', 'new_photos_requested', 'appealed')),
  ADD COLUMN IF NOT EXISTS admin_decision TEXT
    CHECK (admin_decision IN ('pending', 'approved', 'rejected', 'new_photos_requested', 'ai_corrected')),
  ADD COLUMN IF NOT EXISTS admin_decision_reason TEXT,
  ADD COLUMN IF NOT EXISTS admin_decided_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS admin_decided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS user_appeal_reason TEXT,
  ADD COLUMN IF NOT EXISTS user_appealed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS inspected_at TIMESTAMPTZ DEFAULT NOW();

-- 4. Extend scrap_requests & scrap_images for separate Raddi material classification (NEVER textbook condition pricing)
ALTER TABLE IF EXISTS public.scrap_requests
  ADD COLUMN IF NOT EXISTS ai_material_category TEXT,
  ADD COLUMN IF NOT EXISTS ai_material_confidence NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS ai_material_override TEXT;

ALTER TABLE IF EXISTS public.scrap_images
  ADD COLUMN IF NOT EXISTS ai_material_category TEXT,
  ADD COLUMN IF NOT EXISTS ai_material_confidence NUMERIC(5, 2);

-- 5. Indexes for fast Admin queue filtering
CREATE INDEX IF NOT EXISTS idx_book_requests_ai_review ON public.book_requests(ai_review_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_book_verif_review_status ON public.book_verifications(review_status, inspected_at DESC);

-- 6. Strengthen Role Isolation RLS on book_requests & book_verifications:
--    Hold 'AI Review Required' / 'admin_rejected' books from normal Book Stall browsing until Admin clears them!
DROP POLICY IF EXISTS "Users view own book requests" ON public.book_requests;
CREATE POLICY "Users view own book requests" ON public.book_requests
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR (
      COALESCE(ai_review_status, 'pending') NOT IN ('AI Review Required', 'admin_rejected')
      AND EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    )
  );

DROP POLICY IF EXISTS "Book verifications view" ON public.book_verifications;
CREATE POLICY "Book verifications view" ON public.book_verifications
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.book_requests br WHERE br.id = request_id AND br.user_id = auth.uid())
    OR public.is_admin()
    OR (
      COALESCE(review_status, 'assessed') NOT IN ('AI Review Required', 'admin_rejected')
      AND EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    )
  );

-- Allow sellers to appeal AI flags/estimates on their own book_verifications, and admins to review/correct
DROP POLICY IF EXISTS "Book verifications update" ON public.book_verifications;
CREATE POLICY "Book verifications update" ON public.book_verifications
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.book_requests br WHERE br.id = request_id AND br.user_id = auth.uid())
    OR (
      COALESCE(review_status, 'assessed') NOT IN ('AI Review Required', 'admin_rejected')
      AND EXISTS (SELECT 1 FROM public.book_stalls WHERE user_id = auth.uid() AND approval_status = 'approved')
    )
    OR public.is_admin()
  );
