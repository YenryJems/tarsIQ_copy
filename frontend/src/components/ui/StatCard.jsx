import { createElement } from 'react';

const TONE_STYLES = {
  default: {
    card: 'border-[#e2e8f0] bg-white',
    value: 'text-[#142543]',
    detail: 'text-[#64748b]',
    iconWrap: 'bg-[#eff6ff] text-[#2563eb]',
  },
  positive: {
    card: 'border-[#e2e8f0] bg-white',
    value: 'text-[#142543]',
    detail: 'text-[#0f766e]',
    iconWrap: 'bg-[#ecfdf5] text-[#0f766e]',
  },
  teal: {
    card: 'border-[#e2e8f0] bg-white',
    value: 'text-[#0f766e]',
    detail: 'text-[#64748b]',
    iconWrap: 'bg-[#ecfdf5] text-[#0f766e]',
  },
  blue: {
    card: 'border-[#e2e8f0] bg-white',
    value: 'text-[#142543]',
    detail: 'text-[#64748b]',
    iconWrap: 'bg-[#eff6ff] text-[#2563eb]',
  },
  attention: {
    card: 'border-[#fde68a] bg-[#fffdf9]',
    value: 'text-[#b45309]',
    detail: 'text-[#92400e]',
    iconWrap: 'bg-[#fffbeb] text-[#d97706]',
  },
};

export default function StatCard({
  label,
  value,
  detail,
  icon = null,
  tone = 'Default',
  onClick,
  className = '',
}) {
  const normalizedTone = String(tone || 'Default').toLowerCase();
  const styles =
    TONE_STYLES[normalizedTone] ||
    (normalizedTone === 'amber' ? TONE_STYLES.attention : TONE_STYLES.positive);

  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1.5">
        <p className="text-[13px] leading-[1.35] font-medium text-[#64748b]">{label}</p>
        <p className={`text-[26px] leading-[1.15] font-bold tracking-tight tabular-nums ${styles.value}`}>
          {value}
        </p>
        {detail ? (
          <p className={`text-[12px] leading-[1.4] font-medium ${styles.detail}`}>{detail}</p>
        ) : null}
      </div>
      {icon ? (
        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] ${styles.iconWrap}`}>
          {createElement(icon, { className: 'h-4 w-4', 'aria-hidden': 'true' })}
        </div>
      ) : null}
    </div>
  );

  const baseClasses = `rounded-[14px] border p-4 shadow-[var(--shadow-soft-card)] transition ${styles.card} ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full cursor-pointer text-left hover:border-[#cbd5e1] hover:shadow-sm ${baseClasses}`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClasses}>{content}</div>;
}
