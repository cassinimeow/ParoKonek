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
    facebookUrl: "https://www.facebook.com/NSDSParish",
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

export type ParishServiceCategory = "certificate" | "service";
export type ParishServiceTier = "featured" | "other";

export interface ParishServiceCatalogItem {
  serviceType:
    | "baptismal_cert"
    | "mass_intention"
    | "first_communion_cert"
    | "confirmation_cert"
    | "good_moral_cert"
    | "permission_cert"
    | "no_record_cert";
  slug: string;
  href: string;
  title: string;
  shortLabel: string;
  category: ParishServiceCategory;
  tier: ParishServiceTier;
  summary: string;
  kioskSummary?: string;
  turnaround: string;
  requirements: readonly string[];
}

export const PURPOSE_PRESET_OPTIONS = [
  "School / Enrollment Requirement",
  "Employment",
  "Marriage / Pre-Cana",
  "Confirmation (Kumpil)",
  "First Communion",
  "Government ID / Passport / Travel",
  "Personal / Family Record",
] as const;

export const PURPOSE_OTHER_VALUE = "__other__";

export const GOVERNMENT_ID_TYPE_OPTIONS = [
  "Philippine National ID (PhilSys)",
  "Philippine Passport",
  "Driver's License (LTO)",
  "UMID / SSS / GSIS ID",
  "PRC Professional ID",
  "Postal ID",
  "Voter's ID / COMELEC Certification",
  "Senior Citizen ID / OSCA ID",
  "PWD ID",
  "PhilHealth / Pag-IBIG / TIN ID",
  "School ID (for students / minors)",
  "Barangay ID / Residency Certificate",
] as const;

export const GOVERNMENT_ID_OTHER_VALUE = "__other__";

export const ALL_PARISH_SERVICES: readonly ParishServiceCatalogItem[] = [
  {
    serviceType: "baptismal_cert",
    slug: "baptismal",
    href: "/services/baptismal",
    title: "Baptismal Certificate Request",
    shortLabel: "Baptismal Certificate",
    category: "certificate",
    tier: "featured",
    summary:
      "Request an official copy of a Baptismal Certificate online. Upload your valid government ID and baptism details up front, then claim at the parish office with a single-use QR ticket.",
    kioskSummary:
      "Request an official Baptismal Certificate at the counter queue. Enter your details now and present your valid physical ID when your queue number is called.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name of baptized person & date of baptism",
      "Parents' full names & purpose of request",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
  {
    serviceType: "mass_intention",
    slug: "mass-intention",
    href: "/services/mass-intention",
    title: "Mass Intention",
    shortLabel: "Mass Intention",
    category: "service",
    tier: "featured",
    summary:
      "Submit one or multiple Mass intentions (Thanksgiving, Healing, Souls of the Departed, or Special Intentions) with individual dates and scheduled Mass times.",
    turnaround: "Must be submitted at least 2 days before each preferred mass date",
    requirements: [
      "Intention type & names for each Mass entry (up to 10 intentions per submission)",
      "Preferred mass date & active Mass schedule per entry",
      "Optional additional notes (max 150 characters per entry)",
    ],
  },
  {
    serviceType: "first_communion_cert",
    slug: "first-communion",
    href: "/services/first-communion",
    title: "1st Communion Certificate",
    shortLabel: "1st Communion Certificate",
    category: "certificate",
    tier: "featured",
    summary:
      "Request an official certificate of First Holy Communion received at Nuestra Señora de Salvacion Parish for school, Confirmation, or personal records.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name of communicant & date of 1st Communion",
      "Parents' full names & purpose of request",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
  {
    serviceType: "confirmation_cert",
    slug: "confirmation",
    href: "/services/confirmation",
    title: "Confirmation (Kumpil) Certificate",
    shortLabel: "Confirmation (Kumpil)",
    category: "certificate",
    tier: "other",
    summary:
      "Request an official Confirmation (Kumpil) Certificate for marriage requirements, parish transfer, or personal documentation.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name of confirmed person & date of Confirmation",
      "Parents' full names, sponsors (optional) & purpose of request",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
  {
    serviceType: "good_moral_cert",
    slug: "good-moral",
    href: "/services/good-moral",
    title: "Certificate of Good Moral",
    shortLabel: "Good Moral Certificate",
    category: "certificate",
    tier: "other",
    summary:
      "Request a Parish Certificate of Good Moral Character for employment, scholarship, school admission, or civic requirements.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name, date of birth & current parish/barangay address",
      "Purpose of request & approximate years in the parish (optional)",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
  {
    serviceType: "permission_cert",
    slug: "permission",
    href: "/services/permission",
    title: "Parish Permission Letter",
    shortLabel: "Parish Permission Letter",
    category: "certificate",
    tier: "other",
    summary:
      "Request an official parish permission letter (Permiso) authorizing a sacrament (Baptism, Confirmation, or Marriage) to be celebrated in another parish.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name of recipient, target sacrament & receiving parish name",
      "Target sacrament date & purpose of request",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
  {
    serviceType: "no_record_cert",
    slug: "no-record",
    href: "/services/no-record",
    title: "Certificate of No Record",
    shortLabel: "No Record Certificate",
    category: "certificate",
    tier: "other",
    summary:
      "Request a formal Certification of No Baptismal and/or First Communion Record on file at Nuestra Señora de Salvacion Parish.",
    turnaround: "Released at least 3 working days after staff approval",
    requirements: [
      "Full name, date of birth & parents' full names",
      "Record scope (No Baptism / No 1st Communion / Both) & purpose",
      "1 valid government ID of the requester (JPG, PNG, or PDF up to 5 MB)",
    ],
  },
] as const;

export const FEATURED_PARISH_SERVICES = ALL_PARISH_SERVICES.filter(
  (s) => s.tier === "featured"
);

export const OTHER_PARISH_SERVICES = ALL_PARISH_SERVICES.filter(
  (s) => s.tier === "other"
);

/** Backward-compatible featured services overview used on landing page. */
export const SERVICES_OVERVIEW = FEATURED_PARISH_SERVICES;

export function getParishServiceByType(
  serviceType: ParishServiceCatalogItem["serviceType"]
): ParishServiceCatalogItem {
  return (
    ALL_PARISH_SERVICES.find((item) => item.serviceType === serviceType) ??
    ALL_PARISH_SERVICES[0]
  );
}

export function getParishServiceBySlug(
  slug: string
): ParishServiceCatalogItem | undefined {
  return ALL_PARISH_SERVICES.find((item) => item.slug === slug);
}

