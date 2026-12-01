/** A placeholder with the shape of content that is still loading. */
export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse rounded-md bg-zinc-800/10 dark:bg-white/10 ${className}`}
    />
  );
}
