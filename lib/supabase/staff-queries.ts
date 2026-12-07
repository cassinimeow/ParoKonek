import { redirect } from "next/navigation";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import { chunkArray } from "@/lib/utils/pagination";
import { isStaffOrAdminRole } from "@/lib/utils/roles";
import type { PublicHeaderUser } from "@/components/public-header";
import type { ClosedDateRule, OfficeHourRule } from "@/lib/utils/scheduling";
import type { ServiceType, UserRole } from "@/types/database";

type ServerSupabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export interface ProfileSummary {
  id: string;
  full_name: string;
  email: string;
  contact_number: string | null;
  role: UserRole;
}

export interface MassScheduleSummary {
  id: string;
  day_of_week: number;
  mass_time: string;
  label: string;
  language: string;
}

export interface ServiceSettingSummary {
  service_type: ServiceType;
  display_name: string;
  min_lead_days: number;
  processing_working_days: number;
  ticket_validity_working_days: number;
}

export async function requireStaffPageUser(
  nextPath: string
): Promise<PublicHeaderUser> {
  const user = await getCurrentHeaderUser();

  if (!user) {
    redirect(`/?auth=login&next=${encodeURIComponent(nextPath)}`);
  }

  if (!isStaffOrAdminRole(user.role)) {
    redirect("/home");
  }

  return user;
}

export async function fetchProfileMap(
  supabase: ServerSupabase,
  userIds: Array<string | null | undefined>
): Promise<Map<string, ProfileSummary>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id)))
  );
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const chunks = chunkArray(uniqueIds, 80);
  const responses = await Promise.all(
    chunks.map((chunk) =>
      supabase
        .from("profiles")
        .select("id, full_name, email, contact_number, role")
        .in("id", chunk)
    )
  );

  const map = new Map<string, ProfileSummary>();
  for (const res of responses) {
    for (const profile of res.data ?? []) {
      map.set(profile.id, profile);
    }
  }
  return map;
}

export async function fetchMassScheduleMap(
  supabase: ServerSupabase,
  scheduleIds: string[]
): Promise<Map<string, MassScheduleSummary>> {
  const uniqueIds = Array.from(new Set(scheduleIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data } = await supabase
    .from("mass_schedules")
    .select("id, day_of_week, mass_time, label, language")
    .in("id", uniqueIds);

  return new Map((data ?? []).map((s) => [s.id, s]));
}

export async function fetchSchedulingContext(
  supabase: ServerSupabase,
  todayIso: string
): Promise<{
  officeHours: OfficeHourRule[];
  closedDates: ClosedDateRule[];
  settingsByType: Map<ServiceType, ServiceSettingSummary>;
}> {
  const [hoursRes, closedRes, settingsRes] = await Promise.all([
    supabase
      .from("office_hours")
      .select(
        "day_of_week, day_name, is_open, open_time, close_time, break_start, break_end"
      )
      .order("day_of_week"),
    supabase
      .from("closed_dates")
      .select("closed_date, reason")
      .gte("closed_date", todayIso)
      .order("closed_date"),
    supabase
      .from("service_settings")
      .select(
        "service_type, display_name, min_lead_days, processing_working_days, ticket_validity_working_days"
      ),
  ]);

  return {
    officeHours: hoursRes.data ?? [],
    closedDates: closedRes.data ?? [],
    settingsByType: new Map(
      (settingsRes.data ?? []).map((item) => [item.service_type, item])
    ),
  };
}
