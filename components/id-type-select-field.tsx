"use client";

import * as React from "react";
import {
  GOVERNMENT_ID_OTHER_VALUE,
  GOVERNMENT_ID_TYPE_OPTIONS,
} from "@/lib/constants/parish";

interface IdTypeSelectFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  required?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

const PRESET_SET = new Set<string>(GOVERNMENT_ID_TYPE_OPTIONS);

/**
 * Dropdown of accepted Philippine government/supporting IDs with an explicit
 * "Other (Please specify)" text input when the requester holds another ID type.
 */
export function IdTypeSelectField({
  id,
  value,
  onChange,
  onBlur,
  disabled = false,
  required = false,
  ariaInvalid = false,
  ariaDescribedBy,
}: IdTypeSelectFieldProps): React.ReactElement {
  const customInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isOtherSelected, setIsOtherSelected] = React.useState<boolean>(() =>
    Boolean(value && !PRESET_SET.has(value))
  );

  React.useEffect(() => {
    if (value && !PRESET_SET.has(value)) {
      setIsOtherSelected(true);
    } else if (value && PRESET_SET.has(value)) {
      setIsOtherSelected(false);
    }
  }, [value]);

  const selectValue = isOtherSelected
    ? GOVERNMENT_ID_OTHER_VALUE
    : PRESET_SET.has(value)
    ? value
    : "";

  const handleSelectChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (next === GOVERNMENT_ID_OTHER_VALUE) {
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
        name="idTypePreset"
        value={selectValue}
        required={required && !isOtherSelected}
        disabled={disabled}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        onChange={handleSelectChange}
        onBlur={onBlur}
        className={`min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:text-sm ${
          ariaInvalid && !isOtherSelected
            ? "border-destructive"
            : "border-input"
        }`}
      >
        <option value="">Select valid ID type...</option>
        {GOVERNMENT_ID_TYPE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        <option value={GOVERNMENT_ID_OTHER_VALUE}>
          Other (Please specify)
        </option>
      </select>

      {isOtherSelected && (
        <div className="space-y-1">
          <label
            htmlFor={`${id}-other`}
            className="block text-xs font-semibold text-foreground"
          >
            Specify Valid ID Type{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <input
            ref={customInputRef}
            id={`${id}-other`}
            name="idTypeCustom"
            type="text"
            maxLength={100}
            required
            disabled={disabled}
            aria-invalid={ariaInvalid || undefined}
            aria-describedby={ariaDescribedBy}
            placeholder="e.g., Company ID, Seaman's Book, NBI Clearance..."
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
