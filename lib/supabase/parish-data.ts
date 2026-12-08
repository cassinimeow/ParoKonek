import { cache } from "react";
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

export const fetchPublicParishScheduleData = cache(
  async (): Promise<PublicParishScheduleData> => {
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
        .is("archived_at", null)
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
);

export const fetchServiceSettingsMap = cache(
  async (): Promise<Map<ServiceType, ServiceSettingRow>> => {
    const supabase = await createClient();
    if (!supabase) {
      return new Map();
    }

    const { data } = await supabase.from("service_settings").select("*");
    return new Map((data ?? []).map((item) => [item.service_type, item]));
  }
);

const ACTIVE_REQUEST_STATUSES = [
  "pending",
  "under_review",
  "returned",
  "approved",
] as const;

export interface ActiveServiceRequestSummary {
  id: string;
  reference_no: string;
  status: Database["public"]["Tables"]["service_requests"]["Row"]["status"];
}

export async function fetchActiveUserRequestForService(
  userId: string,
  serviceType: ServiceType
): Promise<ActiveServiceRequestSummary | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("service_requests")
    .select("id, reference_no, status")
    .eq("user_id", userId)
    .eq("service_type", serviceType)
    .in("status", [...ACTIVE_REQUEST_STATUSES])
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data ?? null;
}
