import { Link } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import TarsiMascot from '@/components/brand/TarsiMascot';

const SUPPORT_EMAIL = 'support@tarsiq.edu.ph';

export default function AuthLayout({
  children,
  variant = 'centered',
  asideEyebrow,
  asideTitle,
  asideDescription,
  asideFooter,
  welcomeEyebrow = 'WARM WELCOME',
  welcomeTitle = 'One account.\nEvery exam room.',
  welcomeSubtitle = 'Create or join a room.\nYour role stays in that room.',
  welcomeBadge = 'FAST EXAMS. FAIR RESULTS.',
  showMascot = true,
}) {
  const eyebrow = asideEyebrow ?? welcomeEyebrow;
  const title = asideTitle ?? welcomeTitle;
  const subtitle = asideDescription ?? welcomeSubtitle;
  const badge = asideFooter ?? welcomeBadge;

  return (
    <div className="flex min-h-screen flex-col bg-[#fffdf9] text-[#142543]">
      <header className="border-b border-[#e2e8f0]/80 bg-white px-6 py-5 sm:px-12 sm:py-6">
        <div className="mx-auto flex max-w-[1144px] items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center no-underline">
            <BrandWordmark size={40} />
          </Link>

          <div className="flex items-center gap-2 text-[14px] leading-[1.45]">
            <span className="hidden text-[#64748b] sm:inline">Need a hand?</span>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('tarsIQ Support Request')}`}
              className="font-medium text-[#2563eb] no-underline transition hover:text-[#1e3a8a] hover:underline"
            >
              Contact support
            </a>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8 lg:px-[64px] lg:py-[48px]">
        {variant === 'split' ? (
          <div className="flex w-full max-w-[1144px] flex-col items-center justify-center gap-8 lg:flex-row lg:gap-[64px]">
            <aside
              aria-label="Workspace welcome"
              className="order-2 flex w-full max-w-[600px] flex-1 flex-col items-center gap-[24px] rounded-[24px] border border-[#e2e8f0]/80 bg-[#eff6ff] p-8 text-center sm:p-[48px] lg:order-1"
            >
              {eyebrow ? (
                <span className="inline-block rounded-[8px] bg-white/80 px-2.5 py-1 text-[12px] font-semibold tracking-wider text-[#2563eb] uppercase">
                  {eyebrow}
                </span>
              ) : null}

              {showMascot ? (
                <TarsiMascot size={280} animate className="max-w-full" />
              ) : null}

              <div className="space-y-3">
                <h2 className="whitespace-pre-line text-[26px] leading-[1.25] font-bold tracking-tight text-[#1e3a8a] sm:text-[32px]">
                  {title}
                </h2>
                {subtitle ? (
                  <p className="mx-auto max-w-md whitespace-pre-line text-[16px] leading-[1.45] font-semibold text-[#64748b] sm:text-[18px]">
                    {subtitle}
                  </p>
                ) : null}
              </div>

              {badge ? (
                <span className="inline-block rounded-[8px] border border-[#2563eb]/15 bg-white px-3 py-1.5 text-[12px] font-semibold tracking-wide text-[#2563eb]">
                  {badge}
                </span>
              ) : null}
            </aside>

            <div className="order-1 w-full max-w-[480px] shrink-0 lg:order-2">{children}</div>
          </div>
        ) : (
          <div className="w-full max-w-[520px]">{children}</div>
        )}
      </main>
    </div>
  );
}
