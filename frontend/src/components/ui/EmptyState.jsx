import { Inbox } from 'lucide-react';

export default function EmptyState({
  title = 'Nothing here yet',
  message = 'When there is something to show, it will appear here.',
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  icon,
  illustration,
}) {
  const IconComponent = icon;

  return (
    <div className="rounded-[16px] border border-dashed border-[#e2e8f0] bg-white px-6 py-12 text-center shadow-[var(--shadow-soft-card)]">
      {illustration ? (
        <div className="mx-auto mb-4 flex justify-center">{illustration}</div>
      ) : IconComponent ? (
        <IconComponent className="mx-auto mb-3 h-9 w-9 text-[#64748b]" />
      ) : (
        <Inbox className="mx-auto mb-3 h-9 w-9 text-[#64748b]" />
      )}
      <h2 className="text-[18px] leading-[1.45] font-semibold text-[#142543]">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-[1.45] text-[#64748b]">
        {message}
      </p>
      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction ? (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2.5 text-[14px] font-medium text-[#2563eb] transition hover:bg-[#eff6ff]"
            >
              {actionLabel}
            </button>
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center rounded-[12px] bg-[#2563eb] px-4 py-2.5 text-[14px] font-medium text-white transition hover:bg-[#1e3a8a]"
            >
              {secondaryActionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
