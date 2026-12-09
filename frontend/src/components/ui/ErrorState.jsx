import { AlertCircle } from 'lucide-react';

export default function ErrorState({
  title = 'Something went wrong',
  message = 'Please try again in a moment.',
  actionLabel,
  onAction,
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="flex items-start gap-3 rounded-[16px] border border-[#ef4444]/30 bg-[#fff1f2] p-5 text-[#b91c1c] shadow-[var(--shadow-soft-card)]">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#ef4444]" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[18px] leading-[1.45] font-semibold text-[#142543]">{title}</h2>
          <p className="mt-1 text-[14px] leading-[1.45] text-[#b91c1c]">{message}</p>
          {actionLabel && onAction ? (
            <button
              type="button"
              onClick={onAction}
              className="mt-3 text-[14px] font-semibold text-[#b91c1c] underline underline-offset-2 hover:text-[#142543]"
            >
              {actionLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
