-- ============================================================================
-- Migration: Core 4-Digit MPIN Security Hardening
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Description:
--   - Adds `profiles.mpin_peppered` + functional index on `lower(email)` so
--     loginAction can distinguish v1 SHA-256 vs v2 HMAC-SHA256 credentials
--     and auto-migrate legacy users seamlessly upon login.
--   - Prevents non-admin updates to `profiles.mpin_peppered` in
--     `public.protect_profile_privileged_fields()`.
--   - Upgrades `public.login_attempts` to progressive 3-tier lockouts:
--       Tier 1 (5 failures)  -> 15-minute cooldown
--       Tier 2 (10 failures) -> 60-minute cooldown
--       Tier 3 (15 failures) -> requires Forgot MPIN email OTP reset
--   - Adds `public.login_ip_attempts` + `check_ip_login_limit` /
--     `record_ip_login_failure` RPCs (service_role only, RLS deny clients)
--     to stop multi-account MPIN spraying (20 failed logins per 15m per IP hash).
-- ============================================================================

-- 1. Track HMAC-peppered MPIN credential version on profiles
alter table public.profiles
  add column if not exists mpin_peppered boolean not null default false;

create index if not exists profiles_lower_email_idx
  on public.profiles (lower(email));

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
    if new.mpin_peppered is distinct from old.mpin_peppered then
      raise exception 'Credential migration state cannot be modified directly.';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_profile_privileged_fields() from public, anon, authenticated;

-- 2. Upgrade login_attempts to progressive 3-tier lockout
alter table public.login_attempts
  add column if not exists lockout_tier integer not null default 0 check (lockout_tier >= 0),
  add column if not exists requires_otp_reset boolean not null default false;

