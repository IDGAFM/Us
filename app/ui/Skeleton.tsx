/** Заглушки вместо крутилки: человек сразу видит «форму» экрана, и загрузка ощущается быстрее. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-2xl bg-white/10 ${className}`} />;
}

export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden className="rounded-[1.75rem] bg-plum/85 p-5 ring-1 ring-white/10">
      <Skeleton className="h-5 w-2/5" />
      <div className="mt-4 grid gap-2.5">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className={`h-3.5 ${i === lines - 1 ? 'w-3/5' : 'w-full'}`} />
        ))}
      </div>
    </div>
  );
}

/** Экран вкладки в процессе загрузки. */
export function TabSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="grid gap-3">
      <span className="sr-only">Загрузка…</span>
      <CardSkeleton lines={2} />
      <CardSkeleton lines={4} />
      <CardSkeleton lines={3} />
    </div>
  );
}
