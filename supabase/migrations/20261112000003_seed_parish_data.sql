-- ============================================================================
-- Migration 03: Seed Official Parish Schedules, Office Hours, & Settings
-- Parish: Nuestra Señora de Salvacion Parish
--   Office Hours : Monday - Sunday, 9:00 AM - 6:00 PM (Lunch: 12:00 PM - 2:00 PM)
--   Masses       : Mon-Sat 6:30 AM (Tagalog), 6:30 PM (English)
--                  Saturday 12:00 PM (Devotional Mass)
--                  Sunday 6:30 AM (Tagalog), 9:00 AM (English),
--                         5:00 PM (Tagalog), 6:30 PM (English)
--   Contact      : (02) 8777-9425 | 0951-974-7578 | nsdsalvacion@gmail.com
-- ============================================================================

-- 1. OFFICE HOURS (Monday - Sunday: 9:00 AM - 6:00 PM, Lunch 12:00 PM - 2:00 PM)
insert into public.office_hours (day_of_week, day_name, is_open, open_time, close_time, break_start, break_end)
values
  (0, 'Sunday',    true, '09:00:00', '18:00:00', '12:00:00', '14:00:00'),
  (1, 'Monday',    true, '09:00:00', '18:00:00', '12:00:00', '14:00:00'),
  (2, 'Tuesday',   true, '09:00:00', '18:00:00', '12:00:00', '14:00:00'),
  (3, 'Wednesday', true, '09:00:00', '18:00:00', '12:00:00', '14:00:00'),
  (4, 'Thursday',  true, '09:00:00', '18:00:00', '12:00:00', '14:00:00'),
  (5, 'Friday',    true, '09:00:00', '18:00:00', '12:00:00', '14:00:00'),
  (6, 'Saturday',  true, '09:00:00', '18:00:00', '12:00:00', '14:00:00')
on conflict (day_of_week) do update
  set day_name    = excluded.day_name,
      is_open     = excluded.is_open,
      open_time   = excluded.open_time,
      close_time  = excluded.close_time,
      break_start = excluded.break_start,
      break_end   = excluded.break_end;

-- 2. MASS SCHEDULES
-- Sunday (day_of_week = 0)
insert into public.mass_schedules (day_of_week, mass_time, label, language, intention_capacity, is_active)
values
  (0, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (0, '09:00:00', 'English Mass', 'English', 15, true),
  (0, '17:00:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (0, '18:30:00', 'English Mass', 'English', 15, true),
  -- Monday (day_of_week = 1)
  (1, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (1, '18:30:00', 'English Mass', 'English', 15, true),
  -- Tuesday (day_of_week = 2)
  (2, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (2, '18:30:00', 'English Mass', 'English', 15, true),
  -- Wednesday (day_of_week = 3)
  (3, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (3, '18:30:00', 'English Mass', 'English', 15, true),
  -- Thursday (day_of_week = 4)
  (4, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (4, '18:30:00', 'English Mass', 'English', 15, true),
  -- Friday (day_of_week = 5)
  (5, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (5, '18:30:00', 'English Mass', 'English', 15, true),
  -- Saturday (day_of_week = 6)
  (6, '06:30:00', 'Tagalog Mass', 'Tagalog', 15, true),
  (6, '12:00:00', 'Devotional Mass', 'Tagalog', 15, true),
  (6, '18:30:00', 'English Mass', 'English', 15, true)
on conflict (day_of_week, mass_time, label) do update
  set language           = excluded.language,
      intention_capacity = excluded.intention_capacity,
      is_active          = excluded.is_active;

-- 3. SERVICE SETTINGS
insert into public.service_settings (
  service_type,
  display_name,
  min_lead_days,
  processing_working_days,
  ticket_validity_working_days,
  default_capacity,
  is_accepting_requests
)
values
  ('baptismal_cert', 'Baptismal Certificate Request', 0, 3, 7, 1, true),
  ('mass_intention', 'Mass Intention',                2, 0, 7, 15, true)
on conflict (service_type) do update
  set display_name                 = excluded.display_name,
      min_lead_days                = excluded.min_lead_days,
      processing_working_days      = excluded.processing_working_days,
      ticket_validity_working_days = excluded.ticket_validity_working_days,
      default_capacity             = excluded.default_capacity,
      is_accepting_requests        = excluded.is_accepting_requests;

-- 4. INITIAL PUBLIC ANNOUNCEMENTS
insert into public.announcements (title, body, is_published, published_at)
values
  (
    'Maligayang Pagdating sa ParoKonek!',
    'Parishioners of Nuestra Señora de Salvacion Parish can now submit Baptismal Certificate requests and Mass Intentions online. Upload your requirements ahead of time and claim your certificate at the parish office using your single-use QR ticket.',
    true,
    now()
  ),
  (
    'Parish Office Hours & Mass Intention Reminders',
    'Our Parish Office is open daily (Monday to Sunday) from 9:00 AM to 6:00 PM, with a lunch break from 12:00 PM to 2:00 PM. Please submit Mass Intentions at least 2 days before your preferred mass schedule.',
    true,
    now() - interval '1 hour'
  );

