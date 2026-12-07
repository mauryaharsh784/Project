import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("relative overflow-hidden rounded-lg bg-white/[0.06]", className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/[0.08] to-transparent" />
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="glass overflow-hidden" role="status" aria-label="Loading product">
      <Skeleton className="aspect-[16/10] w-full rounded-none" />
      <div className="space-y-3 p-6">
        <Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" />
        <div className="flex gap-2 pt-2"><Skeleton className="h-6 w-16" /><Skeleton className="h-6 w-16" /></div>
        <Skeleton className="mt-4 h-11 w-full" />
      </div>
    </div>
  );
}
