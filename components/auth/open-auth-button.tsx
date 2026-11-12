"use client";

import * as React from "react";
import type { AuthTab } from "@/components/auth/auth-sheet";

interface OpenAuthButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tab?: AuthTab;
  children: React.ReactNode;
}

export function OpenAuthButton({
  tab = "login",
  children,
  onClick,
  ...props
}: OpenAuthButtonProps): React.ReactElement {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    window.dispatchEvent(
      new CustomEvent("parokonek:open-auth", { detail: { tab } })
    );
    onClick?.(event);
  };

  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  );
}

