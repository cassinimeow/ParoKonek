import { Loader2 } from "lucide-react";

export default function RootLoading(): React.ReactElement {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-foreground">
      <Loader2
        className="h-9 w-9 animate-spin text-primary"
        aria-hidden="true"
      />
      <p className="text-sm font-medium text-muted-foreground">
        Loading ParoKonek...
      </p>
    </div>
  );
}
