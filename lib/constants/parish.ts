export const PARISH_INFO = {
  name: "Nuestra Señora de Salvacion Parish",
  systemName: "ParoKonek",
  tagline:
    "Web-Based Parish Ticketing and Scheduling System with QR Code Ticket Claiming",
  greeting: "Magandang araw! Maligayang pagdating sa ParoKonek.",
  contact: {
    landline: "(02) 8777-9425",
    landlineHref: "tel:+63287779425",
    mobile: "+63 951-974-7578",
    mobileHref: "tel:+639519747578",
    email: "nsdsalvacion@gmail.com",
    facebookLabel: "Nuestra Señora de Salvacion Parish",
    facebookUrl:
      "https://www.facebook.com/search/top?q=Nuestra%20Se%C3%B1ora%20de%20Salvacion%20Parish",
  },
  officeHours: {
    daysLabel: "Monday – Sunday",
    hoursLabel: "9:00 AM – 6:00 PM",
    lunchBreakLabel: "12:00 PM – 2:00 PM",
    openTime: "09:00",
    closeTime: "18:00",
    breakStart: "12:00",
    breakEnd: "14:00",
  },
} as const;

export interface MassScheduleGroup {
  groupTitle: string;
  daysSubtitle: string;
  slots: readonly {
    timeLabel: string;
    time24: string;
    label: string;
    language: "Tagalog" | "English";
    capacity: number;
  }[];
}

export const DEFAULT_MASS_SCHEDULE_GROUPS: readonly MassScheduleGroup[] = [
  {
    groupTitle: "Monday – Saturday Masses",
    daysSubtitle: "Daily Weekday & Saturday Schedule",
    slots: [
      {
        timeLabel: "6:30 AM",
        time24: "06:30:00",
        label: "Tagalog Mass",
        language: "Tagalog",
        capacity: 15,
      },
      {
        timeLabel: "6:30 PM",
        time24: "18:30:00",
        label: "English Mass",
        language: "English",
        capacity: 15,
      },
    ],
  },
  {
    groupTitle: "Sunday Masses",
    daysSubtitle: "Lord's Day Liturgical Schedule",
    slots: [
      {
        timeLabel: "6:30 AM",
        time24: "06:30:00",
        label: "Tagalog Mass",
        language: "Tagalog",
        capacity: 15,
      },
      {
        timeLabel: "9:00 AM",
        time24: "09:00:00",
        label: "English Mass",
        language: "English",
        capacity: 15,
      },
      {
        timeLabel: "5:00 PM",
        time24: "17:00:00",
        label: "Tagalog Mass",
        language: "Tagalog",
        capacity: 15,
      },
      {
        timeLabel: "6:30 PM",
        time24: "18:30:00",
        label: "English Mass",
        language: "English",
        capacity: 15,
      },
    ],
  },
  {
    groupTitle: "Devotional Mass",
    daysSubtitle: "Every Saturday",
    slots: [
      {
        timeLabel: "12:00 PM",
        time24: "12:00:00",
        label: "Devotional Mass",
        language: "Tagalog",
        capacity: 15,
      },
    ],
  },
] as const;

export const SERVICES_OVERVIEW = [
  {
    serviceType: "baptismal_cert" as const,
    title: "Baptismal Certificate Request",
    summary:
      "Request an official copy of a Baptismal Certificate online. Upload your valid government ID and baptism details up front, then claim at the parish office with a single-use QR ticket.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name of baptized person & approximate baptism date",
      "Parents' full names & purpose of request",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
  {
    serviceType: "mass_intention" as const,
    title: "Mass Intention",
    summary:
      "Submit intentions for Thanksgiving, Healing, Souls of the Departed, or Special Intentions for any scheduled parish mass.",
    turnaround: "Must be submitted at least 2 days before the preferred mass date",
    requirements: [
      "Intention type (Thanksgiving, Healing, Departed Souls, Special)",
      "Names to be included in the intention",
      "Preferred mass date & schedule (up to 15 intentions per mass)",
    ],
  },
] as const;

