"use client";

import * as React from "react";
import Link from "next/link";

export interface ActionBarProps {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function ActionBar({
  children,
  className,
  ariaLabel,
}: ActionBarProps): React.ReactElement {
  return (
    <div
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      className={[
        "flex shrink-0 flex-nowrap items-center gap-2 max-[899px]:w-full max-[899px]:flex-wrap max-[899px]:[&>[data-action-slot='labeled']]:flex-1",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </div>
  );
}

export interface ActionButtonProps {
  variant?: "primary" | "secondary";
  icon?: React.ReactNode;
  badge?: number;
  iconOnly?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  tooltip?: string;
  ariaLabel?: string;
  href?: string;
  target?: string;
  rel?: string;
  type?: "button" | "submit" | "reset";
  onClick?: React.MouseEventHandler<HTMLButtonElement | HTMLAnchorElement>;
  children?: React.ReactNode;
  className?: string;
}

export function ActionButton({
  variant = "secondary",
  icon,
  badge,
  iconOnly = false,
  disabled = false,
  disabledReason,
  tooltip,
  ariaLabel,
  href,
  target,
  rel,
  type = "button",
  onClick,
  children,
  className,
}: ActionButtonProps): React.ReactElement {
  const tooltipId = React.useId();
  const tooltipText =
    disabled && disabledReason
      ? disabledReason
      : tooltip ?? (iconOnly ? ariaLabel : undefined);

  const variantClasses =
    variant === "primary"
      ? disabled
        ? "bg-primary/55 text-primary-foreground"
        : "bg-primary text-primary-foreground hover:bg-primary/90"
      : disabled
        ? "border border-border bg-background text-foreground/60"
        : "border border-border bg-background text-foreground hover:bg-accent hover:text-accent-foreground";

  const sizeClasses = iconOnly ? "w-10 px-0 justify-center" : "w-full px-4 justify-center";

  const sharedClasses = [
    "inline-flex h-10 items-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    disabled ? "cursor-not-allowed opacity-75" : "pk-press",
    variantClasses,
    sizeClasses,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const badgeClass =
    variant === "primary"
      ? "rounded-md bg-primary-foreground/20 px-2 py-0.5 text-xs font-bold tabular-nums text-primary-foreground"
      : "rounded-md bg-muted px-2 py-0.5 text-xs font-bold tabular-nums text-foreground";

  const content = (
    <>
      {icon}
      {!iconOnly && children !== undefined && <span>{children}</span>}
      {!iconOnly && typeof badge === "number" && badge > 0 && (
        <span className={badgeClass}>{badge}</span>
      )}
    </>
  );

  const handleClick: React.MouseEventHandler<
    HTMLButtonElement | HTMLAnchorElement
  > = (event) => {
    if (disabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  };

  const handleKeyDown: React.KeyboardEventHandler<
    HTMLButtonElement | HTMLAnchorElement
  > = (event) => {
    if (disabled && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const resolvedAriaLabel = iconOnly ? ariaLabel ?? tooltipText : ariaLabel;

  return (
    <span
      data-action-slot={iconOnly ? "icon" : "labeled"}
      className={
        iconOnly
          ? "group/action relative inline-flex shrink-0"
          : "group/action relative inline-flex"
      }
    >
      {href ? (
        <Link
          href={href}
          target={target}
          rel={rel}
          aria-disabled={disabled || undefined}
          aria-label={resolvedAriaLabel}
          aria-describedby={tooltipText ? tooltipId : undefined}
          title={tooltipText}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          className={sharedClasses}
        >
          {content}
        </Link>
      ) : (
        <button
          type={type}
          aria-disabled={disabled || undefined}
          aria-label={resolvedAriaLabel}
          aria-describedby={tooltipText ? tooltipId : undefined}
          title={tooltipText}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          className={sharedClasses}
        >
          {content}
        </button>
      )}

      {tooltipText && (
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-foreground px-2.5 py-1 text-xs font-medium text-background opacity-0 transition-opacity duration-150 group-hover/action:opacity-100 group-focus-within/action:opacity-100"
        >
          {tooltipText}
        </span>
      )}
    </span>
  );
}