create or replace function public.check_login_lockout(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_rec public.login_attempts%rowtype;
  v_remaining_mins integer := 0;
  v_is_locked boolean := false;
begin
  select * into v_rec
    from public.login_attempts
   where email = v_email;

  if not found then
    return jsonb_build_object(
      'locked', false,
      'requires_otp_reset', false,
      'lockout_tier', 0,
      'remaining_minutes', 0,
      'failed_count', 0,
      'attempts_left', 5
    );
  end if;

  if v_rec.requires_otp_reset then
    return jsonb_build_object(
      'locked', true,
      'requires_otp_reset', true,
      'lockout_tier', greatest(3, v_rec.lockout_tier),
      'remaining_minutes', 0,
      'failed_count', v_rec.failed_count,
      'attempts_left', 0
    );
  end if;

  if v_rec.locked_until is not null and v_rec.locked_until > now() then
    v_is_locked := true;
    v_remaining_mins := greatest(
      1,
      ceil(extract(epoch from (v_rec.locked_until - now())) / 60.0)::integer
    );
  end if;

  return jsonb_build_object(
    'locked', v_is_locked,
    'requires_otp_reset', false,
    'lockout_tier', v_rec.lockout_tier,
    'remaining_minutes', v_remaining_mins,
    'failed_count', v_rec.failed_count,
    'attempts_left', case
      when v_is_locked then 0
      else greatest(0, 5 - (v_rec.failed_count % 5))
    end
  );
end;
$$;

create or replace function public.record_login_attempt(p_email text, p_success boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_existing public.login_attempts%rowtype;
  v_new_count integer;
  v_new_tier integer := 0;
  v_requires_otp boolean := false;
  v_locked_until timestamptz := null;
  v_remaining_mins integer := 0;
  v_just_locked boolean := false;
begin
  if p_success then
    insert into public.login_attempts (
      email, failed_count, lockout_tier, locked_until, requires_otp_reset, updated_at
    )
    values (v_email, 0, 0, null, false, now())
    on conflict (email) do update
      set failed_count = 0,
          lockout_tier = 0,
          locked_until = null,
          requires_otp_reset = false,
          updated_at = now();

    return jsonb_build_object(
      'locked', false,
      'just_locked', false,
      'requires_otp_reset', false,
      'lockout_tier', 0,
      'remaining_minutes', 0,
      'failed_count', 0,
      'attempts_left', 5
    );
  end if;

  select * into v_existing
    from public.login_attempts
   where email = v_email
   for update;

  if not found then
    v_new_count := 1;
    insert into public.login_attempts (
      email, failed_count, lockout_tier, locked_until, requires_otp_reset, updated_at
    )
    values (v_email, 1, 0, null, false, now());
  else
    if v_existing.requires_otp_reset then
      v_new_count := v_existing.failed_count + 1;
      v_new_tier := 3;
      v_requires_otp := true;
    elsif v_existing.updated_at < now() - interval '24 hours'
      and (v_existing.locked_until is null or v_existing.locked_until <= now()) then
      v_new_count := 1;
      v_new_tier := 0;
    else
      v_new_count := v_existing.failed_count + 1;
      v_new_tier := v_existing.lockout_tier;
    end if;

    if v_new_count >= 15 then
      v_requires_otp := true;
      v_new_tier := 3;
      v_locked_until := null;
      v_just_locked := not v_existing.requires_otp_reset;
    elsif v_new_count >= 10 and (v_new_count % 5 = 0) then
      v_new_tier := 2;
      v_locked_until := now() + interval '60 minutes';
      v_remaining_mins := 60;
      v_just_locked := true;
    elsif v_new_count >= 5 and (v_new_count % 5 = 0) then
      v_new_tier := 1;
      v_locked_until := now() + interval '15 minutes';
      v_remaining_mins := 15;
      v_just_locked := true;
    else
      v_locked_until := v_existing.locked_until;
      if v_locked_until is not null and v_locked_until > now() then
        v_remaining_mins := greatest(
          1,
          ceil(extract(epoch from (v_locked_until - now())) / 60.0)::integer
        );
      end if;
    end if;

    update public.login_attempts
       set failed_count = v_new_count,
           lockout_tier = v_new_tier,
           locked_until = v_locked_until,
           requires_otp_reset = v_requires_otp,
           updated_at = now()
     where email = v_email;
  end if;

  return jsonb_build_object(
    'locked', (v_requires_otp or (v_locked_until is not null and v_locked_until > now())),
    'just_locked', v_just_locked,
    'requires_otp_reset', v_requires_otp,
    'lockout_tier', v_new_tier,
    'remaining_minutes', v_remaining_mins,
    'failed_count', v_new_count,
    'attempts_left', case
      when v_requires_otp or (v_locked_until is not null and v_locked_until > now()) then 0
      else greatest(0, 5 - (v_new_count % 5))
    end
  );
end;
$$;

revoke all on function public.check_login_lockout(text) from public, anon, authenticated;
revoke all on function public.record_login_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.check_login_lockout(text) to service_role;
grant execute on function public.record_login_attempt(text, boolean) to service_role;

-- 3. Per-IP-hash login failure rate limit table (blocks MPIN spraying across accounts)
create table if not exists public.login_ip_attempts (
  ip_hash text primary key,
  failed_count integer not null default 0 check (failed_count >= 0),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.login_ip_attempts enable row level security;

drop policy if exists "login_ip_attempts_deny_clients" on public.login_ip_attempts;
create policy "login_ip_attempts_deny_clients"
  on public.login_ip_attempts
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.check_ip_login_limit(p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rec public.login_ip_attempts%rowtype;
  v_remaining_mins integer := 0;
begin
  if p_ip_hash is null or char_length(trim(p_ip_hash)) = 0 then
    return jsonb_build_object('limited', false, 'remaining_minutes', 0, 'failed_count', 0);
  end if;

  select * into v_rec
    from public.login_ip_attempts
   where ip_hash = p_ip_hash;

  if not found then
    return jsonb_build_object('limited', false, 'remaining_minutes', 0, 'failed_count', 0);
  end if;

  if v_rec.locked_until is not null and v_rec.locked_until > now() then
    v_remaining_mins := greatest(
      1,
      ceil(extract(epoch from (v_rec.locked_until - now())) / 60.0)::integer
    );
    return jsonb_build_object(
      'limited', true,
      'remaining_minutes', v_remaining_mins,
      'failed_count', v_rec.failed_count
    );
  end if;

  return jsonb_build_object(
    'limited', false,
    'remaining_minutes', 0,
    'failed_count', v_rec.failed_count
  );
end;
$$;

create or replace function public.record_ip_login_failure(p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.login_ip_attempts%rowtype;
  v_new_count integer;
  v_window_start timestamptz;
  v_locked_until timestamptz := null;
  v_remaining_mins integer := 0;
begin
  if p_ip_hash is null or char_length(trim(p_ip_hash)) = 0 then
    return jsonb_build_object('limited', false, 'remaining_minutes', 0, 'failed_count', 0);
  end if;

  select * into v_existing
    from public.login_ip_attempts
   where ip_hash = p_ip_hash
   for update;

  if not found then
    insert into public.login_ip_attempts (
      ip_hash, failed_count, window_started_at, locked_until, updated_at
    )
    values (p_ip_hash, 1, now(), null, now());

    return jsonb_build_object('limited', false, 'remaining_minutes', 0, 'failed_count', 1);
  end if;

  if (v_existing.locked_until is not null and v_existing.locked_until <= now())
     or v_existing.window_started_at < now() - interval '15 minutes' then
    v_new_count := 1;
    v_window_start := now();
    v_locked_until := null;
  else
    v_new_count := v_existing.failed_count + 1;
    v_window_start := v_existing.window_started_at;
    v_locked_until := v_existing.locked_until;
  end if;

  if v_new_count >= 20 then
    v_locked_until := now() + interval '15 minutes';
    v_remaining_mins := 15;
  elsif v_locked_until is not null and v_locked_until > now() then
    v_remaining_mins := greatest(
      1,
      ceil(extract(epoch from (v_locked_until - now())) / 60.0)::integer
    );
  end if;

  update public.login_ip_attempts
     set failed_count = v_new_count,
         window_started_at = v_window_start,
         locked_until = v_locked_until,
         updated_at = now()
   where ip_hash = p_ip_hash;

  return jsonb_build_object(
    'limited', (v_locked_until is not null and v_locked_until > now()),
    'remaining_minutes', v_remaining_mins,
    'failed_count', v_new_count
  );
end;
$$;

revoke all on function public.check_ip_login_limit(text) from public, anon, authenticated;
revoke all on function public.record_ip_login_failure(text) from public, anon, authenticated;
grant execute on function public.check_ip_login_limit(text) to service_role;
grant execute on function public.record_ip_login_failure(text) to service_role;
