import TarsiMascot from './TarsiMascot';

export function TarsIQEye({ size = 25, tone = 'inverse', animate = true }) {
  const isInverse = tone === 'inverse';

  return (
    <svg
      viewBox="0 0 48 32"
      role="presentation"
      focusable="false"
      style={{ width: size, height: 'auto', color: isInverse ? '#ffffff' : '#3157c8' }}
      className="block shrink-0"
    >
      <path
        d="M3 16C8.35 7.48 15.15 3.2 24 3.2S39.65 7.48 45 16c-5.35 8.52-12.15 12.8-21 12.8S8.35 24.52 3 16Z"
        fill={isInverse ? 'rgba(255,255,255,.96)' : '#fff'}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <g className={animate ? 'tarsiq-eye-gaze' : undefined}>
        <circle cx="24" cy="16" r="8.4" fill={isInverse ? '#8de0d3' : '#5a83f6'} />
        <circle cx="24" cy="16" r="4.3" fill={isInverse ? '#1e3a8a' : '#172554'} />
        <circle cx="22.5" cy="14.4" r="1.35" fill="#fff" />
      </g>
      <circle cx="42" cy="5" r="1.7" fill={isInverse ? '#8de0d3' : '#0f766e'} />
    </svg>
  );
}

export function BrandWordmark({
  size = 40,
  textClassName = '',
  showText = true,
  animate = false,
  className = '',
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <TarsiMascot size={size} animate={animate} />
      {showText ? (
        <span
          className={`text-[24px] leading-[1.45] font-semibold tracking-tight text-[#2563eb] ${textClassName}`}
        >
          tarsIQ
        </span>
      ) : null}
    </span>
  );
}

export default function BrandMark({ size = 34 }) {
  return <TarsiMascot size={size} />;
}
