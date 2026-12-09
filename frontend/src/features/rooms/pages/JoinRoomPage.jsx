import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import RolePill from '@/components/ui/RolePill';
import StatusBadge from '@/components/ui/StatusBadge';
import { toApiError } from '@/lib/httpClient';
import { roomApi } from '../api/roomApi';
import { extractJoinCode, previewRoomInvitation } from '../api/roomsPreview';

// ---------- Invitation preview ----------

function RoomInvitationPreview({ previewState }) {
  return (
    <div className="mt-6 space-y-3 border-t border-slate-100 pt-6">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-teal-700 uppercase">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>ROOM FOUND</span>
        </span>
        {previewState.preview?.status && (
          <StatusBadge variant="chip" status={previewState.preview.status} />
        )}
      </div>

      {previewState.matched && previewState.preview ? (
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{previewState.preview.title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {previewState.preview.proctorName} · {previewState.preview.memberCount} enrolled
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            Next exam:{' '}
            <span className="font-medium text-slate-900">{previewState.preview.nextExamTitle}</span>{' '}
            · {previewState.preview.nextExamSchedule}
          </p>
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Ready to join room {previewState.joinCode}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Membership will be verified when you continue.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1 text-xs text-slate-500">
        <span>Joining role</span>
        <RolePill role="TEST_TAKER" />
      </div>
    </div>
  );
}

// ---------- Invalid code feedback ----------

function InvalidInvitationNotice({ invalidError, onReset }) {
  return (
    <div className="mt-6 space-y-5 border-t border-slate-100 pt-6">
      <div role="alert" className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-xs font-bold tracking-wider text-red-700 uppercase">
            No access granted
          </p>
          <h2 className="text-base font-semibold text-slate-900">
            This invitation can&apos;t be used.
          </h2>
          <p className="text-sm text-slate-500">
            {invalidError.message ||
              'Check for typos, or ask your proctor for an active room code.'}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-blue-900"
        >
          Check another invitation
        </button>
        <Link
          to="/dashboard"
          className="block py-1.5 text-center text-sm font-medium text-slate-500 no-underline hover:text-slate-900"
        >
          ← Back to My rooms
        </Link>
      </div>
    </div>
  );
}

// ---------- Page ----------

export default function JoinRoomPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const inputRef = useRef(null);

  const initialCode = searchParams.get('code') || '';
  const [inputValue, setInputValue] = useState(initialCode);
  const [previewState, setPreviewState] = useState(null);
  const [invalidError, setInvalidError] = useState(null);

  const trimmedInput = inputValue.trim();
  const isUrlLike = /^https?:\/\//i.test(trimmedInput) || trimmedInput.includes('/join');
  const extractedCode = extractJoinCode(inputValue);
  const canDirectJoin = extractedCode.length >= 1 && extractedCode.length <= 12;

  useEffect(() => {
    if (!initialCode.trim()) return;
    setInvalidError(null);
    previewRoomInvitation(initialCode)
      .then((result) => setPreviewState(result))
      .catch((err) => {
        setPreviewState(null);
        setInvalidError(toApiError(err));
      });
  }, [initialCode]);

  const joinMutation = useMutation({
    mutationFn: (code) => roomApi.joinRoom(code),
    onSuccess: (joined) => {
      queryClient.invalidateQueries({ queryKey: ['my-rooms'] });
      navigate(`/rooms/${joined.id}`);
    },
    onError: (err) => {
      setPreviewState(null);
      setInvalidError(toApiError(err));
    },
  });

  const handleSubmit = (event) => {
    event?.preventDefault();
    const code = extractJoinCode(inputValue);

    if (!code) {
      setInvalidError({
        message: 'Enter a room code or paste an invitation link.',
        fieldErrors: { joinCode: 'Enter a room code or invitation link.' },
      });
      return;
    }

    if (code.length > 12) {
      setInvalidError({
        message: 'Join code must not exceed 12 characters.',
        fieldErrors: { joinCode: 'Join code must not exceed 12 characters.' },
      });
      return;
    }

    setInvalidError(null);
    joinMutation.mutate(code);
  };

  const handleReset = () => {
    setInvalidError(null);
    setPreviewState(null);
    inputRef.current?.focus();
  };

  const fieldError = invalidError?.fieldErrors?.joinCode || null;

  return (
    <div className="w-full">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 no-underline hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>All rooms</span>
      </Link>

      <div className="mx-auto mt-8 w-full max-w-md sm:mt-14">
        <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <header>
            <h1 className="text-3xl font-bold text-slate-900">Join a room</h1>
            <p className="mt-2 text-sm text-slate-500">
              Enter a 6-character room code or paste an invitation link from your instructor.
            </p>
          </header>

          <form onSubmit={handleSubmit} noValidate className="mt-7">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <label htmlFor="joinCode" className="text-xs font-medium text-slate-600">
                  Room code or invitation link
                </label>
                {!invalidError && isUrlLike && canDirectJoin && (
                  <span className="font-mono text-xs font-semibold text-blue-600">
                    {extractedCode}
                  </span>
                )}
              </div>

              <input
                ref={inputRef}
                id="joinCode"
                name="joinCode"
                type="text"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(invalidError) || undefined}
                placeholder="K7P9XQ or paste invite link"
                value={inputValue}
                onChange={(event) => {
                  setInputValue(event.target.value);
                  setPreviewState(null);
                  if (invalidError) setInvalidError(null);
                }}
                className={`h-12 w-full rounded-xl border bg-white px-4 text-base text-slate-900 outline-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:ring-2 ${
                  !isUrlLike && trimmedInput.length > 0 && trimmedInput.length <= 12
                    ? 'font-mono font-semibold tracking-widest uppercase'
                    : 'font-sans'
                } ${
                  invalidError
                    ? 'border-red-500 focus:border-red-500 focus:ring-rose-50'
                    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-50'
                }`}
              />

              {fieldError && <p className="mt-2 text-xs text-red-700">{fieldError}</p>}
            </div>

            {!invalidError && previewState && (
              <RoomInvitationPreview previewState={previewState} />
            )}

            {invalidError ? (
              <InvalidInvitationNotice invalidError={invalidError} onReset={handleReset} />
            ) : (
              <div className="mt-6">
                <button
                  type="submit"
                  disabled={!canDirectJoin || joinMutation.isPending}
                  className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>{joinMutation.isPending ? 'Joining...' : 'Join as test taker'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
