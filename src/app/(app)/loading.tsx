export default function AppLoading() {
  return (
    <div aria-busy="true" aria-label="Loading page" className="animate-pulse">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded-full bg-surface-2" />
          <div className="h-8 w-56 max-w-[70vw] rounded-lg bg-surface-2" />
          <div className="h-3 w-40 rounded-full bg-surface-2" />
        </div>
        <div className="hidden h-10 w-32 rounded-xl bg-surface-2 sm:block" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="card card-pad h-28" />
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="card h-72" />
        <div className="card h-72" />
      </div>
    </div>
  );
}
