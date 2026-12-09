import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import StatusBadge from '@/components/ui/StatusBadge';

export default function AttemptResultView({ quiz, submittedAttempt, roomReturnPath }) {
  const pendingEssays = Number(submittedAttempt?.pendingManualGradeCount || 0);

  return (
    <div className="min-h-screen bg-[#f8fafc] px-4 py-8 text-[#142543] md:py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between border-b border-[#e2e8f0] pb-4">
          <BrandWordmark size={36} />
          <StatusBadge
            status="Published"
            label={pendingEssays > 0 ? 'Pending essay grade' : 'Submitted'}
            variant="chip"
          />
        </header>

        <main className="space-y-6 rounded-[20px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[12px] font-bold tracking-wider text-[#0d9488] uppercase">
                Assessment complete
              </p>
              <h1 className="mt-1 text-[28px] font-bold text-[#142543]">{quiz.title}</h1>
            </div>
            <CheckCircle2 className="h-8 w-8 shrink-0 text-[#0d9488]" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[12px] font-semibold text-[#64748b]">Assessment score</p>
              <p className="mt-1 text-[28px] font-extrabold text-[#142543]">
                {submittedAttempt.score} / {submittedAttempt.totalQuestions}
              </p>
              {pendingEssays > 0 ? (
                <p className="mt-1 text-[12px] text-[#64748b]">
                  Includes {pendingEssays} essay item{pendingEssays === 1 ? '' : 's'} pending proctor grading.
                </p>
              ) : null}
            </div>
            <div className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <p className="text-[12px] font-semibold text-[#64748b]">Submission status</p>
              <p className="mt-2 font-semibold text-[#142543]">
                {pendingEssays > 0
                  ? 'Submitted · Essay responses awaiting grading'
                  : 'Submitted · Recorded in your room'}
              </p>
            </div>
          </div>

          <div className="flex justify-end border-t border-[#e2e8f0] pt-4">
            <Link
              to={roomReturnPath}
              className="inline-flex items-center gap-2 rounded-[12px] bg-[#2563eb] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e3a8a]"
            >
              Return to room
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
