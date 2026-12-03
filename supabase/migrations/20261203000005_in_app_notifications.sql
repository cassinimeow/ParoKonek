-- ============================================================================
-- Migration: Phase 14 Addendum — Role-Aware Real-Time In-App Notifications
-- Project: ParoKonek (Nuestra Señora de Salvacion Parish)
-- Description:
--   - Adds `public.notifications` with strict RLS (`(select auth.uid()) = user_id`
--     for SELECT and read-only UPDATE; no client INSERT or DELETE policy).
--   - Enforces field immutability on client UPDATE via `guard_notification_read_update()`.
--   - Automatically emits role-aware notifications via Postgres trigger on
--     `public.service_requests` INSERT / status UPDATE:
--       * Parishioner: request_submitted, request_returned, request_approved,
--                      request_completed, request_declined
--       * Staff/Admin: staff_new_request (online + walk-in), staff_request_resubmitted
--   - Enables Supabase Realtime replication on `public.notifications`.
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (
    type in (
      'request_submitted',
      'request_returned',
      'request_approved',
      'request_completed',
      'request_declined',
      'staff_new_request',
      'staff_request_resubmitted'
    )
  ),
  title text not null check (char_length(title) between 1 and 140),
  message text not null check (char_length(message) between 1 and 400),
  href text not null check (
    href like '/%'
    and href not like '//%'
    and char_length(href) <= 200
  ),
  request_id uuid references public.service_requests (id) on delete set null,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where is_read = false;

create index if not exists notifications_request_id_idx
  on public.notifications (request_id)
  where request_id is not null;

alter table public.notifications enable row level security;

create policy "notifications_select_own"
  on public.notifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "notifications_update_own"
  on public.notifications
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Ensure client updates can ONLY toggle `is_read` and `read_at`
create or replace function public.guard_notification_read_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.type is distinct from old.type
    or new.title is distinct from old.title
    or new.message is distinct from old.message
    or new.href is distinct from old.href
    or new.request_id is distinct from old.request_id
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Only read status fields may be updated on notifications.';
  end if;

  if new.is_read = true and old.is_read = false and new.read_at is null then
    new.read_at := now();
  elsif new.is_read = false then
    new.read_at := null;
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_notification_read_update() from public, anon, authenticated;

drop trigger if exists tr_guard_notification_read_update on public.notifications;
create trigger tr_guard_notification_read_update
  before update on public.notifications
  for each row
  execute function public.guard_notification_read_update();

-- Helper formatting human-readable service labels in SQL notifications
create or replace function public.emit_service_request_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service_label text;
  v_requester_name text;
  v_staff_href text;
  v_remark text;
  v_claim_label text;
  v_staff_title text;
  v_staff_msg text;
