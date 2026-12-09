import { Loader2 } from 'lucide-react';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { ToastNotice } from '@/components/ui/ToastNotification';

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export default function MicroDefenseView({
  submittedAttempt,
  currentDefenseIndex,
  reflectionText,
  defenseError,
  submittingDefense,
  onReflectionChange,
  onSubmit,
}) {
  const defenses = submittedAttempt.microDefenses || [];
  const currentDefense = defenses[currentDefenseIndex] || defenses[0];
  const promptText = currentDefense?.reflectionPrompt || currentDefense?.essayPrompt || '';
  const words = countWords(reflectionText);

  return (
    <div className="min-h-screen bg-[#fffdf9] px-4 py-8 text-[#142543] md:py-12">
      <ToastNotice message={defenseError} type="error" triggerKey={defenseError} />
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-4">
          <BrandWordmark size={36} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#eff6ff] px-3 py-1 text-[12px] font-semibold text-[#2563eb]">
              Concept reflection
            </span>
            <span className="rounded-full bg-[#f8fafc] px-3 py-1 text-[12px] font-semibold text-[#64748b]">
              Follow-up {currentDefenseIndex + 1} of {defenses.length}
            </span>
          </div>
        </header>

        <main className="space-y-6 rounded-[20px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-8">
          <div>
            <h1 className="text-[26px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[30px]">
              A quick check-in on your reasoning
            </h1>
            <p className="mt-2 text-[14px] leading-[1.5] text-[#64748b]">
              This brief concept reflection is ungraded and does not change your exam score. Share
              how you thought through the question below in your own words.
            </p>
          </div>

          <div className="rounded-[16px] border border-[#e2e8f0] bg-[#f8fafc] p-5">
            <p className="text-[12px] font-semibold tracking-wider text-[#2563eb] uppercase">
              Reflection prompt
            </p>
            <p className="mt-1.5 text-[15px] leading-[1.5] font-medium text-[#142543]">
              {promptText}
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="concept-reflection-input"
                  className="text-[14px] font-semibold text-[#142543]"
                >
                  Your reflection
                </label>
                <span className="text-[12px] font-medium text-[#64748b]">
                  {words} {words === 1 ? 'word' : 'words'}
                </span>
              </div>
              <textarea
                id="concept-reflection-input"
                rows={5}
                maxLength={2500}
                value={reflectionText}
                onCopy={(e) => e.preventDefault()}
                onCut={(e) => e.preventDefault()}
                onPaste={(e) => e.preventDefault()}
                onDrop={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
                onChange={(event) => onReflectionChange(event.target.value)}
                placeholder="Walk through the concept in your own words and explain how you arrived at your answer..."
                className="w-full rounded-[12px] border border-[#e2e8f0] bg-white p-3.5 text-[14px] leading-[1.5] text-[#142543] outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-4">
              <span className="text-[12px] text-[#64748b]">
                Typical reflection time: 2–3 minutes · Your exam score remains unchanged.
              </span>
              <button
                type="submit"
                disabled={submittingDefense}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#2563eb] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:opacity-60"
              >
                {submittingDefense ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Submit reflection
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
