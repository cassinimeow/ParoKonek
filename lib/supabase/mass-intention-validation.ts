import type { SupabaseClient } from "@supabase/supabase-js";
import { format24hTimeTo12h } from "@/lib/utils/requests-display";
import {
  addCalendarDaysIso,
  formatReadableDate,
  getIsoDayOfWeek,
  getManilaTodayIso,
} from "@/lib/utils/scheduling";
import type { MassIntentionItemInput } from "@/lib/validations/requests";
import type { Database } from "@/types/database";

export type PreparedMassIntentionEntry = {
  sort_index: number;
  intention_type: string;
  intention_names: string;
  mass_date: string;
  mass_schedule_id: string;
  mass_schedule_label: string;
  additional_notes: string;
};

/**
 * Validates mass intention dates, closed dates, lead days, and active schedule
 * weekday alignment against live parish rules before database persistence.
 */
export async function validateAndPrepareMassIntentionItems(
  supabase: SupabaseClient<Database>,
  items: MassIntentionItemInput[],
  enforceIntakeToggle: boolean
): Promise<
  | { ok: true; enrichedItems: PreparedMassIntentionEntry[] }
  | { ok: false; message: string }
> {
  const { data: serviceSetting } = await supabase
    .from("service_settings")
    .select("is_accepting_requests, min_lead_days")
    .eq("service_type", "mass_intention")
    .maybeSingle();

  if (
    enforceIntakeToggle &&
    serviceSetting &&
    !serviceSetting.is_accepting_requests
  ) {
    return {
      ok: false,
      message:
        "Submissions for Mass Intentions are currently paused by the parish office.",
    };
  }

  const leadDays = serviceSetting?.min_lead_days ?? 2;
  const earliestDateIso = addCalendarDaysIso(getManilaTodayIso(), leadDays);

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item.massDate < earliestDateIso) {
      const prefix = items.length > 1 ? `Intention #${i + 1}: ` : "";
      return {
        ok: false,
        message: `${prefix}Mass Intention requests must be submitted at least ${leadDays} ${
          leadDays === 1 ? "day" : "days"
        } in advance (earliest available: ${formatReadableDate(earliestDateIso)}).`,
      };
    }
  }

  const uniqueScheduleIds = Array.from(
    new Set(items.map((item) => item.massScheduleId))
  );
  const uniqueDates = Array.from(new Set(items.map((item) => item.massDate)));

  const [schedulesRes, closedDatesRes] = await Promise.all([
    supabase
      .from("mass_schedules")
      .select("id, day_of_week, is_active, archived_at, mass_time, label")
      .in("id", uniqueScheduleIds),
    supabase
      .from("closed_dates")
      .select("closed_date, reason")
      .in("closed_date", uniqueDates),
  ]);

  const scheduleMap = new Map(
    (schedulesRes.data ?? []).map((slot) => [slot.id, slot])
  );
  const closedMap = new Map(
    (closedDatesRes.data ?? []).map((row) => [row.closed_date, row.reason])
  );

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const prefix = items.length > 1 ? `Intention #${i + 1}: ` : "";

    const closedReason = closedMap.get(item.massDate);
    if (closedReason) {
      return {
        ok: false,
        message: `${prefix}${formatReadableDate(item.massDate)} is unavailable (${closedReason}). Please choose another Mass date.`,
      };
    }

    const scheduleSlot = scheduleMap.get(item.massScheduleId);
    if (!scheduleSlot || !scheduleSlot.is_active || scheduleSlot.archived_at !== null) {
      return {
        ok: false,
        message: `${prefix}The selected Mass schedule is no longer active. Please pick another slot.`,
      };
    }

    const requestedDow = getIsoDayOfWeek(item.massDate);
    if (requestedDow === null || scheduleSlot.day_of_week !== requestedDow) {
      return {
        ok: false,
        message: `${prefix}The selected Mass schedule does not match the chosen Mass date.`,
      };
    }
  }

  return {
    ok: true,
    enrichedItems: items.map((item, idx) => {
      const slot = scheduleMap.get(item.massScheduleId);
      return {
        sort_index: idx,
        intention_type: item.intentionType,
        intention_names: item.intentionNames,
        mass_date: item.massDate,
        mass_schedule_id: item.massScheduleId,
        mass_schedule_label: slot
          ? `${format24hTimeTo12h(slot.mass_time)} — ${slot.label}`
          : "",
        additional_notes: item.additionalNotes ?? "",
      };
    }),
  };
}
