import { createClient } from "@/lib/supabase/server";
import { getManilaTodayIso } from "@/lib/utils/scheduling";
import type { Database, ServiceType } from "@/types/database";

type MassScheduleRow = Database["public"]["Tables"]["mass_schedules"]["Row"];
type OfficeHourRow = Database["public"]["Tables"]["office_hours"]["Row"];
type ClosedDateRow = Database["public"]["Tables"]["closed_dates"]["Row"];
type ServiceSettingRow = Database["public"]["Tables"]["service_settings"]["Row"];

export interface PublicParishScheduleData {
  massSchedules: MassScheduleRow[];
  officeHours: OfficeHourRow[];
  upcomingClosedDates: ClosedDateRow[];
}

export async function fetchPublicParishScheduleData(): Promise<PublicParishScheduleData> {
  const supabase = await createClient();
  if (!supabase) {
    return { massSchedules: [], officeHours: [], upcomingClosedDates: [] };
  }

  const todayIso = getManilaTodayIso();
  const [massRes, hoursRes, closedRes] = await Promise.all([
    supabase
      .from("mass_schedules")
      .select("*")
      .eq("is_active", true)
      .order("day_of_week")
      .order("mass_time"),
    supabase.from("office_hours").select("*").order("day_of_week"),
    supabase
      .from("closed_dates")
      .select("*")
      .gte("closed_date", todayIso)
      .order("closed_date")
      .limit(10),
  ]);

  return {
    massSchedules: massRes.data ?? [],
    officeHours: hoursRes.data ?? [],
    upcomingClosedDates: closedRes.data ?? [],
  };
}

export async function fetchServiceSettingsMap(): Promise<
  Map<ServiceType, ServiceSettingRow>
> {
  const supabase = await createClient();
  if (!supabase) {
    return new Map();
  }

  const { data } = await supabase.from("service_settings").select("*");
  return new Map((data ?? []).map((item) => [item.service_type, item]));
}
