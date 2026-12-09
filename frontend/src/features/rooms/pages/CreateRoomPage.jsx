import { createElement, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import FormField from '@/components/ui/FormField';
import RolePill from '@/components/ui/RolePill';
import { ToastNotice } from '@/components/ui/ToastNotification';
import { toApiError } from '@/lib/httpClient';
import { roomApi } from '../api/roomApi';

// ---------- Content & limits ----------

const MAX_TITLE_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 2000;

const SAFEGUARD_ITEMS = [
  {
    key: 'timedAndRandomized',
    icon: Clock,
    title: 'Timed exams and flexible question formats',
    description: 'Configure time limits, deadlines, and retake policies per exam in AI Quiz Studio.',
  },
  {
    key: 'telemetryEnabled',
    icon: Activity,
    title: 'Response-time, tab-switch, and fullscreen telemetry',
    description: 'Captures pacing and focus shifts automatically to give proctors review context.',
  },
  {
    key: 'microDefenseAndTriage',
    icon: ShieldCheck,
    title: 'Ungraded AI Concept Reflection & human proctor triage',
    description: 'Follows up on flagged answers conversationally without auto-penalizing.',
  },
];

const NEXT_STEPS = [
  {
    title: 'Create your private room',
    detail: 'Generates a unique 6-character code with you assigned as proctor.',
  },
  {
    title: 'Upload study materials & generate an exam',
    detail: 'Turn syllabus PDFs, slides, or notes into a grounded timed assessment.',
  },
  {
    title: 'Invite participants & review with context',
    detail: 'Share access when ready and triage flagged attempts fairly.',
  },
];

// ---------- Validation ----------

function validateRoomForm(title, description) {
  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();
  const fieldErrors = {};

  if (!trimmedTitle) {
    fieldErrors.title = 'Room title is required.';
  } else if (trimmedTitle.length > MAX_TITLE_LENGTH) {
    fieldErrors.title = `Room title must not exceed ${MAX_TITLE_LENGTH} characters.`;
  }

  if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
    fieldErrors.description = `Description must not exceed ${MAX_DESCRIPTION_LENGTH} characters.`;
  }

  return {
    trimmedTitle,
    trimmedDescription,
    fieldErrors,
    isValid: Object.keys(fieldErrors).length === 0,
  };
}

// ---------- Page sections ----------

function SafeguardsSection() {
  return (
    <section className="space-y-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Built-in exam safeguards</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Every room includes these safeguards automatically, with exam-level timing and retake
            rules configured in AI Quiz Studio.
          </p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-teal-700">
          Included
        </span>
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
        {SAFEGUARD_ITEMS.map(({ key, icon, title, description }) => (
          <div key={key} className="flex items-start gap-3 px-4 py-3">
            <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
              {createElement(icon, { className: 'h-4 w-4', 'aria-hidden': true })}
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-medium text-slate-900">{title}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
            </div>
          </div>
        ))}
      </div>

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Check className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
        <span>Signals surface attempts for human proctor review—never automatic penalties.</span>
      </p>
    </section>
  );
}

