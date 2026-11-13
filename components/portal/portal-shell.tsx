import type { PublicHeaderUser } from "@/components/public-header";
import { PortalFrame } from "@/components/portal/portal-frame";

interface PortalShellProps {
  user: PublicHeaderUser;
  showParishionerNav?: boolean;
  contentClassName?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function PortalShell({
  user,
  showParishionerNav = true,
  contentClassName = "min-w-0 w-full flex-1 space-y-8",
  footer,
  children,
}: PortalShellProps): React.ReactElement {
  return (
    <PortalFrame
      user={user}
      showParishionerNav={showParishionerNav}
      contentClassName={contentClassName}
      footer={footer}
    >
      {children}
    </PortalFrame>
  );
}
