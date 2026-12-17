import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <main
      className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-4 py-8 sm:px-6"
      aria-busy="true"
      aria-label="시간표를 만드는 중"
    >
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <p className="text-sm text-muted-foreground">시간표를 만드는 중입니다...</p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full lg:h-[28rem]" />
      </div>
    </main>
  )
}
