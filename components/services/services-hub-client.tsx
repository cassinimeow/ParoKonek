"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  QrCode,
} from "lucide-react";
import type {
  ParishServiceCategory,
  ParishServiceTier,
} from "@/lib/constants/parish";
import type { ServiceType } from "@/types/database";

export interface EnrichedParishServiceCard {
  serviceType: ServiceType;
  href: string;
  title: string;
  shortLabel: string;
  category: ParishServiceCategory;
  tier: ParishServiceTier;
  summary: string;
  turnaround: string;
  requirements: readonly string[];
  isAccepting: boolean;
  activeRequest: {
    referenceNo: string;
    status: string;
  } | null;
}

type FilterOption = "all" | ParishServiceCategory;

interface ServicesHubClientProps {
  services: EnrichedParishServiceCard[];
}

function ServiceCard({
  service,
  featured,
}: {
  service: EnrichedParishServiceCard;
  featured: boolean;
}): React.ReactElement {
  const isCertificate = service.category === "certificate";

  return (
    <article
      className={`pk-card-interactive flex flex-col justify-between space-y-5 rounded-lg border bg-card p-5 sm:p-6 ${
        featured ? "border-border border-l-4 border-l-gold" : "border-border"
      }`}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
              {isCertificate ? (
                <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isCertificate ? "Certificate Request" : "Service Request"}
            </span>
            {featured && (
              <span className="inline-flex items-center rounded-md border border-gold/40 bg-gold/15 px-2 py-1 text-xs font-semibold text-foreground">
                Most Requested
              </span>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {service.turnaround}
          </span>
        </div>

        <h3 className="font-display text-xl font-bold tracking-tight text-card-foreground">
          {service.title}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {service.summary}
        </p>

        <ul className="space-y-1.5 pt-1 text-xs text-card-foreground sm:text-sm">
          {service.requirements.map((req) => (
            <li key={req} className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>{req}</span>
            </li>
          ))}
        </ul>
      </div>

      {service.activeRequest ? (
        <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-warning">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Active Request: {service.activeRequest.referenceNo}</span>
          </div>
          <Link
            href="/ticket"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <span>View status on My Ticket</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : !service.isAccepting ? (
        <div className="rounded-lg border border-border bg-muted/50 p-3.5 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">
            Temporarily Paused by Parish Office
          </p>
          <p className="mt-0.5">
            Online submissions for this service are currently paused. Please
            check back soon or visit the parish office directly.
          </p>
        </div>
      ) : (
        <Link
          href={service.href}
          className="group pk-press inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span>Start {service.shortLabel}</span>
          <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </article>
  );
}

export function ServicesHubClient({
  services,
}: ServicesHubClientProps): React.ReactElement {
  const [filter, setFilter] = React.useState<FilterOption>("all");

  const certificateCount = services.filter(
    (s) => s.category === "certificate"
  ).length;
  const serviceCount = services.filter((s) => s.category === "service").length;

  const filtered =
    filter === "all"
      ? services
      : services.filter((s) => s.category === filter);

  const featuredServices = filtered.filter((s) => s.tier === "featured");
  const otherServices = filtered.filter((s) => s.tier === "other");

  const filterOptions: { value: FilterOption; label: string; count: number }[] =
    [
      { value: "all", label: "All Services", count: services.length },
      {
        value: "certificate",
        label: "Certificate Requests",
        count: certificateCount,
      },
      { value: "service", label: "Service Requests", count: serviceCount },
    ];

  return (
    <div className="space-y-8">
      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <div
          role="group"
          aria-label="Filter parish services by category"
          className="flex flex-wrap items-center gap-2"
        >
          {filterOptions.map((option) => {
            const isActive = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilter(option.value)}
                className={`pk-press inline-flex min-h-10 items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background text-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {option.count}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-muted-foreground">
          Showing <strong className="text-foreground">{filtered.length}</strong>{" "}
          of {services.length} parish services
        </p>
      </div>

      <div key={filter} className="pk-fade-in space-y-8">
        {/* Big 3 — Featured Parish Services */}
        {featuredServices.length > 0 && (
          <section aria-labelledby="featured-services-heading" className="space-y-4">
            <div className="space-y-0.5">
              <h2
                id="featured-services-heading"
                className="font-display text-xl font-bold tracking-tight text-foreground"
              >
                Featured Parish Services
              </h2>
              <p className="text-sm text-muted-foreground">
                Our most requested sacramental certificates and Mass intentions.
              </p>
            </div>

            <div
              className={`grid gap-5 ${
                featuredServices.length === 1
                  ? "md:grid-cols-1 max-w-2xl"
                  : featuredServices.length === 2
                  ? "md:grid-cols-2"
                  : "md:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {featuredServices.map((service) => (
                <ServiceCard key={service.serviceType} service={service} featured />
              ))}
            </div>
          </section>
        )}

        {/* Other Parish Services */}
        {otherServices.length > 0 && (
          <section aria-labelledby="other-services-heading" className="space-y-4">
            <div className="space-y-0.5">
              <h2
                id="other-services-heading"
                className="font-display text-xl font-bold tracking-tight text-foreground"
              >
                Other Services
              </h2>
              <p className="text-sm text-muted-foreground">
                Additional parish certificates, permission letters, and record
                certifications.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {otherServices.map((service) => (
                <ServiceCard
                  key={service.serviceType}
                  service={service}
                  featured={false}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
