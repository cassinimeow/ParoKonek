"use client";

import * as React from "react";
import { Phone } from "lucide-react";
import { extractPhMobileSuffix } from "@/lib/utils/phone";

interface PhMobileInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  showIcon?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  enterKeyHint?:
    | "enter"
    | "done"
    | "go"
    | "next"
    | "previous"
    | "search"
    | "send";
  compact?: boolean;
}

/**
 * Accessible Philippine mobile input with a fixed `+63` prefix badge.
 * Accepts digits only (10 national digits starting with `9`), preserves paste
 * ergonomics (automatically stripping `+63`, leading `0`, spaces, and dashes),
 * and emits canonical `+639XXXXXXXXX` (or `""` when cleared).
 */
export function PhMobileInput({
  id,
  name = "contactNumber",
  value,
  onChange,
  onBlur,
  disabled = false,
  required = false,
  placeholder = "9171234567",
  showIcon = false,
  ariaInvalid = false,
  ariaDescribedBy,
  enterKeyHint = "next",
  compact = false,
}: PhMobileInputProps): React.ReactElement {
  const suffix = React.useMemo(() => extractPhMobileSuffix(value), [value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = extractPhMobileSuffix(event.target.value);
    onChange(cleaned ? `+63${cleaned}` : "");
  };

  const heightClass = compact ? "h-9" : "min-h-11";

  return (
    <div
      className={`flex w-full items-stretch overflow-hidden rounded-lg border bg-background transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${
        ariaInvalid ? "border-destructive" : "border-input"
      } ${disabled ? "opacity-60" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 select-none items-center gap-1.5 border-r border-input bg-muted/60 px-3 text-sm font-semibold text-foreground ${heightClass}`}
      >
        {showIcon && (
          <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        )}
        <span>+63</span>
      </span>

      <input
        id={id}
        name={name}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint={enterKeyHint}
        maxLength={10}
        pattern="9[0-9]{9}"
        required={required}
        disabled={disabled}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        placeholder={placeholder}
        value={suffix}
        onChange={handleChange}
        onBlur={onBlur}
        className={`min-w-0 flex-1 bg-transparent px-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-sm ${heightClass}`}
      />
    </div>
  );
}
