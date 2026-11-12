export default function RootLoading(): React.ReactElement {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6">
        <div className="h-36 animate-pulse rounded-xl border border-border bg-card p-6" />
        <div className="grid gap-6 md:grid-cols-2">
          <div className="h-56 animate-pulse rounded-xl border border-border bg-card p-6" />
          <div className="h-56 animate-pulse rounded-xl border border-border bg-card p-6" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-xl border border-border bg-card p-6 lg:col-span-2" />
          <div className="h-64 animate-pulse rounded-xl border border-border bg-card p-6" />
        </div>
      </div>
    </div>
  );
}
