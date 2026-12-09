const STATUS_STYLES = {
  completed: { label: 'Completed', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  verified: { label: 'Verified', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  published: { label: 'Published', classes: 'bg-[#f1f5f9] text-[#475569]' },
  submitted: { label: 'Submitted', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  grounded: { label: 'Grounded', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  extracted: { label: 'Extracted', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  'live exam': { label: 'Live exam', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  strong: { label: 'Strong', classes: 'bg-[#ecfdf5] text-[#0f766e]' },
  processing: { label: 'Processing', classes: 'bg-[#eff6ff] text-[#2563eb]' },
  upcoming: { label: 'Upcoming', classes: 'bg-[#eff6ff] text-[#1e3a8a]' },
  'needs watching': { label: 'Needs Watching', classes: 'bg-[#fffbeb] text-[#b45309]' },
  'review soon': { label: 'Review Soon', classes: 'bg-[#fffbeb] text-[#b45309]' },
  'pending essay': { label: 'Pending essay', classes: 'bg-[#fffbeb] text-[#b45309]' },
  'pending essay grade': { label: 'Pending essay grade', classes: 'bg-[#fffbeb] text-[#b45309]' },
  ungrounded: { label: 'Ungrounded', classes: 'bg-[#fffbeb] text-[#b45309]' },
  failed: { label: 'Failed', classes: 'bg-[#fff1f2] text-[#b91c1c]' },
  pending: { label: 'Pending', classes: 'bg-[#f1f5f9] text-[#475569]' },
  queued: { label: 'Queued', classes: 'bg-[#f8fafc] text-[#64748b]' },
  draft: { label: 'Draft', classes: 'bg-[#f1f5f9] text-[#1e3a8a]' },
  archived: { label: 'Archived', classes: 'bg-[#f1f5f9] text-[#64748b]' },
};

function resolveStatusConfig(status) {
  const raw = String(status || '').trim();
  const key = raw.toLowerCase().replace(/_/g, ' ');
  if (STATUS_STYLES[key]) {
    return STATUS_STYLES[key];
  }
  return {
    label: raw || 'Status',
    classes: 'bg-[#f8fafc] text-[#64748b]',
  };
}

export default function StatusBadge({
  status,
  label,
  variant = 'pill',
  className = '',
}) {
  const config = resolveStatusConfig(status);
  const sizeClasses =
    variant === 'chip' ? 'rounded-[8px] px-2.5 py-1' : 'rounded-[10px] px-3 py-1';

  return (
    <span
      className={`inline-flex items-center text-[12px] leading-[1.35] font-semibold ${sizeClasses} ${config.classes} ${className}`}
    >
      {label || config.label}
    </span>
  );
}
