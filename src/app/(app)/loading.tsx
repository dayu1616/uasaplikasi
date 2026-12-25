import { Skeleton } from '@/components/ui/misc';

export default function AppLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <span className="sr-only">Memuat halaman…</span>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 rounded-control" />
          <Skeleton className="h-10 w-32 rounded-control" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-card border border-line bg-white p-4 shadow-card sm:p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-9 w-9 rounded-xl" />
            </div>
            <Skeleton className="mt-4 h-8 w-28" />
            <Skeleton className="mt-2.5 h-3.5 w-36 max-w-full" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-card border border-line bg-white p-5 shadow-card lg:col-span-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3.5 w-64 max-w-full" />
          <Skeleton className="mt-5 h-56 w-full rounded-control sm:h-64" />
        </div>
        <div className="rounded-card border border-line bg-white p-5 shadow-card">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="mt-2 h-3.5 w-48 max-w-full" />
          <div className="mt-5 space-y-3.5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-5 w-14 rounded-pill" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-card border border-line bg-white p-5 shadow-card">
        <Skeleton className="h-4 w-44" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-11 w-full rounded-control" />
          ))}
        </div>
      </div>
    </div>
  );
}