function CreateRoomAside() {
  return (
    <aside className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
          What happens next
        </p>
        <h2 className="mt-1 text-lg font-semibold text-slate-900">Your room, ready in minutes.</h2>

        <ol className="mt-4 space-y-4">
          {NEXT_STEPS.map((step, index) => (
            <li key={step.title} className="relative flex items-start gap-3">
              {index < NEXT_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-6 left-[11px] h-[calc(100%-4px)] w-px bg-slate-200"
                />
              )}
              <span className="relative z-10 mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-600 ring-4 ring-white">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{step.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wider text-teal-700 uppercase">
            Permission model
          </p>
          <h2 className="mt-1 text-base font-semibold text-slate-900">Built-in role separation</h2>
        </div>

        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <RolePill role="PROCTOR" />
              <span className="text-xs font-semibold text-slate-500">You (Room creator)</span>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Manage materials, publish timed exams, and review attempt signals.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <RolePill role="TEST_TAKER" />
              <span className="text-xs font-semibold text-slate-500">Standard invite</span>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Test takers join via your 6-character room code or direct invite URL. Sees only
              published exams and their own released results.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span>
            Integrity without assumptions: timing and focus data guide human review, never
            auto-deductions.
          </span>
        </div>
      </div>
    </aside>
  );
}

// ---------- Page ----------

export default function CreateRoomPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState(null);
  const descriptionRef = useRef(null);

  useEffect(() => {
    const textarea = descriptionRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    if (textarea.scrollHeight > 0) {
      textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 124), 300)}px`;
    }
  }, [description]);

  const createMutation = useMutation({
    mutationFn: (payload) => roomApi.createRoom(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['my-rooms'] });
      navigate(`/rooms/${created.id}`);
    },
    onError: (err) => setFormError(toApiError(err)),
  });

  const handleSubmit = (event) => {
    event.preventDefault();
    const { trimmedTitle, trimmedDescription, fieldErrors, isValid } = validateRoomForm(
      title,
      description
    );

    if (!isValid) {
      setFormError({
        message: 'Please fix the highlighted room details before continuing.',
        fieldErrors,
      });
      return;
    }

    setFormError(null);
    createMutation.mutate({
      title: trimmedTitle,
      description: trimmedDescription || null,
    });
  };

  return (
    <div className="w-full space-y-5">
      <ToastNotice
        message={formError?.fieldErrors ? null : formError?.message}
        type="error"
        triggerKey={formError?.message}
      />

      {/* Page header */}
      <div className="space-y-2">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 text-xs font-medium text-slate-500 no-underline hover:bg-white hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>All rooms</span>
        </Link>

        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Create a room</h1>
            <RolePill role="PROCTOR" />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Set up a private space for your exam. You become its proctor automatically, and
            standard join codes only grant test-taker access.
          </p>
        </div>
      </div>

      {/* Form + side guide */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          {formError?.message && formError?.fieldErrors && (
            <div
              role="alert"
              className="flex items-start gap-2.5 border-b border-red-200 bg-rose-50 px-6 py-3.5 text-sm font-medium text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
              <span>{formError.message}</span>
            </div>
          )}

          <div className="divide-y divide-slate-100">
            <section className="space-y-4 p-5 sm:p-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Room details</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Give your room a recognizable course or section name for participants.
                </p>
              </div>

              <FormField
                label="Room name"
                name="title"
                placeholder="e.g., Operating Systems — Section A"
                value={title}
                maxLength={MAX_TITLE_LENGTH}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (formError?.fieldErrors?.title) setFormError(null);
                }}
                error={formError?.fieldErrors?.title}
                required
              />

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label htmlFor="description" className="text-xs font-semibold text-slate-500">
                    Description (optional)
                  </label>
                  <span className="font-mono text-xs text-slate-400">
                    {description.length}/{MAX_DESCRIPTION_LENGTH}
                  </span>
                </div>
                <textarea
                  ref={descriptionRef}
                  id="description"
                  name="description"
                  rows={4}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  placeholder="Short overview of the course, syllabus, or assessment scope..."
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className={`min-h-[124px] max-h-[300px] w-full resize-y rounded-xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 ${
                    formError?.fieldErrors?.description
                      ? 'border-red-500 bg-rose-50/40 focus:border-red-500 focus:ring-rose-50'
                      : 'border-slate-200 focus:border-blue-600 focus:ring-blue-50'
                  }`}
                />
                {formError?.fieldErrors?.description && (
                  <p className="mt-1.5 text-xs font-semibold text-red-700">
                    {formError.fieldErrors.description}
                  </p>
                )}
              </div>
            </section>

            <SafeguardsSection />
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Private until you share the join code.</span>
            </p>

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
              <Link
                to="/dashboard"
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-900 no-underline hover:bg-slate-100"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>
                  {createMutation.isPending ? 'Creating room...' : 'Create room as proctor'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>

        <CreateRoomAside />
      </div>
    </div>
  );
}
