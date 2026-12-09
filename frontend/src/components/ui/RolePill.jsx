function normalizeRoleLabel(role) {
  const value = String(role || '').trim();
  const upper = value.toUpperCase().replace(/\s+/g, '_');
  if (upper === 'PROCTOR') return { label: 'Proctor', key: 'PROCTOR' };
  if (upper === 'TEST_TAKER') return { label: 'Test taker', key: 'TEST_TAKER' };
  return { label: value || 'Member', key: 'MEMBER' };
}

const ROLE_STYLES = {
  PROCTOR: 'bg-[#eff6ff] text-[#2563eb]',
  TEST_TAKER: 'bg-[#ecfdf5] text-[#0f766e]',
  MEMBER: 'bg-[#f8fafc] text-[#475569]',
};

export default function RolePill({ role, className = '' }) {
  const { label, key } = normalizeRoleLabel(role);

  return (
    <span
      className={`inline-flex items-center rounded-[8px] px-2.5 py-1 text-[12px] leading-[1.35] font-semibold ${ROLE_STYLES[key]} ${className}`}
    >
      {label}
    </span>
  );
}
