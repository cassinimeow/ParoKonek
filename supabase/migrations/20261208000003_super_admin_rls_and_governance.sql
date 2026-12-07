-- ============================================================================
-- Migration: Super Admin Governance, Private Helpers & Trigger Guard
-- Rules:
--   - `super_admin` inherits all `admin` and `staff` operational RLS access.
--   - Only `super_admin` may assign or modify `admin` or `super_admin` roles
--     on `public.profiles` (regular `admin` manages `parishioner` & `staff`).
--   - Immutable `search_path = ''` preserved on all SECURITY DEFINER helpers.
-- ============================================================================

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.current_user_role() = 'super_admin'::public.user_role,
    false
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.current_user_role() in (
      'admin'::public.user_role,
      'super_admin'::public.user_role
    ),
    false
  );
$$;

create or replace function private.is_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.current_user_role() in (
      'staff'::public.user_role,
      'admin'::public.user_role,
      'super_admin'::public.user_role
    ),
    false
  );
$$;

revoke all on function private.is_super_admin() from public, anon;
grant execute on function private.is_super_admin() to authenticated, service_role;

create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only administrators can change user roles.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Email cannot be modified directly on profiles.';
    end if;
  end if;

  if (select auth.uid()) is not null
     and private.is_admin()
     and not private.is_super_admin()
     and new.role is distinct from old.role
     and (
       old.role in ('admin'::public.user_role, 'super_admin'::public.user_role)
       or new.role in ('admin'::public.user_role, 'super_admin'::public.user_role)
     ) then
    raise exception 'Only Super Administrators can assign or modify Administrator and Super Administrator roles.';
  end if;

  return new;
end;
$$;

revoke execute on function public.protect_profile_privileged_fields() from public, anon, authenticated;
