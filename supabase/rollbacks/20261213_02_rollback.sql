-- ====================================================================
-- ROLLBACK 02: Revert Book Verification & Duplicate Detection Additions
-- ====================================================================

DROP TABLE IF EXISTS public.duplicate_alerts;
DROP TABLE IF EXISTS public.book_verifications;

DROP INDEX IF EXISTS idx_book_images_sha256;
DROP INDEX IF EXISTS idx_book_images_phash;
DROP INDEX IF EXISTS idx_book_requests_title_trgm;
DROP INDEX IF EXISTS idx_book_requests_content_hash;
DROP INDEX IF EXISTS idx_book_requests_isbn;

ALTER TABLE IF EXISTS public.book_images
  DROP COLUMN IF EXISTS is_live_camera,
  DROP COLUMN IF EXISTS quality_warnings,
  DROP COLUMN IF EXISTS quality_status,
  DROP COLUMN IF EXISTS brightness_score,
  DROP COLUMN IF EXISTS blur_score,
  DROP COLUMN IF EXISTS sha256_hash,
  DROP COLUMN IF EXISTS phash;

ALTER TABLE IF EXISTS public.book_requests
  DROP COLUMN IF EXISTS valuation_explanation,
  DROP COLUMN IF EXISTS estimated_price_max,
  DROP COLUMN IF EXISTS estimated_price_min,
  DROP COLUMN IF EXISTS stall_overrode_ai,
  DROP COLUMN IF EXISTS stall_inspection_notes,
  DROP COLUMN IF EXISTS stall_final_condition,
  DROP COLUMN IF EXISTS ai_limitations_note,
  DROP COLUMN IF EXISTS ai_detected_issues,
  DROP COLUMN IF EXISTS ai_condition_confidence,
  DROP COLUMN IF EXISTS ai_condition_label,
  DROP COLUMN IF EXISTS ai_condition_grade,
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS content_hash;
