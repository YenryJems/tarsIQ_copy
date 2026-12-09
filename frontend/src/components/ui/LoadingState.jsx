import { Loader2 } from 'lucide-react';
import { Skeleton, SkeletonCardGrid, SkeletonStatRow, SkeletonTable } from './Skeleton';

export default function LoadingState({ message = 'Loading...', variant = 'page' }) {
  if (variant === 'spinner') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] flex-col items-center justify-center gap-3"
      >
        <Loader2 className="h-8 w-8 animate-spin text-[#2563eb]" />
        <p className="text-[14px] text-[#64748b]">{message}</p>
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite" className="space-y-6 py-2">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <p className="text-[14px] font-medium text-[#64748b]">{message}</p>
        </div>
        <Skeleton className="h-10 w-32" />
      </div>

      {variant === 'cards' ? (
        <SkeletonCardGrid />
      ) : variant === 'table' ? (
        <SkeletonTable />
      ) : (
        <>
          <SkeletonStatRow />
          <SkeletonCardGrid />
        </>
      )}
    </div>
  );
}
