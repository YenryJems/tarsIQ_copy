import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  open,
  title,
  description,
  onClose,
  children,
  maxWidth = 'max-w-md',
}) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open || !onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142543]/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descriptionId : undefined}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            {title ? (
              <h2 id={titleId} className="text-[18px] leading-[1.45] font-semibold text-[#142543]">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p id={descriptionId} className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
                {description}
              </p>
            ) : null}
          </div>
          {onClose ? (
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="rounded-[8px] p-1.5 text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
