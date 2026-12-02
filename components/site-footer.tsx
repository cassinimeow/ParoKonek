import Image from "next/image";
import {
  Clock,
  ExternalLink,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { PARISH_INFO } from "@/lib/constants/parish";

interface SiteFooterProps {
  channelNote?: string;
}

export function SiteFooter({
  channelNote,
}: SiteFooterProps): React.ReactElement {
  return (
    <footer className="border-t border-border bg-card text-card-foreground print:hidden">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="grid gap-6 md:grid-cols-12 md:items-start">
          {/* Brand identity */}
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-3">
              <Image
                src="/parokonek-logo.jpg"
                alt="ParoKonek Logo"
                width={44}
                height={44}
                className="h-11 w-11 shrink-0 rounded-lg border border-border bg-white object-cover shadow-xs"
              />
              <div className="min-w-0">
                <p className="text-base font-bold tracking-tight text-primary">
                  {PARISH_INFO.systemName}
                </p>
                <p className="text-xs font-medium text-muted-foreground">
                  {PARISH_INFO.name}
                </p>
              </div>
            </div>

            <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
              {PARISH_INFO.tagline}.
            </p>

            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                Office Hours: {PARISH_INFO.officeHours.daysLabel},{" "}
                {PARISH_INFO.officeHours.hoursLabel} (Lunch:{" "}
                {PARISH_INFO.officeHours.lunchBreakLabel})
              </span>
            </p>
          </div>

          {/* Parish contact details */}
          <div className="space-y-2.5 md:col-span-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Parish Office Contact
            </h2>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <a
                  href={PARISH_INFO.contact.landlineHref}
                  className="inline-flex items-center gap-2 rounded-sm transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Phone
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>Landline: {PARISH_INFO.contact.landline}</span>
                </a>
              </li>
              <li>
                <a
                  href={PARISH_INFO.contact.mobileHref}
                  className="inline-flex items-center gap-2 rounded-sm transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Smartphone
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>Mobile: {PARISH_INFO.contact.mobile}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${PARISH_INFO.contact.email}`}
                  className="inline-flex items-center gap-2 rounded-sm transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Mail
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="break-all">{PARISH_INFO.contact.email}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Social media */}
          <div className="space-y-2.5 md:col-span-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Connect With Us
            </h2>
            <p className="text-xs text-muted-foreground">
              Follow official parish announcements and Mass advisories on
              Facebook.
            </p>
            <a
              href={PARISH_INFO.contact.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Visit ${PARISH_INFO.contact.facebookLabel} on Facebook (opens in a new tab)`}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              >
                <path d="M22 12.06C22 6.504 17.523 2 12 2S2 6.504 2 12.06c0 5.022 3.657 9.184 8.438 9.94v-7.03H7.898v-2.91h2.54V9.845c0-2.522 1.492-3.915 3.777-3.915 1.094 0 2.238.197 2.238.197v2.476h-1.26c-1.243 0-1.63.776-1.63 1.572v1.885h2.773l-.443 2.91h-2.33V22C18.343 21.244 22 17.082 22 12.06Z" />
              </svg>
              <span>Facebook Page</span>
              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Bottom compliance bar */}
        <div className="flex flex-col items-start justify-between gap-2 border-t border-border/70 pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>
            <strong>{PARISH_INFO.systemName}</strong> — {PARISH_INFO.name}
            {channelNote ? ` · ${channelNote}` : ""}
          </p>
          <p className="inline-flex items-center gap-1.5">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-success"
              aria-hidden="true"
            />
            <span>
              Aligned with RA 10173 (Data Privacy Act of 2012) · PUP Manila
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
