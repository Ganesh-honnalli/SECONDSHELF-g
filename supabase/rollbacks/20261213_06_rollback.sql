-- Rollback for Migration 06: AI Condition Assessment, Dynamic Pricing & Fraud Screening
DROP INDEX IF EXISTS idx_book_verif_review_status;
DROP INDEX IF EXISTS idx_book_requests_ai_review;

ALTER TABLE IF EXISTS public.scrap_images
  DROP COLUMN IF EXISTS ai_material_confidence,
  DROP COLUMN IF EXISTS ai_material_category;

ALTER TABLE IF EXISTS public.scrap_requests
  DROP COLUMN IF EXISTS ai_material_override,
  DROP COLUMN IF EXISTS ai_material_confidence,
  DROP COLUMN IF EXISTS ai_material_category;

ALTER TABLE IF EXISTS public.book_verifications
  DROP COLUMN IF EXISTS inspected_at,
  DROP COLUMN IF EXISTS user_appealed_at,
  DROP COLUMN IF EXISTS user_appeal_reason,
  DROP COLUMN IF EXISTS admin_decided_at,
  DROP COLUMN IF EXISTS admin_decided_by,
  DROP COLUMN IF EXISTS admin_decision_reason,
  DROP COLUMN IF EXISTS admin_decision,
  DROP COLUMN IF EXISTS review_status,
  DROP COLUMN IF EXISTS estimated_seller_amount,
  DROP COLUMN IF EXISTS payout_percentage,
  DROP COLUMN IF EXISTS reference_book_value,
  DROP COLUMN IF EXISTS limitations,
  DROP COLUMN IF EXISTS handwriting_report,
  DROP COLUMN IF EXISTS missing_pages_report,
  DROP COLUMN IF EXISTS fraud_signals,
  DROP COLUMN IF EXISTS detected_defects,
  DROP COLUMN IF EXISTS condition_category,
  DROP COLUMN IF EXISTS condition_score,
  DROP COLUMN IF EXISTS image_references,
  DROP COLUMN IF EXISTS ai_model_version,
  DROP COLUMN IF EXISTS ai_model_name,
  DROP COLUMN IF EXISTS user_id;

ALTER TABLE IF EXISTS public.book_requests
  DROP COLUMN IF EXISTS price_dispute_reason,
  DROP COLUMN IF EXISTS price_dispute_status,
  DROP COLUMN IF EXISTS ai_model_version,
  DROP COLUMN IF EXISTS ai_review_status,
  DROP COLUMN IF EXISTS ai_confidence_score,
  DROP COLUMN IF EXISTS ai_estimated_amount,
  DROP COLUMN IF EXISTS ai_payout_percentage,
  DROP COLUMN IF EXISTS ai_condition_category,
  DROP COLUMN IF EXISTS ai_condition_score;
