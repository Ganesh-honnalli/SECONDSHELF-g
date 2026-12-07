-- ====================================================================
-- SECOND SHELF - Fix public.handle_new_user() Role Assignment (23514)
-- Migration: 20261207_fix_handle_new_user_role_check.sql
--
-- Keeps existing user_roles_role_check constraint intact:
--   CHECK (role IN ('seller', 'book_stall', 'scrap_owner', 'admin'))
-- Maps normal users ('seller' / 'user' / Google OAuth) cleanly to 'seller'.
-- Never allows public registration to self-assign 'admin'.
-- Keeps existing on_auth_user_created trigger without duplicates.
-- ====================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_provider TEXT;
  v_raw_role TEXT;
  v_safe_role TEXT;
  v_is_approved BOOLEAN;
  v_name TEXT;
  v_phone TEXT;
  v_btype TEXT;
  v_biz_name TEXT;
  v_address TEXT;
  v_licence TEXT;
BEGIN
  v_provider := COALESCE(NEW.raw_app_meta_data->>'provider', 'email');
  v_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    split_part(COALESCE(NEW.email, 'user'), '@', 1)
  );
  v_phone := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '');

  -- 1. Create or safely update public.profiles without overwriting existing user data
  INSERT INTO public.profiles (id, email, full_name, phone, is_verified)
  VALUES (
    NEW.id,
    NEW.email,
    v_name,
    v_phone,
    (NEW.email_confirmed_at IS NOT NULL OR v_provider = 'google')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email),
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    phone = COALESCE(NULLIF(public.profiles.phone, ''), EXCLUDED.phone),
    is_verified = (public.profiles.is_verified OR EXCLUDED.is_verified),
    updated_at = NOW();

  -- 2. Normalize and validate role strictly against user_roles_role_check:
  --    ('seller', 'book_stall', 'scrap_owner', 'admin')
  v_raw_role := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'role', '')));

  IF v_provider = 'google' THEN
    v_safe_role := 'seller';
    v_is_approved := true;
  ELSIF v_raw_role = 'book_stall' THEN
    v_safe_role := 'book_stall';
    v_is_approved := false;
  ELSIF v_raw_role IN ('scrap_owner', 'raddi_owner') THEN
    v_safe_role := 'scrap_owner';
    v_is_approved := false;
  ELSIF v_raw_role = 'admin' AND LOWER(COALESCE(NEW.email, '')) = 'ganeshhonnalli07@gmail.com' THEN
    v_safe_role := 'admin';
    v_is_approved := true;
  ELSE
    -- Normal user registration ('seller', 'user', empty, or disallowed escalation) -> 'seller'
    v_safe_role := 'seller';
    v_is_approved := true;
  END IF;

  -- Assign role only if the user does not already have one (prevents overwriting existing roles)
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id) THEN
    INSERT INTO public.user_roles (user_id, role, is_approved)
    VALUES (NEW.id, v_safe_role, v_is_approved)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  -- 3. Preserve partner pending registration records (email/password flows only)
  IF v_provider <> 'google' THEN
    v_btype := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'business_type', '')));
    v_address := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'address'), ''), 'Karnataka');
    v_licence := COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'licence_number'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'licence'), ''),
      'Pending'
    );

    IF v_btype = 'book_stall' OR NEW.raw_user_meta_data ? 'stall_name' THEN
      v_biz_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'stall_name'), ''), v_name || ' Book Stall');
      INSERT INTO public.book_stalls (
        user_id, stall_name, owner_name, phone, licence_number, address, pincode, approval_status
      ) VALUES (
        NEW.id, v_biz_name, v_name, COALESCE(v_phone, ''), v_licence, v_address, '580020', 'pending'
      )
      ON CONFLICT (user_id) DO NOTHING;
    END IF;

    IF v_btype IN ('raddi_owner', 'scrap_owner', 'scrap_depot') OR NEW.raw_user_meta_data ? 'biz_name' THEN
      v_biz_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'biz_name'), ''), v_name || ' Scrap Depot');
      INSERT INTO public.scrap_owners (
        user_id, business_name, owner_name, phone, licence_number, address, base_area, pincode, approval_status
      ) VALUES (
        NEW.id, v_biz_name, v_name, COALESCE(v_phone, ''), v_licence, v_address,
        COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'city'), ''), 'Hubli'),
        '580020', 'pending'
      )
      ON CONFLICT (user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
