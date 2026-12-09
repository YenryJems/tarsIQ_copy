import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, DoorOpen, RotateCcw, UserPlus } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DataTable from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import ToastNotification from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { roomApi } from '../api/roomApi';

// ---------- Config & data helpers ----------

const STATUS_FILTERS = ['ALL', 'Completed', 'In progress', 'Pending'];

function formatJoinedDate(value) {
  if (!value) return 'Recently';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function buildMemberProgress(members = [], quizzes = [], attempts = []) {
  const publishedQuizzes = (quizzes || []).filter((q) => q.published);
  const publishedIds = new Set(publishedQuizzes.map((q) => String(q.id)));
  const publishedCount = publishedQuizzes.length;

  return (members || []).map((member) => {
    const fullName =
      [member.firstName, member.lastName].filter(Boolean).join(' ').trim() ||
      member.email ||
      'Participant';
    const memberId = String(member.userId ?? member.id ?? '');
    const memberEmail = String(member.email || '').trim().toLowerCase();

    const memberAttempts = (attempts || []).filter((attempt) => {
      if (memberId && String(attempt.testTakerId) === memberId) return true;
      return (
        Boolean(memberEmail) &&
        String(attempt.testTakerEmail || '').trim().toLowerCase() === memberEmail
      );
    });

    const completedPublishedIds = new Set(
      memberAttempts.map((a) => String(a.quizId)).filter((qId) => publishedIds.has(qId))
    );

    const completedCount =
      publishedCount > 0 ? completedPublishedIds.size : memberAttempts.length;
    const denominator = publishedCount > 0 ? publishedCount : Math.max(completedCount, 0);
    const progressPercent =
      denominator > 0 ? Math.min(100, Math.round((completedCount / denominator) * 100)) : 0;

    let status = 'Pending';
    if (publishedCount === 0) {
      status = memberAttempts.length > 0 ? 'Completed' : 'Pending';
    } else if (completedCount >= publishedCount) {
      status = 'Completed';
    } else if (completedCount > 0) {
      status = 'In progress';
    }

    const avgScorePct =
      memberAttempts.length > 0
        ? Math.round(
            memberAttempts.reduce((sum, a) => {
              const totalQ = Number(a.totalQuestions || 0);
              return sum + (totalQ > 0 ? (Number(a.score || 0) / totalQ) * 100 : 0);
            }, 0) / memberAttempts.length
          )
        : null;

    return {
      ...member,
      fullName,
      status,
      completedCount,
      publishedCount,
      attemptsCount: memberAttempts.length,
      avgScorePct,
      progressPercent,
    };
  });
}

function downloadParticipantsCsv(enrichedMembers, joinCode) {
  const header = ['Name', 'Email', 'Joined Date', 'Exams Completed', 'Average Score', 'Room Access'];
  const lines = [
    header.join(','),
    ...enrichedMembers.map((member) =>
      [
        escapeCsvCell(member.fullName),
        escapeCsvCell(member.email),
        escapeCsvCell(formatJoinedDate(member.joinedAt)),
        escapeCsvCell(`${member.completedCount}/${member.publishedCount}`),
        escapeCsvCell(member.avgScorePct !== null ? `${member.avgScorePct}%` : '—'),
        escapeCsvCell(member.membershipStatus || 'ACTIVE'),
      ].join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${joinCode || 'room'}-participants.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ---------- Table columns ----------

function buildParticipantColumns({ onRequestRemove, onRestore, restorePending }) {
  return [
    {
      id: 'fullName',
      label: 'Participant',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.fullName}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      id: 'joinedAt',
      label: 'Joined',
      render: (row) => <span className="text-xs text-slate-500">{formatJoinedDate(row.joinedAt)}</span>,
    },
    {
      id: 'status',
      label: 'Exam status',
      render: (row) => <StatusBadge status={row.status} variant="chip" />,
    },
    {
      id: 'progress',
      label: 'Submissions',
      render: (row) =>
        row.publishedCount === 0 && row.attemptsCount === 0 ? (
          <span className="text-xs text-slate-400">No published exams</span>
        ) : (
          <div className="flex items-center gap-2.5">
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{ width: `${row.progressPercent}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {row.completedCount}/{row.publishedCount || row.attemptsCount}
              {row.avgScorePct !== null ? ` · ${row.avgScorePct}%` : ''}
            </span>
          </div>
        ),
    },
    {
      id: 'membership',
      label: 'Room access',
      render: (row) => {
        const state = row.membershipStatus || 'ACTIVE';
        const label = state === 'ACTIVE' ? 'Active' : state === 'LEFT' ? 'Left' : 'Kicked';
        return (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              state === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {label}
          </span>
        );
      },
    },
    {
      id: 'actions',
      label: 'Access actions',
      align: 'right',
      render: (row) => {
        const active = !row.membershipStatus || row.membershipStatus === 'ACTIVE';
        return active ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRequestRemove(row);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-rose-50"
          >
            <DoorOpen className="h-3.5 w-3.5" /> Kick out
          </button>
        ) : (
          <button
            type="button"
            disabled={restorePending}
            onClick={(event) => {
              event.stopPropagation();
              onRestore(row.userId);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restore access
          </button>
        );
      },
    },
  ];
}

// ---------- Invite code bar ----------

function InviteCodeBanner({ joinCode, copied, onCopyCode }) {
  return (
    <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:px-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-blue-600">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span className="text-xs font-bold tracking-wider uppercase">Test-taker invite code</span>
        </div>
        <p className="text-sm text-slate-500">
          Share this 6-character code with students so they can join as test takers.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span
          data-testid="room-join-code"
          className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-xl font-bold tracking-widest text-slate-900"
        >
          {joinCode || '------'}
        </span>
        <button
          type="button"
          onClick={onCopyCode}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied!' : 'Copy code'}
        </button>
      </div>
    </section>
  );
}

// ---------- Main tab ----------

export default function ProctorParticipantsTab({
  room,
  quizzes = [],
  attempts = [],
  searchQuery = '',
}) {
  const members = useMemo(() => room?.members || [], [room?.members]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [membershipFilter, setMembershipFilter] = useState('ACTIVE');
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [memberActionError, setMemberActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [exportNotice, setExportNotice] = useState(null);
  const copyTimerRef = useRef(null);
  const queryClient = useQueryClient();

  const refreshRoom = () =>
    queryClient.invalidateQueries({ queryKey: ['room-detail', String(room?.id)] });

  const removeMemberMutation = useMutation({
    mutationFn: () => roomApi.removeMember(room.id, memberToRemove.userId),
    onSuccess: () => {
      setMemberToRemove(null);
      setMemberActionError('');
      refreshRoom();
    },
    onError: (error) => setMemberActionError(toApiError(error).message),
  });

  const restoreMemberMutation = useMutation({
    mutationFn: (userId) => roomApi.restoreMember(room.id, userId),
    onSuccess: () => {
      setMemberActionError('');
      refreshRoom();
    },
    onError: (error) => setMemberActionError(toApiError(error).message),
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const enrichedMembers = useMemo(
    () => buildMemberProgress(members, quizzes, attempts),
    [members, quizzes, attempts]
  );

  const submittedAnyCount = useMemo(
    () => enrichedMembers.filter((m) => m.attemptsCount > 0).length,
    [enrichedMembers]
  );

  const activeMembersCount = members.filter(
    (member) => !member.membershipStatus || member.membershipStatus === 'ACTIVE'
  ).length;
  const removedMembersCount = members.length - activeMembersCount;
  const publishedQuizzesCount = (quizzes || []).filter((q) => q.published).length;

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedMembers.filter((member) => {
      const matchesStatus = statusFilter === 'ALL' || member.status === statusFilter;
      const isActiveMember = !member.membershipStatus || member.membershipStatus === 'ACTIVE';
      const matchesMembership =
        membershipFilter === 'ALL' ||
        (membershipFilter === 'ACTIVE' ? isActiveMember : !isActiveMember);
      const matchesQuery =
        !q ||
        member.fullName.toLowerCase().includes(q) ||
        String(member.email || '').toLowerCase().includes(q);
      return matchesStatus && matchesMembership && matchesQuery;
    });
  }, [enrichedMembers, membershipFilter, searchQuery, statusFilter]);

  const handleCopyCode = () => {
    if (!room?.joinCode) return;
    if (navigator.clipboard?.writeText) {
      Promise.resolve(navigator.clipboard.writeText(room.joinCode)).catch(() => {});
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
  };

  const handleExportCsv = () => {
    setExportNotice(null);
    if (!members.length) {
      setExportNotice('No test takers have joined yet to export.');
      return;
    }
    downloadParticipantsCsv(enrichedMembers, room?.joinCode);
    setExportNotice(
      `Exported ${members.length} participant record${members.length === 1 ? '' : 's'} to CSV.`
    );
  };

  const columns = buildParticipantColumns({
    onRequestRemove: (row) => {
      setMemberActionError('');
      setMemberToRemove(row);
    },
    onRestore: (userId) => {
      setMemberActionError('');
      restoreMemberMutation.mutate(userId);
    },
    restorePending: restoreMemberMutation.isPending,
  });

  const notifications = [
    exportNotice && {
      id: 'export-notice',
      type: 'info',
      message: exportNotice,
      onDismiss: () => setExportNotice(null),
    },
    memberActionError &&
      !memberToRemove && {
        id: 'member-action-error',
        type: 'error',
        message: memberActionError,
        onDismiss: () => setMemberActionError(''),
      },
  ].filter(Boolean);

  return (
    <div className="space-y-7">
      <ToastNotification notifications={notifications} />
      <ConfirmDialog
        open={Boolean(memberToRemove)}
        title={`Remove ${memberToRemove?.fullName || 'this test taker'}?`}
        message={`${memberActionError ? `${memberActionError} ` : ''}They will lose access to this room and cannot rejoin with the code. Their existing exam history will be preserved. You can restore access later.`}
        confirmLabel="Kick out"
        tone="danger"
        loading={removeMemberMutation.isPending}
        onClose={() => {
          setMemberToRemove(null);
          setMemberActionError('');
        }}
        onConfirm={() => removeMemberMutation.mutate()}
      />

      <div>
        <p className="text-xs font-bold tracking-wider text-blue-600 uppercase">Room roster</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Participants</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage enrolled test takers and track exam submissions in {room?.title}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Active test takers"
          value={activeMembersCount}
          detail="Enrolled via room join code"
        />
        <StatCard
          label="Submitted at least 1 exam"
          value={submittedAnyCount}
          detail={
            publishedQuizzesCount > 0
              ? `Across ${publishedQuizzesCount} published ${publishedQuizzesCount === 1 ? 'exam' : 'exams'}`
              : 'No exams published yet'
          }
        />
        <StatCard label="Room proctor" value={1} detail={room?.proctorName || 'Room creator'} />
      </div>

      <InviteCodeBanner joinCode={room?.joinCode} copied={copied} onCopyCode={handleCopyCode} />

      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Enrolled roster · {activeMembersCount}
            </h2>
            <p className="text-xs text-slate-500">Proctor: {room?.proctorName}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setMembershipFilter((current) => (current === 'ACTIVE' ? 'REMOVED' : 'ACTIVE'))
              }
              aria-pressed={membershipFilter === 'REMOVED'}
              className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                membershipFilter === 'ACTIVE'
                  ? 'bg-blue-50 text-blue-600'
                  : 'border border-slate-200 bg-white text-slate-500 hover:text-slate-900'
              }`}
            >
              {membershipFilter === 'ACTIVE'
                ? `Current (${activeMembersCount})`
                : `Removed (${removedMembersCount})`}
            </button>

            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === status
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-500 hover:text-slate-900'
                }`}
              >
                {status === 'ALL' ? 'All statuses' : status}
              </button>
            ))}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-blue-600" />
              Export CSV
            </button>
          </div>
        </div>

        {members.length === 0 ? (
          <EmptyState
            title="No test takers have joined yet"
            message="Share the 6-character join code above so test takers can enter this room."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filteredMembers || []}
            emptyTitle="No matching participants found"
          />
        )}
      </section>
    </div>
  );
}
