export default function AnnouncementsLoading(): React.ReactElement {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="h-16 border-b border-border bg-card/90" />
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6">
        <div className="h-20 animate-pulse rounded-xl border border-border bg-card p-6" />
        <div className="h-11 max-w-md animate-pulse rounded-lg border border-border bg-card" />
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-xl border border-border bg-card p-6" />
          <div className="h-36 animate-pulse rounded-xl border border-border bg-card p-6" />
        </div>
      </div>
    </div>
  );
}

