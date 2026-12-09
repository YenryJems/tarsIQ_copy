import { useEffect, useId } from 'react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onClose,
  onConfirm,
  loading = false,
  tone = 'primary',
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open || loading || !onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  const confirmClasses =
    tone === 'danger'
      ? 'bg-[#ef4444] text-white hover:bg-[#b91c1c]'
      : 'bg-[#2563eb] text-white hover:bg-[#1e3a8a]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142543]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={loading ? undefined : onClose}
    >
      <div
        className="w-full max-w-md rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="text-[18px] leading-[1.45] font-semibold text-[#142543]">
          {title}
        </h2>
        <p className="mt-2 text-[14px] leading-[1.45] text-[#64748b]">{message}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-2 text-[14px] font-medium text-[#142543] transition hover:bg-[#f8fafc] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`rounded-[12px] px-4 py-2 text-[14px] font-semibold transition disabled:opacity-50 ${confirmClasses}`}
          >
            {loading ? 'Please wait...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
