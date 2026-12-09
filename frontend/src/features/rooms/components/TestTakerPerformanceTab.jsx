import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import { attemptApi } from '@/features/attempts';
import { useAuth } from '@/features/auth';
import { toApiError } from '@/lib/httpClient';

export default function TestTakerPerformanceTab({ room }) {
  const { user } = useAuth();
  const [selectedAttemptId, setSelectedAttemptId] = useState(null);

  const firstName =
    user?.firstName?.trim() || user?.name?.trim()?.split(/\s+/)[0] || 'there';

  const {
    data: attempts = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['room-attempts-performance', String(room?.id), user?.id],
    queryFn: () => attemptApi.getRoomAttempts(room.id),
    enabled: Boolean(room?.id),
    retry: false,
  });

  // Strict privacy filter: only display the authenticated test taker's own attempts
  const ownAttempts = useMemo(() => {
    return (attempts || []).filter((item) => {
      if (user?.id !== undefined && user?.id !== null && item.testTakerId !== undefined) {
        return Number(item.testTakerId) === Number(user.id);
      }
      if (user?.email && item.testTakerEmail) {
        return String(item.testTakerEmail).toLowerCase() === String(user.email).toLowerCase();
      }
      return false;
    });
  }, [attempts, user?.id, user?.email]);

  const selectedAttempt = useMemo(() => {
    if (selectedAttemptId !== null) {
      const explicit = ownAttempts.find((a) => Number(a.id) === Number(selectedAttemptId));
      if (explicit) return explicit;
    }
    return ownAttempts[0] || null;
  }, [ownAttempts, selectedAttemptId]);

  const summaryStats = useMemo(() => {
    const count = ownAttempts.length;
    if (count === 0) {
      return { count: 0, avgLabel: '0%', verifiedCount: 0 };
    }
    const sumPct = ownAttempts.reduce((acc, a) => {
      const total = Number(a.totalQuestions || 0);
      if (total <= 0) return acc;
      return acc + (Number(a.score || 0) / total) * 100;
    }, 0);
    const avg = Math.round(sumPct / count);
    return {
      count,
      avgLabel: `${Number.isFinite(avg) ? avg : 0}%`,
      verifiedCount: ownAttempts.filter((a) => a.triageStatus === 'VERIFIED').length,
    };
  }, [ownAttempts]);

  if (isLoading) {
    return <LoadingState message="Loading your performance..." variant="page" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load your performance"
        message={toApiError(error).message}
        actionLabel="Try again"
        onAction={refetch}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[12px] font-bold tracking-wider text-[#0d9488] uppercase">
          My room performance · {room?.title}
        </p>
        <h1 className="mt-1 text-[28px] leading-[1.25] font-bold tracking-tight text-[#142543] sm:text-[32px]">
          Look how far you&apos;ve come, {firstName}.
        </h1>
        <p className="mt-1 text-[14px] leading-[1.45] text-[#64748b]">
          Your personal scores and proctor verification status in this room.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Completed exams"
          value={summaryStats.count}
          detail="Your submissions in this room"
        />
        <StatCard
          label="Average accuracy"
          value={summaryStats.avgLabel}
          detail="Across your submitted attempts"
        />
        <StatCard
          label="Verified results"
          value={summaryStats.verifiedCount}
          detail="Confirmed by room proctor"
        />
      </div>

      {ownAttempts.length === 0 ? (
        <EmptyState
          title="No attempts yet"
          message="Take a published exam in this room to track your progress."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            {ownAttempts.map((attempt) => {
              const isSelected = Number(selectedAttempt?.id) === Number(attempt.id);
              const isVerified = attempt.triageStatus === 'VERIFIED';
              return (
                <button
                  key={attempt.id}
                  type="button"
                  onClick={() => setSelectedAttemptId(attempt.id)}
                  className={`flex w-full items-center justify-between gap-4 rounded-[16px] border p-5 text-left transition ${
                    isSelected
                      ? 'border-[#2563eb] bg-[#eff6ff]/50 shadow-[var(--shadow-soft-card)]'
                      : 'border-[#e2e8f0] bg-white hover:bg-[#f8fafc]'
                  }`}
                >
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#142543]">
                      {attempt.quizTitle || 'Room assessment'}
                    </h2>
                    <p className="mt-1 text-[14px] font-bold text-[#2563eb]">
                      {attempt.score} / {attempt.totalQuestions}
                    </p>
                  </div>
                  <StatusBadge
                    status={isVerified ? 'VERIFIED' : 'NEEDS_WATCHING'}
                    label={isVerified ? 'Verified' : 'Needs watching'}
                    variant="chip"
                  />
                </button>
              );
            })}
          </div>

          {selectedAttempt ? (
            <section className="space-y-4 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-4">
                <div>
                  <h2 className="text-[18px] font-bold text-[#142543]">
                    Attempt #{selectedAttempt.id} · Grade breakdown
                  </h2>
                  <p className="text-[13px] text-[#64748b]">
                    Accuracy:{' '}
                    {Math.round(
                      (Number(selectedAttempt.score || 0) /
                        Math.max(1, Number(selectedAttempt.totalQuestions || 1))) *
                        100
                    )}
                    %
                  </p>
                </div>
                <StatusBadge
                  status={
                    selectedAttempt.triageStatus === 'VERIFIED' ? 'VERIFIED' : 'NEEDS_WATCHING'
                  }
                  label={
                    selectedAttempt.triageStatus === 'VERIFIED' ? 'Verified' : 'Needs watching'
                  }
                  variant="chip"
                />
              </div>

              <div className="rounded-[12px] border border-[#e2e8f0] bg-[#fffdf9] p-4">
                <div className="flex items-center gap-2 text-[#1e3a8a]">
                  <ShieldCheck className="h-4 w-4 text-[#0d9488]" />
                  <h3 className="text-[14px] font-semibold text-[#142543]">
                    Grade verification note
                  </h3>
                </div>
                <p className="mt-1.5 text-[14px] text-[#64748b]">
                  {selectedAttempt.proctorNote ||
                    (selectedAttempt.triageStatus === 'VERIFIED'
                      ? 'Verified by room proctor. Your multiple-choice score is finalized.'
                      : 'Your attempt and ungraded reasoning check-in are awaiting human proctor review.')}
                </p>
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
