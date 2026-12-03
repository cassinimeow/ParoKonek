-- ============================================================================
-- Migration: Shared First-Come, First-Served Office Queue (Walk-In & Online Claims)
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Description:
--   - Broadens `service_requests` queue indexes and `sync_queue_display_entry()`
--     so approved `online` requests checked in at the Parish Office Kiosk
--     share the daily `walk_in_queue_counters` sequence alongside `walk_in`
--     requests (`W-001`, `C-002`, ... in exact arrival order).
--   - Adds service-role-only `public.enqueue_online_claim_request(uuid)` RPC
--     using row-level locking (`FOR UPDATE`) and atomic sequence numbering.
-- ============================================================================

drop index if exists public.service_requests_walkin_queue_date_seq_idx;
drop index if exists public.service_requests_walkin_active_queue_idx;

create unique index if not exists service_requests_queue_date_seq_idx
  on public.service_requests (queue_date, queue_seq)
  where queue_date is not null and queue_seq is not null;

create index if not exists service_requests_active_queue_idx
  on public.service_requests (queue_date, queue_status, queue_seq)
  where queue_date is not null
    and queue_status is not null
    and archived_at is null;

create or replace function public.sync_queue_display_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.queue_date is null
     or new.queue_seq is null
     or new.queue_number is null then
    return new;
  end if;

  if new.archived_at is not null
     or new.status in (
       'cancelled'::public.request_status,
       'declined'::public.request_status,
       'expired'::public.request_status
     ) then
    delete from public.queue_display_entries where request_id = new.id;
    return new;
  end if;

  insert into public.queue_display_entries (
    request_id,
    queue_date,
    queue_seq,
    queue_number,
    service_type,
    request_status,
    queue_status,
    called_at,
    updated_at
  )
  values (
    new.id,
    new.queue_date,
    new.queue_seq,
    new.queue_number,
    new.service_type,
    new.status,
    coalesce(new.queue_status, 'waiting'),
    new.called_at,
    now()
  )
  on conflict (request_id) do update
    set queue_date = excluded.queue_date,
        queue_seq = excluded.queue_seq,
        queue_number = excluded.queue_number,
        service_type = excluded.service_type,
        request_status = excluded.request_status,
        queue_status = excluded.queue_status,
        called_at = excluded.called_at,
        updated_at = excluded.updated_at;

  return new;
end;
$$;

revoke execute on function public.sync_queue_display_entry() from public, anon, authenticated;

create or replace function public.enqueue_online_claim_request(
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_row public.service_requests%rowtype;
  v_next_seq integer;
  v_queue_number text;
begin
  select *
    into v_row
    from public.service_requests
   where id = p_request_id
   for update;

  if not found or v_row.archived_at is not null then
    raise exception 'Approved online request not found.';
  end if;

  if v_row.submission_channel <> 'online' then
    raise exception 'Walk-in requests already receive a counter queue number upon submission.';
  end if;

  if v_row.status <> 'approved'::public.request_status then
    raise exception 'Only approved online requests with an active QR pass can check in to the claim queue.';
  end if;

  if v_row.queue_date = v_today_manila
     and v_row.queue_status in ('waiting', 'now_serving')
     and v_row.queue_number is not null then
    return jsonb_build_object(
      'queue_number', v_row.queue_number,
      'queue_date', v_row.queue_date,
      'queue_seq', v_row.queue_seq,
      'already_queued', true
    );
  end if;

  insert into public.walk_in_queue_counters (queue_date, last_seq)
  values (v_today_manila, 1)
  on conflict (queue_date) do update
    set last_seq = public.walk_in_queue_counters.last_seq + 1
  returning last_seq into v_next_seq;

  v_queue_number := 'C-' ||
    case
      when v_next_seq < 1000 then lpad(v_next_seq::text, 3, '0')
      else v_next_seq::text
    end;

  update public.service_requests
     set queue_date = v_today_manila,
         queue_seq = v_next_seq,
         queue_number = v_queue_number,
         queue_status = 'waiting',
         called_at = null
   where id = p_request_id;

  return jsonb_build_object(
    'queue_number', v_queue_number,
    'queue_date', v_today_manila,
    'queue_seq', v_next_seq,
    'already_queued', false
  );
end;
$$;

revoke execute on function public.enqueue_online_claim_request(uuid) from public, anon, authenticated;
grant execute on function public.enqueue_online_claim_request(uuid) to service_role;
