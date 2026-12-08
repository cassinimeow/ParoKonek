"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  CalendarCog,
  CalendarOff,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { DatePickerField } from "@/components/date-picker-field";
import {
  addClosedDateAction,
  archiveMassScheduleAction,
  createMassScheduleAction,
  removeClosedDateAction,
  saveOfficeHoursAction,
  toggleMassScheduleActiveAction,
  updateClosedDateAction,
  updateMassScheduleAction,
  updateServiceSettingAction,
} from "@/lib/actions/admin";
import {
  format24hTimeTo12h,
  isCertificateServiceType,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type { Database } from "@/types/database";

type MassScheduleRow = Database["public"]["Tables"]["mass_schedules"]["Row"];
type OfficeHourRow = Database["public"]["Tables"]["office_hours"]["Row"];
type ClosedDateRow = Database["public"]["Tables"]["closed_dates"]["Row"];
type ServiceSettingRow =
  Database["public"]["Tables"]["service_settings"]["Row"];

type SchedulesTab = "services" | "masses" | "hours" | "closed";

const SCHEDULE_TAB_IDS: readonly SchedulesTab[] = [
  "services",
  "masses",
  "hours",
  "closed",
];

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function toTimeInput(dbTime: string | null | undefined, fallback: string): string {
  if (!dbTime) return fallback;
  return dbTime.slice(0, 5);
}

interface OfficeDayState {
  dayOfWeek: number;
  dayName: string;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  hasBreak: boolean;
  breakStart: string;
  breakEnd: string;
}

interface SchedulesManagerProps {
  initialMassSchedules: MassScheduleRow[];
  initialOfficeHours: OfficeHourRow[];
  initialClosedDates: ClosedDateRow[];
  initialServiceSettings: ServiceSettingRow[];
  serviceRoleConfigured: boolean;
  todayIso: string;
}

export function SchedulesManager({
  initialMassSchedules,
  initialOfficeHours,
  initialClosedDates,
  initialServiceSettings,
  serviceRoleConfigured,
  todayIso,
}: SchedulesManagerProps): React.ReactElement {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<SchedulesTab>("services");
  const tabRefs = React.useRef<Record<SchedulesTab, HTMLButtonElement | null>>({
    services: null,
    masses: null,
    hours: null,
    closed: null,
  });
  const [isPending, startTransition] = React.useTransition();
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectTab = (tabId: SchedulesTab, shouldFocus = false) => {
    setActiveTab(tabId);
    setFeedback(null);
    const el = tabRefs.current[tabId];
    if (el) {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (shouldFocus) el.focus();
    }
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % SCHEDULE_TAB_IDS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (index - 1 + SCHEDULE_TAB_IDS.length) % SCHEDULE_TAB_IDS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SCHEDULE_TAB_IDS.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      selectTab(SCHEDULE_TAB_IDS[nextIndex], true);
    }
  };

  // ---------------- Service Settings State ----------------
  const [settingsForm, setSettingsForm] = React.useState<ServiceSettingRow[]>(
    () => initialServiceSettings
  );

  React.useEffect(() => {
    setSettingsForm(initialServiceSettings);
  }, [initialServiceSettings]);

  const handleSaveSetting = (setting: ServiceSettingRow) => {
    setFeedback(null);
    setBusyKey(`setting-${setting.service_type}`);
    startTransition(async () => {
      const result = await updateServiceSettingAction({
        serviceType: setting.service_type,
        displayName: setting.display_name,
        minLeadDays: Number(setting.min_lead_days),
        processingWorkingDays: Number(setting.processing_working_days),
        ticketValidityWorkingDays: Number(setting.ticket_validity_working_days),
        defaultCapacity: Number(setting.default_capacity),
        isAcceptingRequests: setting.is_accepting_requests,
      });
      setBusyKey(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) router.refresh();
    });
  };

  // ---------------- Mass Schedules State ----------------
  const [editingMassId, setEditingMassId] = React.useState<string | null>(null);
  const [massDay, setMassDay] = React.useState<number>(0);
  const [massTime, setMassTime] = React.useState<string>("08:00");
  const [massLabel, setMassLabel] = React.useState<string>("");
  const [massLanguage, setMassLanguage] = React.useState<string>("Tagalog");
  const [massCapacity, setMassCapacity] = React.useState<number>(15);
  const [massActive, setMassActive] = React.useState<boolean>(true);
  const [dayFilter, setDayFilter] = React.useState<string>("all");
  const [massViewMode, setMassViewMode] = React.useState<"current" | "archived">(
    "current"
  );
  const [confirmArchiveMassId, setConfirmArchiveMassId] = React.useState<
    string | null
  >(null);

  const resetMassForm = () => {
    setEditingMassId(null);
    setMassDay(0);
    setMassTime("08:00");
    setMassLabel("");
    setMassLanguage("Tagalog");
    setMassCapacity(15);
    setMassActive(true);
  };

  const startEditMass = (row: MassScheduleRow) => {
    setEditingMassId(row.id);
    setMassDay(row.day_of_week);
    setMassTime(toTimeInput(row.mass_time, "08:00"));
    setMassLabel(row.label);
    setMassLanguage(row.language);
    setMassCapacity(row.intention_capacity);
    setMassActive(row.is_active);
    setFeedback(null);
  };

  const handleSubmitMass = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const normalizedInputTime =
      massTime.trim().length === 5 ? `${massTime.trim()}:00` : massTime.trim();
    const duplicateLocal = initialMassSchedules.find(
      (row) =>
        !row.archived_at &&
        row.day_of_week === massDay &&
        row.mass_time === normalizedInputTime &&
        row.id !== editingMassId
    );
    if (duplicateLocal) {
      setFeedback({
        type: "error",
        text: `A Mass schedule already exists for ${DAY_NAMES[massDay]} at ${format24hTimeTo12h(normalizedInputTime)}. Please edit or archive the existing slot instead.`,
      });
      return;
    }

    setBusyKey("mass-form");

    startTransition(async () => {
      const result = editingMassId
        ? await updateMassScheduleAction({
            id: editingMassId,
            dayOfWeek: massDay,
            massTime,
            label: massLabel,
            language: massLanguage,
            intentionCapacity: Number(massCapacity),
            isActive: massActive,
          })
        : await createMassScheduleAction({
            dayOfWeek: massDay,
            massTime,
            label: massLabel,
            language: massLanguage,
            intentionCapacity: Number(massCapacity),
            isActive: massActive,
          });
      setBusyKey(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) {
        resetMassForm();
        router.refresh();
      }
    });
  };

  const handleToggleMassActive = (row: MassScheduleRow) => {
    setFeedback(null);
    setBusyKey(`mass-toggle-${row.id}`);
    startTransition(async () => {
      const result = await toggleMassScheduleActiveAction({
        id: row.id,
        isActive: !row.is_active,
      });
      setBusyKey(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) router.refresh();
    });
  };

  const handleArchiveMass = (row: MassScheduleRow, archive: boolean) => {
    setFeedback(null);
    setBusyKey(`mass-archive-${row.id}`);
    startTransition(async () => {
      const result = await archiveMassScheduleAction({
        id: row.id,
        archive,
      });
      setBusyKey(null);
      setConfirmArchiveMassId(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) {
        if (archive && editingMassId === row.id) {
          resetMassForm();
        }
        router.refresh();
      }
    });
  };

  const nonArchivedMassCount = React.useMemo(
    () => initialMassSchedules.filter((row) => !row.archived_at).length,
    [initialMassSchedules]
  );

  const archivedMassCount = React.useMemo(
    () => initialMassSchedules.filter((row) => Boolean(row.archived_at)).length,
    [initialMassSchedules]
  );

  const visibleMassSchedules = React.useMemo(() => {
    const viewFiltered = initialMassSchedules.filter((row) =>
      massViewMode === "archived"
        ? Boolean(row.archived_at)
        : !row.archived_at
    );
    if (dayFilter === "all") return viewFiltered;
    const dayNum = Number(dayFilter);
    return viewFiltered.filter((row) => row.day_of_week === dayNum);
  }, [initialMassSchedules, dayFilter, massViewMode]);

  // ---------------- Office Hours State ----------------
  const buildOfficeState = React.useCallback(
    (rows: OfficeHourRow[]): OfficeDayState[] => {
      const byDay = new Map(rows.map((r) => [r.day_of_week, r]));
      return DAY_NAMES.map((dayName, dayOfWeek) => {
        const existing = byDay.get(dayOfWeek);
        const isWeekdayDefault = dayOfWeek >= 1 && dayOfWeek <= 6;
        return {
          dayOfWeek,
          dayName: existing?.day_name ?? dayName,
          isOpen: existing ? existing.is_open : isWeekdayDefault,
          openTime: toTimeInput(existing?.open_time, "08:00"),
          closeTime: toTimeInput(existing?.close_time, "17:00"),
          hasBreak: Boolean(existing?.break_start && existing?.break_end),
          breakStart: toTimeInput(existing?.break_start, "12:00"),
          breakEnd: toTimeInput(existing?.break_end, "13:00"),
        };
      });
    },
    []
  );

  const [officeDays, setOfficeDays] = React.useState<OfficeDayState[]>(() =>
    buildOfficeState(initialOfficeHours)
  );

  React.useEffect(() => {
    setOfficeDays(buildOfficeState(initialOfficeHours));
  }, [initialOfficeHours, buildOfficeState]);

  const handleSaveOfficeHours = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setBusyKey("office-hours");
    startTransition(async () => {
      const result = await saveOfficeHoursAction({
        days: officeDays.map((d) => ({
          dayOfWeek: d.dayOfWeek,
          dayName: d.dayName,
          isOpen: d.isOpen,
          openTime: d.openTime,
          closeTime: d.closeTime,
          hasBreak: d.hasBreak,
          breakStart: d.hasBreak ? d.breakStart : null,
          breakEnd: d.hasBreak ? d.breakEnd : null,
        })),
      });
      setBusyKey(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) router.refresh();
    });
  };

  // ---------------- Closed Dates State ----------------
  const [editingClosedId, setEditingClosedId] = React.useState<string | null>(
    null
  );
  const [closedDate, setClosedDate] = React.useState<string>(todayIso);
  const [closedReason, setClosedReason] = React.useState<string>("");

  const resetClosedForm = () => {
    setEditingClosedId(null);
    setClosedDate(todayIso);
    setClosedReason("");
  };

  const handleSubmitClosedDate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    if (!closedDate) {
      setFeedback({ type: "error", text: "Please select a calendar date." });
      return;
    }
    setBusyKey("closed-form");

    startTransition(async () => {
      const result = editingClosedId
        ? await updateClosedDateAction({
            id: editingClosedId,
            closedDate,
            reason: closedReason,
          })
        : await addClosedDateAction({
            closedDate,
            reason: closedReason,
          });
      setBusyKey(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) {
        resetClosedForm();
        router.refresh();
      }
    });
  };

  const handleRemoveClosedDate = (id: string) => {
    setFeedback(null);
    setBusyKey(`closed-del-${id}`);
    startTransition(async () => {
      const result = await removeClosedDateAction({ id });
      setBusyKey(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Parish schedule and settings sections"
        className="flex gap-1.5 overflow-x-auto snap-x snap-proximity rounded-lg border border-border bg-card p-2"
      >
        {(
          [
            {
              id: "services",
              label: "Service Settings",
              icon: SlidersHorizontal,
              count: settingsForm.length,
            },
            {
              id: "masses",
              label: "Mass Schedules",
              icon: CalendarCog,
              count: initialMassSchedules.filter(
                (m) => !m.archived_at && m.is_active
              ).length,
            },
            {
              id: "hours",
              label: "Office Hours",
              icon: Clock,
              count: officeDays.filter((d) => d.isOpen).length,
            },
            {
              id: "closed",
              label: "Closed Dates",
              icon: CalendarOff,
              count: initialClosedDates.filter((c) => c.closed_date >= todayIso)
                .length,
            },
          ] as const
        ).map((tab, index) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`schedules-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`relative inline-flex shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  active
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-success/40 bg-success/10 text-success"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: SERVICE SETTINGS */}
      <div
        role="tabpanel"
        id="schedules-panel-services"
        aria-labelledby="schedules-tab-services"
        hidden={activeTab !== "services"}
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {settingsForm.map((setting) => {
            const isSavingThis =
              isPending && busyKey === `setting-${setting.service_type}`;

            const updateField = <K extends keyof ServiceSettingRow>(
              field: K,
              value: ServiceSettingRow[K]
            ) => {
              setSettingsForm((prev) =>
                prev.map((item) =>
                  item.service_type === setting.service_type
                    ? { ...item, [field]: value }
                    : item
                )
              );
            };

            return (
              <section
                key={setting.service_type}
                className="flex flex-col justify-between space-y-5 rounded-lg border border-border bg-card p-6"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {isCertificateServiceType(setting.service_type)
                          ? "Certificate Service"
                          : "Intention Offering"}
                      </p>
                      <h2 className="mt-0.5 text-lg font-bold text-foreground">
                        {setting.display_name}
                      </h2>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        setting.is_accepting_requests
                          ? "bg-success/15 text-success"
                          : "bg-warning/15 text-warning"
                      }`}
                    >
                      {setting.is_accepting_requests ? "Accepting" : "Paused"}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`display-${setting.service_type}`}
                      className="text-xs font-semibold text-foreground"
                    >
                      Display Name
                    </label>
                    <input
                      id={`display-${setting.service_type}`}
                      name={`display_${setting.service_type}`}
                      type="text"
                      value={setting.display_name}
                      onChange={(e) =>
                        updateField("display_name", e.target.value)
                      }
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`lead-${setting.service_type}`}
                        className="text-xs font-semibold text-foreground"
                      >
                        Min Lead Days
                      </label>
                      <input
                        id={`lead-${setting.service_type}`}
                        name={`lead_${setting.service_type}`}
                        type="number"
                        min={0}
                        max={30}
                        value={setting.min_lead_days}
                        onChange={(e) =>
                          updateField("min_lead_days", Number(e.target.value))
                        }
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`proc-${setting.service_type}`}
                        className="text-xs font-semibold text-foreground"
                      >
                        Processing Working Days
                      </label>
                      <input
                        id={`proc-${setting.service_type}`}
                        name={`proc_${setting.service_type}`}
                        type="number"
                        min={0}
                        max={30}
                        value={setting.processing_working_days}
                        onChange={(e) =>
                          updateField(
                            "processing_working_days",
                            Number(e.target.value)
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`valid-${setting.service_type}`}
                        className="text-xs font-semibold text-foreground"
                      >
                        Ticket Validity (Working Days)
                      </label>
                      <input
                        id={`valid-${setting.service_type}`}
                        name={`valid_${setting.service_type}`}
                        type="number"
                        min={1}
                        max={60}
                        value={setting.ticket_validity_working_days}
                        onChange={(e) =>
                          updateField(
                            "ticket_validity_working_days",
                            Number(e.target.value)
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`cap-${setting.service_type}`}
                        className="text-xs font-semibold text-foreground"
                      >
                        Default Capacity Limit
                      </label>
                      <input
                        id={`cap-${setting.service_type}`}
                        name={`cap_${setting.service_type}`}
                        type="number"
                        min={1}
                        max={200}
                        value={setting.default_capacity}
                        onChange={(e) =>
                          updateField("default_capacity", Number(e.target.value))
                        }
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                  </div>

                  <label
                    htmlFor={`accepting-${setting.service_type}`}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm"
                  >
                    <span className="font-medium text-foreground">
                      Accept new parishioner submissions online
                    </span>
                    <input
                      id={`accepting-${setting.service_type}`}
                      name={`accepting_${setting.service_type}`}
                      type="checkbox"
                      checked={setting.is_accepting_requests}
                      onChange={(e) =>
                        updateField("is_accepting_requests", e.target.checked)
                      }
                      className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleSaveSetting(setting)}
                  className="pk-press inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isSavingThis ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Save className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Save {setting.display_name}</span>
                </button>
              </section>
            );
          })}
        </div>
      </div>

      {/* TAB 2: MASS SCHEDULES */}
      <div
        role="tabpanel"
        id="schedules-panel-masses"
        aria-labelledby="schedules-tab-masses"
        hidden={activeTab !== "masses"}
      >
        <div className="space-y-6">
          <form
            onSubmit={handleSubmitMass}
            className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {editingMassId ? (
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <h2 className="text-base font-bold text-foreground">
                  {editingMassId ? "Edit Mass Time Slot" : "Add Mass Time Slot"}
                </h2>
              </div>

              {editingMassId && (
                <button
                  type="button"
                  onClick={resetMassForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="mass-day"
                  className="text-xs font-semibold text-foreground"
                >
                  Day of Week{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <select
                  id="mass-day"
                  name="massDay"
                  required
                  value={massDay}
                  onChange={(e) => setMassDay(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {DAY_NAMES.map((day, idx) => (
                    <option key={day} value={idx}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mass-time"
                  className="text-xs font-semibold text-foreground"
                >
                  Mass Time{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="mass-time"
                  name="massTime"
                  type="time"
                  required
                  value={massTime}
                  onChange={(e) => setMassTime(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5 lg:col-span-2">
                <label
                  htmlFor="mass-label"
                  className="text-xs font-semibold text-foreground"
                >
                  Schedule Label{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="mass-label"
                  name="massLabel"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={massLabel}
                  onChange={(e) => setMassLabel(e.target.value)}
                  placeholder="e.g. Tagalog Mass"
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mass-lang"
                  className="text-xs font-semibold text-foreground"
                >
                  Language{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="mass-lang"
                  name="massLanguage"
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={massLanguage}
                  onChange={(e) => setMassLanguage(e.target.value)}
                  placeholder="Tagalog / English"
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="mass-capacity"
                    className="text-xs font-semibold text-foreground"
                  >
                    Intention Capacity{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                    :
                  </label>
                  <input
                    id="mass-capacity"
                    name="massCapacity"
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={massCapacity}
                    onChange={(e) => setMassCapacity(Number(e.target.value))}
                    className="h-8 w-20 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <label
                  htmlFor="mass-active"
                  className="inline-flex cursor-pointer items-center gap-2 text-sm text-foreground"
                >
                  <input
                    id="mass-active"
                    name="massActive"
                    type="checkbox"
                    checked={massActive}
                    onChange={(e) => setMassActive(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <span>Active (selectable for Mass Intentions)</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="pk-press inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isPending && busyKey === "mass-form" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {editingMassId ? "Update Mass Slot" : "Add Mass Slot"}
                </span>
              </button>
            </div>
          </form>

          {/* Day Filter + Archive Toggle + Mass List */}
          <div className="rounded-lg border border-border bg-card">
            <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-foreground">
                  {massViewMode === "archived"
                    ? `Archived Mass Slots (${visibleMassSchedules.length})`
                    : `Configured Mass Slots (${visibleMassSchedules.length})`}
                </h3>
                <div
                  role="group"
                  aria-label="Filter active vs archived mass slots"
                  className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMassViewMode("current");
                      setConfirmArchiveMassId(null);
                    }}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      massViewMode === "current"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Active &amp; Paused ({nonArchivedMassCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMassViewMode("archived");
                      setConfirmArchiveMassId(null);
                    }}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      massViewMode === "archived"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Archived ({archivedMassCount})
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="mass-day-filter" className="sr-only">
                  Filter mass schedules by day
                </label>
                <select
                  id="mass-day-filter"
                  name="dayFilter"
                  value={dayFilter}
                  onChange={(e) => setDayFilter(e.target.value)}
                  className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">All Days (Sunday - Saturday)</option>
                  {DAY_NAMES.map((day, idx) => (
                    <option key={day} value={String(idx)}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {visibleMassSchedules.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                {massViewMode === "archived"
                  ? "No archived mass schedules found for this selection."
                  : "No mass schedules found for this selection."}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {visibleMassSchedules.map((row) => {
                  const isArchivedRow = Boolean(row.archived_at);
                  const isArchivingThis =
                    isPending && busyKey === `mass-archive-${row.id}`;
                  return (
                    <div
                      key={row.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                            {DAY_NAMES[row.day_of_week] ?? `Day ${row.day_of_week}`}
                          </span>
                          <span className="font-mono text-sm font-bold text-primary">
                            {format24hTimeTo12h(row.mass_time)}
                          </span>
                          <span className="text-sm font-semibold text-foreground">
                            {row.label}
                          </span>
                          {isArchivedRow ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                              Archived
                            </span>
                          ) : (
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                row.is_active
                                  ? "bg-success/15 text-success"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {row.is_active ? "Active" : "Paused"}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Language: {row.language} · Max Intentions:{" "}
                          {row.intention_capacity}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {isArchivedRow ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleArchiveMass(row, false)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-primary hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {isArchivingThis ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <RotateCcw
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span>Restore</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => startEditMass(row)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleMassActive(row)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {isPending && busyKey === `mass-toggle-${row.id}` ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : row.is_active ? (
                                <PauseCircle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <PlayCircle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{row.is_active ? "Pause" : "Activate"}</span>
                            </button>

                            {confirmArchiveMassId === row.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleArchiveMass(row, true)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-destructive px-2.5 text-xs font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  {isArchivingThis && (
                                    <Loader2
                                      className="h-3 w-3 animate-spin"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>Confirm Archive</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => setConfirmArchiveMassId(null)}
                                  className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => setConfirmArchiveMassId(row.id)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 text-xs font-semibold text-destructive hover:bg-destructive/15 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <Archive
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Archive</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TAB 3: OFFICE HOURS */}
      <div
        role="tabpanel"
        id="schedules-panel-hours"
        aria-labelledby="schedules-tab-hours"
        hidden={activeTab !== "hours"}
      >
        <form
          onSubmit={handleSaveOfficeHours}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Weekly Parish Office Hours
              </h2>
              <p className="text-xs text-muted-foreground">
                Claim date validation and ticket expiry calculations use these
                open days automatically.
              </p>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="pk-press inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isPending && busyKey === "office-hours" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Save Office Hours</span>
            </button>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border">
            {officeDays.map((day, idx) => {
              const updateDay = (patch: Partial<OfficeDayState>) => {
                setOfficeDays((prev) =>
                  prev.map((row, rowIdx) =>
                    rowIdx === idx ? { ...row, ...patch } : row
                  )
                );
              };

              return (
                <div
                  key={day.dayOfWeek}
                  className="grid gap-3 p-4 lg:grid-cols-12 lg:items-center"
                >
                  <div className="flex items-center justify-between lg:col-span-3">
                    <span className="text-sm font-bold text-foreground">
                      {day.dayName}
                    </span>
                    <label
                      htmlFor={`office-open-${day.dayOfWeek}`}
                      className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground"
                    >
                      <input
                        id={`office-open-${day.dayOfWeek}`}
                        name={`officeOpen_${day.dayOfWeek}`}
                        type="checkbox"
                        checked={day.isOpen}
                        onChange={(e) =>
                          updateDay({ isOpen: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <span className="sr-only">{day.dayName} </span>
                      <span>{day.isOpen ? "Open" : "Closed"}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2 lg:col-span-4">
                    <div>
                      <label
                        htmlFor={`open-${day.dayOfWeek}`}
                        className="mb-1 block text-xs font-medium text-muted-foreground"
                      >
                        <span className="sr-only">{day.dayName} </span>Opens
                      </label>
                      <input
                        id={`open-${day.dayOfWeek}`}
                        name={`openTime_${day.dayOfWeek}`}
                        type="time"
                        disabled={!day.isOpen}
                        value={day.openTime}
                        onChange={(e) =>
                          updateDay({ openTime: e.target.value })
                        }
                        className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`close-${day.dayOfWeek}`}
                        className="mb-1 block text-xs font-medium text-muted-foreground"
                      >
                        <span className="sr-only">{day.dayName} </span>Closes
                      </label>
                      <input
                        id={`close-${day.dayOfWeek}`}
                        name={`closeTime_${day.dayOfWeek}`}
                        type="time"
                        disabled={!day.isOpen}
                        value={day.closeTime}
                        onChange={(e) =>
                          updateDay({ closeTime: e.target.value })
                        }
                        className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:col-span-5">
                    <label
                      htmlFor={`office-break-${day.dayOfWeek}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground"
                    >
                      <input
                        id={`office-break-${day.dayOfWeek}`}
                        name={`hasBreak_${day.dayOfWeek}`}
                        type="checkbox"
                        disabled={!day.isOpen}
                        checked={day.hasBreak}
                        onChange={(e) =>
                          updateDay({ hasBreak: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-input accent-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <span className="sr-only">{day.dayName} </span>
                      <span>Lunch Break</span>
                    </label>

                    {day.hasBreak && day.isOpen && (
                      <div className="flex items-center gap-1.5">
                        <input
                          id={`break-start-${day.dayOfWeek}`}
                          name={`breakStart_${day.dayOfWeek}`}
                          type="time"
                          aria-label={`${day.dayName} break start`}
                          value={day.breakStart}
                          onChange={(e) =>
                            updateDay({ breakStart: e.target.value })
                          }
                          className="h-8 rounded-lg border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <span className="text-xs text-muted-foreground">to</span>
                        <input
                          id={`break-end-${day.dayOfWeek}`}
                          name={`breakEnd_${day.dayOfWeek}`}
                          type="time"
                          aria-label={`${day.dayName} break end`}
                          value={day.breakEnd}
                          onChange={(e) =>
                            updateDay({ breakEnd: e.target.value })
                          }
                          className="h-8 rounded-lg border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </form>
      </div>

      {/* TAB 4: CLOSED DATES */}
      <div
        role="tabpanel"
        id="schedules-panel-closed"
        aria-labelledby="schedules-tab-closed"
        hidden={activeTab !== "closed"}
      >
        <div className="space-y-6">
          <form
            onSubmit={handleSubmitClosedDate}
            className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-foreground">
                {editingClosedId
                  ? "Update Parish Closed Date"
                  : "Mark Parish Holiday or Closed Date"}
              </h2>
              {editingClosedId && (
                <button
                  type="button"
                  onClick={resetClosedForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="closed-date-input"
                  className="text-xs font-semibold text-foreground"
                >
                  Calendar Date
                </label>
                <DatePickerField
                  id="closed-date-input"
                  name="closedDate"
                  value={closedDate}
                  onChange={setClosedDate}
                  placeholder="Select holiday or closed date"
                  minYear={2024}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="closed-reason-input"
                  className="text-xs font-semibold text-foreground"
                >
                  Reason / Observance
                </label>
                <input
                  id="closed-reason-input"
                  name="closedReason"
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={closedReason}
                  onChange={(e) => setClosedReason(e.target.value)}
                  placeholder="e.g. Good Friday — Parish Office Closed"
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {!serviceRoleConfigured && (
                <p className="text-xs text-muted-foreground">
                  Note: Removing dates requires{" "}
                  <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                    SUPABASE_SERVICE_ROLE_KEY
                  </code>
                  ; you can edit any entry anytime.
                </p>
              )}
              <button
                type="submit"
                disabled={isPending}
                className="pk-press ml-auto inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isPending && busyKey === "closed-form" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {editingClosedId ? "Save Changes" : "Add Closed Date"}
                </span>
              </button>
            </div>
          </form>

          <div className="rounded-lg border border-border bg-card">
            <div className="border-b border-border px-5 py-3.5">
              <h3 className="text-sm font-bold text-foreground">
                Parish Closed Dates ({initialClosedDates.length})
              </h3>
            </div>

            {initialClosedDates.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                No special closed dates configured yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {initialClosedDates.map((item) => {
                  const isPast = item.closed_date < todayIso;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-foreground">
                            {formatReadableDate(item.closed_date)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              isPast
                                ? "bg-muted text-muted-foreground"
                                : "bg-warning/15 text-warning"
                            }`}
                          >
                            {isPast ? "Past" : "Upcoming"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.reason}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setEditingClosedId(item.id);
                            setClosedDate(item.closed_date);
                            setClosedReason(item.reason);
                            setFeedback(null);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        {serviceRoleConfigured && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRemoveClosedDate(item.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/10 px-3 text-xs font-semibold text-destructive hover:bg-destructive/15 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {isPending && busyKey === `closed-del-${item.id}` ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
