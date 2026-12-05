-- ====================================================================
-- SECOND SHELF - Complete Google OAuth & Authentication Security Fix
-- Migration: 20261205_auth_portal_and_google_oauth_fix.sql
-- ====================================================================

-- 1. Extend public.profiles to support Google profile picture & role label (non-destructive)
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user';

-- 2. Allow 'user' role in public.user_roles alongside legacy 'seller' and partner roles
DO $$
BEGIN
  ALTER TABLE IF EXISTS public.user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
  ALTER TABLE IF EXISTS public.user_roles ADD CONSTRAINT user_roles_role_check
    CHECK (role IN ('user', 'seller', 'book_stall', 'scrap_owner', 'raddi_owner', 'admin'));
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'user_roles constraint update notice: %', SQLERRM;
END $$;

-- 3. Unified, non-destructive auth.users trigger (supports Google OAuth + Email Signup + Partner Pending Apps)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_provider TEXT;
  v_name TEXT;
  v_avatar TEXT;
  v_phone TEXT;
  v_verified BOOLEAN;
  v_meta_role TEXT;
  v_assigned_role TEXT;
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
  v_avatar := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'picture'), '')
  );
  v_phone := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '');
  v_verified := (NEW.email_confirmed_at IS NOT NULL OR v_provider = 'google');

  -- Strictly disallow privilege escalation or partner creation via Google OAuth
  v_meta_role := NEW.raw_user_meta_data->>'role';
  IF v_provider = 'google' THEN
    v_assigned_role := 'user';
  ELSIF v_meta_role IN ('user', 'seller') THEN
    v_assigned_role := v_meta_role;
  ELSE
    v_assigned_role := 'user';
  END IF;

  -- Upsert public.profiles WITHOUT overwriting existing non-empty user data or existing roles
  INSERT INTO public.profiles (
    id, email, full_name, phone, avatar_url, role, age_confirmed, is_verified, is_suspended
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_name,
    v_phone,
    v_avatar,
    v_assigned_role,
    CASE WHEN v_provider = 'google' THEN true ELSE COALESCE((NEW.raw_user_meta_data->>'age_confirmed')::boolean, false) END,
    v_verified,
    false
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email),
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    phone = COALESCE(NULLIF(public.profiles.phone, ''), EXCLUDED.phone),
    avatar_url = COALESCE(NULLIF(public.profiles.avatar_url, ''), EXCLUDED.avatar_url),
    is_verified = (public.profiles.is_verified OR EXCLUDED.is_verified),
    updated_at = NOW();

  -- Assign default role ONLY if the user does not already have a role (prevents overwriting existing roles)
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id) THEN
    INSERT INTO public.user_roles (user_id, role, is_approved)
    VALUES (NEW.id, v_assigned_role, true)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  -- Partner registrations: strictly allowed ONLY via non-Google registration flows and always initialized as 'pending'
  IF v_provider <> 'google' THEN
    v_btype := NEW.raw_user_meta_data->>'business_type';
    v_address := COALESCE(NEW.raw_user_meta_data->>'address', 'Karnataka');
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
        NEW.id,
        v_biz_name,
        v_name,
        COALESCE(v_phone, ''),
        v_licence,
        v_address,
        COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'city'), ''), 'Hubli'),
        '580020',
        'pending'
      )
      ON CONFLICT (user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Replace dual triggers with single deterministic trigger
DROP TRIGGER IF EXISTS trg_handle_new_user_partner ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. Secure RLS on public.profiles
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(role, 'user') IN ('user', 'seller')
    AND COALESCE(is_suspended, false) = false
  );

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(role, 'user') IN ('user', 'seller', 'book_stall', 'scrap_owner', 'raddi_owner', 'admin')
  );

-- Prevent non-admin users from altering their own role or suspension flag on profiles
CREATE OR REPLACE FUNCTION public.protect_profile_security_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT (OLD.role IS NULL AND NEW.role IN ('user', 'seller')) THEN
      NEW.role := OLD.role;
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      NEW.is_suspended := OLD.is_suspended;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_protect_profile_security_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_security_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_security_columns();

-- 5. Secure RLS on public.user_roles (prevent self-escalation to admin/stall/scrap)
ALTER TABLE IF EXISTS public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own roles" ON public.user_roles;
CREATE POLICY "Users can view own roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users can assign safe default role once" ON public.user_roles;
CREATE POLICY "Users can assign safe default role once" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role IN ('user', 'seller')
    AND is_approved = true
  );

DROP POLICY IF EXISTS "Admin can manage user roles" ON public.user_roles;
CREATE POLICY "Admin can manage user roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Strict Partner Approval Workflow Enforcement on book_stalls & scrap_owners
DROP POLICY IF EXISTS "Stall owners can register" ON public.book_stalls;
DROP POLICY IF EXISTS "Anyone can submit pending stall application" ON public.book_stalls;
CREATE POLICY "Stall owners can register pending application" ON public.book_stalls
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND approval_status = 'pending'
  );

DROP POLICY IF EXISTS "Stall owners can update own details" ON public.book_stalls;
DROP POLICY IF EXISTS "Owners can update own approved stall" ON public.book_stalls;
CREATE POLICY "Owners can update own approved stall" ON public.book_stalls
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND approval_status = 'approved')
  WITH CHECK (auth.uid() = user_id AND approval_status = 'approved');

DROP POLICY IF EXISTS "Scrap owners can register" ON public.scrap_owners;
DROP POLICY IF EXISTS "Anyone can submit pending scrap application" ON public.scrap_owners;
CREATE POLICY "Scrap owners can register pending application" ON public.scrap_owners
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND approval_status = 'pending'
  );

DROP POLICY IF EXISTS "Scrap owners can update own details" ON public.scrap_owners;
DROP POLICY IF EXISTS "Owners can update own approved scrap yard" ON public.scrap_owners;
CREATE POLICY "Owners can update own approved scrap yard" ON public.scrap_owners
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND approval_status = 'approved')
  WITH CHECK (auth.uid() = user_id AND approval_status = 'approved');