begin
  v_service_label := case new.service_type
    when 'baptismal_cert' then 'Baptismal Certificate'
    when 'mass_intention' then 'Mass Intention'
    when 'first_communion_cert' then '1st Communion Certificate'
    when 'confirmation_cert' then 'Confirmation (Kumpil) Certificate'
    when 'good_moral_cert' then 'Good Moral Certificate'
    when 'permission_cert' then 'Parish Permission Letter'
    when 'no_record_cert' then 'Certificate of No Record'
    else 'Parish Service'
  end;

  if coalesce(nullif(btrim(new.walk_in_full_name), ''), '') <> '' then
    v_requester_name := btrim(new.walk_in_full_name);
  elsif new.user_id is not null then
    select coalesce(nullif(btrim(p.full_name), ''), 'A parishioner')
      into v_requester_name
      from public.profiles p
     where p.id = new.user_id;
    v_requester_name := coalesce(v_requester_name, 'A parishioner');
  else
    v_requester_name := 'Walk-in visitor';
  end if;

  v_staff_href := '/staff/requests/' || new.id::text;
  v_remark := left(coalesce(nullif(btrim(new.staff_remarks), ''), ''), 140);

  if tg_op = 'INSERT' then
    -- Notify parishioner on online request submission
    if new.submission_channel = 'online' and new.user_id is not null then
      insert into public.notifications (user_id, type, title, message, href, request_id)
      values (
        new.user_id,
        'request_submitted',
        'Request Submitted',
        left(
          format(
            'Your %s request (%s) has been received and queued for parish staff review.',
            v_service_label,
            new.reference_no
          ),
          400
        ),
        '/ticket',
        new.id
      );
    end if;

    -- Notify all active staff/admin users about the newly arrived request
    if new.submission_channel = 'walk_in' then
      v_staff_title := left(
        format('New Walk-In Request (%s)', coalesce(new.queue_number, new.reference_no)),
        140
      );
      v_staff_msg := left(
        format(
          '%s submitted a walk-in %s request (%s).',
          v_requester_name,
          v_service_label,
          coalesce(new.queue_number || ' · ', '') || new.reference_no
        ),
        400
      );
    else
      v_staff_title := 'New Service Request';
      v_staff_msg := left(
        format(
          '%s submitted a %s request (%s).',
          v_requester_name,
          v_service_label,
          new.reference_no
        ),
        400
      );
    end if;

    insert into public.notifications (user_id, type, title, message, href, request_id)
    select p.id, 'staff_new_request', v_staff_title, v_staff_msg, v_staff_href, new.id
      from public.profiles p
     where p.role in ('staff'::public.user_role, 'admin'::public.user_role);

    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    -- Notify staff/admin when a returned request is resubmitted by the parishioner
    if old.status = 'returned' and new.status in ('under_review', 'pending') then
      insert into public.notifications (user_id, type, title, message, href, request_id)
      select
        p.id,
        'staff_request_resubmitted',
        'Returned Request Resubmitted',
        left(
          format(
            '%s resubmitted %s (%s) and it is ready for review again.',
            v_requester_name,
            v_service_label,
            new.reference_no
          ),
          400
        ),
        v_staff_href,
        new.id
      from public.profiles p
      where p.role in ('staff'::public.user_role, 'admin'::public.user_role);
    end if;

    -- Notify the owning parishioner on Returned / Approved / Completed / Declined
    if new.user_id is not null then
      if new.status = 'returned' then
        insert into public.notifications (user_id, type, title, message, href, request_id)
        values (
          new.user_id,
          'request_returned',
          'Action Needed: Request Returned',
          left(
            format(
              'Your %s request (%s) needs updates.%s',
              v_service_label,
              new.reference_no,
              case when v_remark <> '' then ' Remarks: ' || v_remark else ' Open My Ticket to view remarks and resubmit.' end
            ),
            400
          ),
          '/ticket',
          new.id
        );
      elsif new.status = 'approved' then
        v_claim_label := case
          when new.claim_date is not null then to_char(new.claim_date, 'Mon DD, YYYY')
          else null
        end;
        insert into public.notifications (user_id, type, title, message, href, request_id)
        values (
          new.user_id,
          'request_approved',
          'Request Approved — QR Ticket Ready',
          left(
            format(
              'Your %s request (%s) is approved!%s Open My Ticket for your QR claim pass.',
              v_service_label,
              new.reference_no,
              case when v_claim_label is not null then ' Scheduled claim date: ' || v_claim_label || '.' else '' end
            ),
            400
          ),
          '/ticket',
          new.id
        );
      elsif new.status = 'completed' then
        insert into public.notifications (user_id, type, title, message, href, request_id)
        values (
          new.user_id,
          'request_completed',
          'Request Completed',
          left(
            format(
              'Your %s request (%s) has been released and marked completed. Salamat!',
              v_service_label,
              new.reference_no
            ),
            400
          ),
          '/ticket',
          new.id
        );
      elsif new.status = 'declined' then
        insert into public.notifications (user_id, type, title, message, href, request_id)
        values (
          new.user_id,
          'request_declined',
          'Request Declined',
          left(
            format(
              'Your %s request (%s) was declined.%s',
              v_service_label,
              new.reference_no,
              case when v_remark <> '' then ' Remarks: ' || v_remark else ' Open My Ticket to review parish staff remarks.' end
            ),
            400
          ),
          '/ticket',
          new.id
        );
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.emit_service_request_notifications() from public, anon, authenticated;

drop trigger if exists tr_emit_service_request_notifications on public.service_requests;
create trigger tr_emit_service_request_notifications
  after insert or update on public.service_requests
  for each row
  execute function public.emit_service_request_notifications();

-- Publish `public.notifications` to Supabase Realtime
do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
