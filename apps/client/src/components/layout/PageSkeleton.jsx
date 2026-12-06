import { LoadingRegion, Skeleton } from '../ui/index.js';

/** Generic page-shaped placeholder: header, then a block of content. No spinners (DESIGN_SYSTEM 5). */
export function PageSkeleton() {
  return (
    <LoadingRegion
      label="Loading page"
      className="mx-auto flex w-full max-w-content flex-col gap-6 px-5 py-12 md:px-8"
    >
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-10 w-2/3 max-w-xl" />
      <Skeleton className="h-4 w-full max-w-prose" />
      <div className="grid gap-6 pt-6 md:grid-cols-3">
        <Skeleton className="aspect-[4/3]" />
        <Skeleton className="aspect-[4/3]" />
        <Skeleton className="aspect-[4/3]" />
      </div>
    </LoadingRegion>
  );
}
