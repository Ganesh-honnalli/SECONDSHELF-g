-- ====================================================================
-- SECOND SHELF - Admin Owner Management & Access Revocation Security Fix
-- Migration: 20261129_admin_owner_management.sql
-- ====================================================================

-- 1. Ensure suspension and removal audit columns exist on public.book_stalls
ALTER TABLE IF EXISTS public.book_stalls
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS removal_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

-- Ensure suspension and removal audit columns exist on public.scrap_owners
ALTER TABLE IF EXISTS public.scrap_owners
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS removal_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

-- 2. Ensure Row Level Security is enabled
ALTER TABLE IF EXISTS public.book_stalls ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.scrap_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. Update RLS on public.book_stalls
DROP POLICY IF EXISTS "Admin can view all stalls" ON public.book_stalls;
CREATE POLICY "Admin can view all stalls" ON public.book_stalls
  FOR SELECT TO authenticated
  USING (
    public.is_admin() OR approval_status = 'approved' OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Admin can update book stall approvals" ON public.book_stalls;
CREATE POLICY "Admin can update book stall approvals" ON public.book_stalls
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. Update RLS on public.scrap_owners
DROP POLICY IF EXISTS "Admin can view all scrap yards" ON public.scrap_owners;
CREATE POLICY "Admin can view all scrap yards" ON public.scrap_owners
  FOR SELECT TO authenticated
  USING (
    public.is_admin() OR approval_status = 'approved' OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Admin can update scrap owner approvals" ON public.scrap_owners;
CREATE POLICY "Admin can update scrap owner approvals" ON public.scrap_owners
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5. Update RLS on public.user_roles for Admin
DROP POLICY IF EXISTS "Admin can view all user roles" ON public.user_roles;
CREATE POLICY "Admin can view all user roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admin can update user roles" ON public.user_roles;
CREATE POLICY "Admin can update user roles" ON public.user_roles
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Update RLS on public.admin_audit_logs
DROP POLICY IF EXISTS "Audit logs admin only" ON public.admin_audit_logs;
CREATE POLICY "Audit logs admin only" ON public.admin_audit_logs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Also allow service role full unrestricted access
CREATE POLICY "Service role full access on audit logs" ON public.admin_audit_logs
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- 8. Update check constraints on approval_status to support 'removed'
DO $$
BEGIN
  -- Update check constraint on book_stalls
  ALTER TABLE IF EXISTS public.book_stalls DROP CONSTRAINT IF EXISTS book_stalls_approval_status_check;
  ALTER TABLE IF EXISTS public.book_stalls ADD CONSTRAINT book_stalls_approval_status_check 
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended', 'removed'));

  -- Update check constraint on scrap_owners
  ALTER TABLE IF EXISTS public.scrap_owners DROP CONSTRAINT IF EXISTS scrap_owners_approval_status_check;
  ALTER TABLE IF EXISTS public.scrap_owners ADD CONSTRAINT scrap_owners_approval_status_check 
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended', 'removed'));
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Constraint update notice: %', SQLERRM;
END $$;

-- 9. Allow authenticated users / admins to insert notifications
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
CREATE POLICY "Authenticated users can insert notifications" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (true);
