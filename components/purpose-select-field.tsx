"use client";

import * as React from "react";
import {
  PURPOSE_OTHER_VALUE,
  PURPOSE_PRESET_OPTIONS,
} from "@/lib/constants/parish";

interface PurposeSelectFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

const PRESET_SET = new Set<string>(PURPOSE_PRESET_OPTIONS);

/**
 * Dropdown for common parish certificate purposes with an automatic
 * "Other (Specify)" text input when the requester needs a custom purpose.
 */
export function PurposeSelectField({
  id,
  value,
  onChange,
  onBlur,
  disabled = false,
  ariaInvalid = false,
  ariaDescribedBy,
}: PurposeSelectFieldProps): React.ReactElement {
  const customInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isOtherSelected, setIsOtherSelected] = React.useState<boolean>(() =>
    Boolean(value && !PRESET_SET.has(value))
  );

  React.useEffect(() => {
    if (value && !PRESET_SET.has(value)) {
      setIsOtherSelected(true);
    }
  }, [value]);

  const selectValue = isOtherSelected
    ? PURPOSE_OTHER_VALUE
    : PRESET_SET.has(value)
    ? value
    : "";

  const handleSelectChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (next === PURPOSE_OTHER_VALUE) {
      setIsOtherSelected(true);
      onChange("");
      window.setTimeout(() => customInputRef.current?.focus(), 0);
      return;
    }
    setIsOtherSelected(false);
    onChange(next);
  };

  return (
    <div className="space-y-2.5">
      <select
        id={id}
        name="purposePreset"
        value={selectValue}
        disabled={disabled}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        onChange={handleSelectChange}
        onBlur={onBlur}
        className={`min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:text-sm ${
          ariaInvalid && !isOtherSelected ? "border-destructive" : "border-input"
        }`}
      >
        <option value="">Select purpose of request...</option>
        {PURPOSE_PRESET_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        <option value={PURPOSE_OTHER_VALUE}>Other (Please specify)</option>
      </select>

      {isOtherSelected && (
        <div className="space-y-1">
          <label
            htmlFor={`${id}-other`}
            className="block text-xs font-semibold text-foreground"
          >
            Specify Purpose of Request{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <input
            ref={customInputRef}
            id={`${id}-other`}
            name="purpose"
            type="text"
            maxLength={200}
            required
            disabled={disabled}
            aria-invalid={ariaInvalid || undefined}
            aria-describedby={ariaDescribedBy}
            placeholder="e.g., Scholarship requirement, Overseas work, Baptismal sponsor..."
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            className={`min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:text-sm ${
              ariaInvalid ? "border-destructive" : "border-input"
            }`}
          />
        </div>
      )}
    </div>
  );
}
