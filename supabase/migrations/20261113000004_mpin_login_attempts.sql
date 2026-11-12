-- ============================================================================
-- Migration 04: 4-Digit MPIN Brute-Force Protection (5 attempts / 15-min lock)
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- ============================================================================

create table public.login_attempts (
  email text primary key,
  failed_count integer not null default 0 check (failed_count >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Enable RLS (no direct client access; managed strictly via SECURITY DEFINER RPCs)
alter table public.login_attempts enable row level security;

-- Check whether an email is currently locked out before attempting MPIN login
create or replace function public.check_login_lockout(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_rec public.login_attempts%rowtype;
  v_remaining_mins integer;
begin
  select * into v_rec
    from public.login_attempts
   where email = v_email;

  if v_rec.locked_until is not null and v_rec.locked_until > now() then
    v_remaining_mins := greatest(1, ceil(extract(epoch from (v_rec.locked_until - now())) / 60.0)::integer);
    return jsonb_build_object(
      'locked', true,
      'remaining_minutes', v_remaining_mins,
      'failed_count', v_rec.failed_count
    );
  end if;

  return jsonb_build_object(
    'locked', false,
    'remaining_minutes', 0,
    'failed_count', coalesce(v_rec.failed_count, 0)
  );
end;
$$;

-- Record the result of an MPIN login attempt (resets on success; locks for 15 mins on 5th failure)
create or replace function public.record_login_attempt(p_email text, p_success boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_new_count integer;
  v_locked_until timestamptz := null;
begin
  if p_success then
    insert into public.login_attempts (email, failed_count, locked_until, updated_at)
    values (v_email, 0, null, now())
    on conflict (email) do update
      set failed_count = 0,
          locked_until = null,
          updated_at = now();

    return jsonb_build_object('locked', false, 'failed_count', 0, 'attempts_left', 5);
  end if;

  insert into public.login_attempts (email, failed_count, locked_until, updated_at)
  values (v_email, 1, null, now())
  on conflict (email) do update
    set failed_count = case
          when public.login_attempts.locked_until is not null and public.login_attempts.locked_until <= now()
          then 1
          else public.login_attempts.failed_count + 1
        end,
        updated_at = now()
  returning failed_count into v_new_count;

  if v_new_count >= 5 then
    v_locked_until := now() + interval '15 minutes';
    update public.login_attempts
       set locked_until = v_locked_until,
           updated_at = now()
     where email = v_email;

    return jsonb_build_object(
      'locked', true,
      'failed_count', v_new_count,
      'attempts_left', 0,
      'remaining_minutes', 15
    );
  end if;

  return jsonb_build_object(
    'locked', false,
    'failed_count', v_new_count,
    'attempts_left', greatest(0, 5 - v_new_count),
    'remaining_minutes', 0
  );
end;
$$;
