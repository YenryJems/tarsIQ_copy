import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

// ---------- Toast styles by variant ----------

const VARIANTS = {
  error: {
    box: 'border-red-200 bg-rose-50 text-red-700',
    icon: 'text-red-500',
    Icon: AlertCircle,
    role: 'alert',
  },
  warning: {
    box: 'border-amber-200 bg-amber-50 text-blue-900',
    icon: 'text-amber-600',
    Icon: AlertTriangle,
    role: 'alert',
  },
  success: {
    box: 'border-teal-200 bg-emerald-50 text-teal-700',
    icon: 'text-teal-600',
    Icon: CheckCircle2,
    role: 'status',
  },
  info: {
    box: 'border-slate-200 bg-blue-50 text-blue-900',
    icon: 'text-blue-600',
    Icon: Info,
    role: 'status',
  },
};

// ---------- Single toast item ----------

function ToastItem({ notification, duration, inline }) {
  const { id, type = 'info', title, message, onDismiss } = notification;
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const style = VARIANTS[type] || VARIANTS.info;
  const { Icon } = style;

  useEffect(() => {
    if (inline || !duration || !onDismissRef.current) return undefined;
    const timer = window.setTimeout(() => onDismissRef.current?.(id), duration);
    return () => window.clearTimeout(timer);
  }, [inline, duration, id]);

  return (
    <div
      role={style.role}
      className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
        inline ? 'shadow-xs' : 'shadow-lg backdrop-blur-sm'
      } ${style.box}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.icon}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <p className={title ? 'mt-0.5 text-xs opacity-90' : ''}>{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={() => onDismiss(id)}
          aria-label="Dismiss notification"
          className="-mt-0.5 -mr-1 shrink-0 cursor-pointer rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

// ---------- Toast container ----------

export default function ToastNotification({
  notifications = [],
  duration = 5000,
  inline = false,
}) {
  const visible = notifications.filter((item) => item && (item.message || item.title));
  if (visible.length === 0) return null;

  const containerClass = inline
    ? 'mb-5 flex flex-col gap-2.5'
    : 'pointer-events-none fixed top-24 right-5 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5';

  return (
    <div aria-live="polite" className={containerClass}>
      {visible.map((notification) => (
        <ToastItem
          key={notification.id}
          notification={notification}
          duration={duration}
          inline={inline}
        />
      ))}
    </div>
  );
}

// ---------- Single-message shorthand ----------

export function ToastNotice({
  message,
  type = 'info',
  title,
  triggerKey,
  duration = 5000,
  onDismiss,
}) {
  const [dismissed, setDismissed] = useState(false);

  const handleDismiss = useCallback(() => {
    setDismissed(true);
    onDismiss?.();
  }, [onDismiss]);

  useEffect(() => {
    setDismissed(false);
  }, [message, triggerKey]);

  if (!message || dismissed) return null;

  return (
    <ToastNotification
      duration={duration}
      notifications={[
        {
          id: `${type}-${triggerKey ?? message}`,
          type,
          title,
          message,
          onDismiss: handleDismiss,
        },
      ]}
    />
  );
}
