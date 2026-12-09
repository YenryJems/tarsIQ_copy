import tarsiqLogo from '../../assets/tarsi/tarsiq-logo.png';

export default function TarsiMascot({
  size = 160,
  animate = false,
  decorative = true,
  alt = 'Tarsi, the tarsIQ mascot',
  className = '',
}) {
  return (
    <div
      style={{ width: size, height: size }}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : alt}
      data-testid="tarsi-mascot"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${
        animate ? 'transition-transform duration-300 hover:scale-[1.03]' : ''
      } ${className}`}
    >
      <img
        src={tarsiqLogo}
        alt=""
        draggable={false}
        className="block size-full object-contain"
      />
    </div>
  );
}
