import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Check,
  CheckSquare,
  Copy,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import { materialApi } from '@/features/materials/api/materialApi';
import MaterialPicker from '@/features/materials/components/MaterialPicker';
import { toApiError } from '@/lib/httpClient';

const STYLE_OPTIONS = [
  { id: 'EXAM_PREP', label: 'Exam prep', hint: 'Key terms, pitfalls & self-checks' },
  { id: 'CONCISE', label: 'Concise', hint: 'Fast high-yield summary' },
  { id: 'DETAILED', label: 'Deep dive', hint: 'Thorough explanations & examples' },
];

const AI_EDIT_PRESETS = [
  'Simplify explanations for faster review',
  'Add 3 more self-check questions',
  'Expand key concepts with concrete examples',
];

function formatStyleLabel(styleId) {
  return STYLE_OPTIONS.find((opt) => opt.id === styleId)?.label || 'Exam prep';
}

function formatSavedDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatStudyGuidePlainText(guide) {
  if (!guide) return '';
  const lines = [guide.title || 'Study Guide', ''];
  if (guide.overview) {
    lines.push('OVERVIEW', guide.overview, '');
  }
  if (guide.keyConcepts?.length) {
    lines.push('KEY CONCEPTS');
    guide.keyConcepts.forEach((c) => lines.push(`- ${c.term}: ${c.explanation}`));
    lines.push('');
  }
  if (guide.studyChecklist?.length) {
    lines.push('REVIEW CHECKLIST');
    guide.studyChecklist.forEach((item) => lines.push(`[ ] ${item}`));
    lines.push('');
  }
  if (guide.practicePrompts?.length) {
    lines.push('SELF-CHECK QUESTIONS');
    guide.practicePrompts.forEach((p, idx) => {
      lines.push(`${idx + 1}. ${p.question}`);
      if (p.answer) lines.push(`   Answer: ${p.answer}`);
    });
  }
  return lines.join('\n').trim();
}

const CHECKLIST_STORAGE_PREFIX = 'tarsiq.study-guide-checklist';

function getChecklistStorageKey(roomId, guideId) {
  if (!guideId) return null;
  return `${CHECKLIST_STORAGE_PREFIX}.${roomId ?? 'room'}.${guideId}`;
}

function readPersistedChecklist(roomId, guideId) {
  const key = getChecklistStorageKey(roomId, guideId);
  if (!key || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistedChecklist(roomId, guideId, value) {
  const key = getChecklistStorageKey(roomId, guideId);
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota / private-mode errors
  }
}

export default function TestTakerOptionalPracticeTab({ room, materials = [] }) {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState(null);
  const [focusTopic, setFocusTopic] = useState('');
  const [style, setStyle] = useState('EXAM_PREP');
  const [activeGuideId, setActiveGuideId] = useState(null);
  const [localFallbackGuide, setLocalFallbackGuide] = useState(null);
  const [editInstruction, setEditInstruction] = useState('');
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [checkedItems, setCheckedItems] = useState({});
  const [revealedPrompts, setRevealedPrompts] = useState({});
  const [shownHints, setShownHints] = useState({});
  const [copied, setCopied] = useState(false);

  const usableMaterials = useMemo(
    () => (materials || []).filter((m) => Number(m.extractedTextLength || 0) > 0 || m.status === 'COMPLETED'),
    [materials]
  );

  const activeMaterialIds = useMemo(() => {
    if (selectedIds !== null) return selectedIds;
    return usableMaterials.map((m) => m.id);
  }, [selectedIds, usableMaterials]);

  const savedGuidesQuery = useQuery({
    queryKey: ['room-study-guides', room?.id],
    queryFn: () => materialApi.getStudyGuides(room.id),
    enabled: Boolean(room?.id),
    retry: false,
  });

  const savedGuides = useMemo(
    () => (Array.isArray(savedGuidesQuery.data) ? savedGuidesQuery.data : []),
    [savedGuidesQuery.data]
  );

  const activeGuide = useMemo(() => {
    if (activeGuideId != null) {
      const found = savedGuides.find((g) => g.id === activeGuideId);
      if (found) return found;
    }
    if (localFallbackGuide) return localFallbackGuide;
    return savedGuides[0] || null;
  }, [activeGuideId, savedGuides, localFallbackGuide]);

  useEffect(() => {
    setCheckedItems(readPersistedChecklist(room?.id, activeGuide?.id));
  }, [room?.id, activeGuide?.id]);

  const resetReaderUiState = () => {
    setRevealedPrompts({});
    setShownHints({});
    setCopied(false);
    setEditInstruction('');
  };

  const generateMutation = useMutation({
    mutationFn: () =>
      materialApi.generateStudyGuide(room.id, {
        materialIds: activeMaterialIds,
        focusTopic: focusTopic.trim() || null,
        style,
      }),
    onSuccess: (created) => {
      if (created?.id != null) {
        queryClient.setQueryData(['room-study-guides', room?.id], (prev) => {
          const list = Array.isArray(prev) ? prev.filter((item) => item.id !== created.id) : [];
          return [created, ...list];
        });
        setActiveGuideId(created.id);
        setLocalFallbackGuide(null);
      } else {
        setLocalFallbackGuide(created);
      }
      setFocusTopic('');
      resetReaderUiState();
    },
  });

  const aiEditMutation = useMutation({
    mutationFn: ({ guideId, instruction }) =>
      materialApi.editStudyGuideWithAi(guideId, instruction),
    onSuccess: (updated) => {
      if (updated?.id != null) {
        queryClient.setQueryData(['room-study-guides', room?.id], (prev) => {
          const list = Array.isArray(prev) ? prev.filter((item) => item.id !== updated.id) : [];
          return [updated, ...list];
        });
        setActiveGuideId(updated.id);
      } else {
        setLocalFallbackGuide(updated);
      }
      setEditInstruction('');
      setRevealedPrompts({});
      setShownHints({});
      setCopied(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (guideId) => materialApi.deleteStudyGuide(guideId),
    onSuccess: (_, deletedId) => {
      setArmedDeleteId(null);
      queryClient.setQueryData(['room-study-guides', room?.id], (prev) => {
        const next = Array.isArray(prev) ? prev.filter((item) => item.id !== deletedId) : [];
        if (activeGuideId === deletedId) {
          setActiveGuideId(next[0]?.id ?? null);
        }
        return next;
      });
      if (localFallbackGuide?.id === deletedId) {
        setLocalFallbackGuide(null);
      }
    },
  });

  const handleDeleteClick = (event, guideId) => {
    event?.stopPropagation();
    if (deleteMutation.isPending) return;
    if (armedDeleteId === guideId) {
      deleteMutation.mutate(guideId);
    } else {
      setArmedDeleteId(guideId);
    }
  };

  const handleSelectGuide = (guide) => {
    setActiveGuideId(guide.id);
    setLocalFallbackGuide(null);
    setArmedDeleteId(null);
    resetReaderUiState();
  };

  const handleApplyAiEdit = (event) => {
    event?.preventDefault();
    const trimmed = editInstruction.trim();
    if (!trimmed || !activeGuide?.id || aiEditMutation.isPending) return;
    aiEditMutation.mutate({ guideId: activeGuide.id, instruction: trimmed });
  };

  const handleCopyGuide = async () => {
    if (!activeGuide || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(formatStudyGuidePlainText(activeGuide));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const errorMessage = generateMutation.isError
    ? toApiError(generateMutation.error).message
    : aiEditMutation.isError
      ? toApiError(aiEditMutation.error).message
      : deleteMutation.isError
        ? toApiError(deleteMutation.error).message
        : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold tracking-wider text-[#2563eb] uppercase">
            Practice studio · {room?.title}
          </p>
          <h1 className="mt-1 text-[26px] leading-[1.2] font-bold tracking-tight text-[#142543] sm:text-[30px]">
            AI Study Guide
          </h1>
        </div>
        <span className="text-[12px] text-[#64748b]">
          Saved automatically · Self-study only
        </span>
      </div>

      {usableMaterials.length === 0 && savedGuides.length === 0 ? (
        <EmptyState
          title="No study materials yet"
          message="Once your proctor uploads lecture notes or PDFs to this room, you can generate and save AI study guides here."
        />
      ) : (
        <div className="space-y-6">
          {/* Minimalistic Generator Bar */}
          {usableMaterials.length > 0 ? (
            <section className="space-y-3 rounded-[16px] border border-[#e2e8f0] bg-white p-4 shadow-[var(--shadow-soft-card)] sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <label htmlFor="study-guide-focus" className="sr-only">
                    Focus topic (optional)
                  </label>
                  <input
                    id="study-guide-focus"
                    type="text"
                    maxLength={200}
                    value={focusTopic}
                    onChange={(event) => setFocusTopic(event.target.value)}
                    placeholder="Optional focus topic (e.g., Deadlock prevention, CPU scheduling)..."
                    className="w-full rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2 text-[14px] text-[#142543] outline-none placeholder:text-[#94a3b8] focus:border-[#2563eb] focus:bg-white focus:ring-2 focus:ring-[#eff6ff]"
                  />
                </div>

                <div
                  className="inline-flex rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-0.5"
                  role="group"
                  aria-label="Study guide style"
                >
                  {STYLE_OPTIONS.map((opt) => {
                    const active = style === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStyle(opt.id)}
                        title={opt.hint}
                        className={`cursor-pointer rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition ${
                          active
                            ? 'bg-[#2563eb] text-white shadow-2xs'
                            : 'text-[#475569] hover:text-[#142543]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={generateMutation.isPending || activeMaterialIds.length === 0}
                  onClick={() => generateMutation.mutate()}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#2563eb] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generateMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate study guide
                    </>
                  )}
                </button>
              </div>

              <div className="border-t border-[#f1f5f9] pt-2.5">
                <MaterialPicker
                  materials={usableMaterials}
                  selectedIds={activeMaterialIds}
                  onChangeSelectedIds={setSelectedIds}
                  label="Study materials"
                  emptyMessage="No study materials uploaded in this room yet."
                />
              </div>
              <p className="text-[12px] text-[#64748b]">
                For self-study only — never graded and never affects your room score.
              </p>
            </section>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[#dc2626]/30 bg-[#fef2f2] px-4 py-3 text-[13px] font-medium text-[#dc2626]"
            >
              {errorMessage}
            </div>
          ) : null}

          {/* Saved Study Guides List */}
          {savedGuides.length > 0 ? (
            <section className="space-y-2.5" aria-label="Saved study guides">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-bold tracking-wider text-[#64748b] uppercase">
                  Saved study guides ({savedGuides.length})
                </h2>
              </div>
              <div className="space-y-2">
                {savedGuides.map((item) => {
                  const isSelected = activeGuide?.id === item.id;
                  const isArmed = armedDeleteId === item.id;
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectGuide(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleSelectGuide(item);
                        }
                      }}
                      className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-[14px] border px-4 py-3 transition ${
                        isSelected
                          ? 'border-[#2563eb] bg-[#eff6ff]/60'
                          : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1] hover:bg-[#f8fafc]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[14px] font-semibold text-[#142543]">
                            {item.title}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#2563eb] ring-1 ring-[#2563eb]/20">
                            {formatStyleLabel(item.style)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#64748b]">
                          {(item.sourceMaterials || []).length} source
                          {(item.sourceMaterials || []).length === 1 ? '' : 's'}
                          {item.updatedAt || item.generatedAt
                            ? ` · Updated ${formatSavedDate(item.updatedAt || item.generatedAt)}`
                            : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        aria-label={
                          isArmed
                            ? `Confirm permanent delete for ${item.title}`
                            : `Delete study guide ${item.title}`
                        }
                        onClick={(event) => handleDeleteClick(event, item.id)}
                        disabled={deleteMutation.isPending}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold transition ${
                          isArmed
                            ? 'border-[#dc2626] bg-[#dc2626] text-white hover:bg-[#b91c1c]'
                            : 'border-[#e2e8f0] bg-white text-[#64748b] hover:border-[#fca5a5] hover:bg-[#fef2f2] hover:text-[#dc2626]'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {isArmed ? 'Click again to delete' : 'Delete'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Active Study Guide Output + AI Edit Bar */}
          {activeGuide ? (
            <article className="space-y-6 rounded-[18px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)] sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2e8f0] pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563eb]">
                      <BookOpen className="h-3 w-3" />
                      {formatStyleLabel(activeGuide.style)}
                    </span>
                    {(activeGuide.sourceMaterials || []).map((name) => (
                      <span
                        key={name}
                        className="rounded-md bg-[#f8fafc] px-2 py-0.5 text-[11px] font-medium text-[#64748b]"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                  <h2 className="text-[22px] font-bold tracking-tight text-[#142543]">
                    {activeGuide.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyGuide}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#142543] transition hover:bg-[#f8fafc]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4 text-[#0d9488]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 text-[#64748b]" />
                        Copy guide
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Inline AI Edit Bar */}
              {activeGuide.id != null ? (
                <form
                  onSubmit={handleApplyAiEdit}
                  className="space-y-2.5 rounded-[14px] border border-[#2563eb]/20 bg-[#f8fafc] p-3.5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Wand2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#2563eb]" />
                      <input
                        type="text"
                        aria-label="Edit study guide with AI"
                        maxLength={600}
                        value={editInstruction}
                        onChange={(event) => setEditInstruction(event.target.value)}
                        placeholder="Ask AI to edit this guide (e.g., simplify overview, add 3 questions on paging)..."
                        className="w-full rounded-[10px] border border-[#e2e8f0] bg-white py-2 pr-3 pl-9 text-[13px] text-[#142543] outline-none placeholder:text-[#94a3b8] focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={aiEditMutation.isPending || !editInstruction.trim()}
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#142543] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {aiEditMutation.isPending ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Updating...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Apply AI edit
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {AI_EDIT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setEditInstruction(preset)}
                        className="cursor-pointer rounded-full border border-[#e2e8f0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] transition hover:border-[#2563eb]/40 hover:text-[#2563eb]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </form>
              ) : null}

              {/* Overview */}
              {activeGuide.overview ? (
                <section className="space-y-2">
                  <h3 className="text-[14px] font-bold tracking-wider text-[#64748b] uppercase">
                    Overview
                  </h3>
                  <p className="text-[15px] leading-[1.65] text-[#334155]">
                    {activeGuide.overview}
                  </p>
                </section>
              ) : null}

              {/* Key Concepts */}
              {(activeGuide.keyConcepts || []).length > 0 ? (
                <section className="space-y-3">
                  <h3 className="text-[14px] font-bold tracking-wider text-[#64748b] uppercase">
                    Key concepts
                  </h3>
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {activeGuide.keyConcepts.map((concept, idx) => (
                      <div
                        key={`${concept.term}-${idx}`}
                        className="rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4"
                      >
                        <h4 className="text-[15px] font-semibold text-[#142543]">
                          {concept.term}
                        </h4>
                        <p className="mt-1 text-[13px] leading-[1.55] text-[#475569]">
                          {concept.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Interactive Review Checklist */}
              {(activeGuide.studyChecklist || []).length > 0 ? (
                <section className="space-y-3">
                  <h3 className="text-[14px] font-bold tracking-wider text-[#64748b] uppercase">
                    Review checklist
                  </h3>
                  <div className="space-y-2">
                    {activeGuide.studyChecklist.map((item, idx) => {
                      const done = Boolean(checkedItems[idx]);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setCheckedItems((prev) => {
                              const next = { ...prev, [idx]: !prev[idx] };
                              writePersistedChecklist(room?.id, activeGuide?.id, next);
                              return next;
                            })
                          }
                          className={`flex w-full cursor-pointer items-start gap-3 rounded-[12px] border px-4 py-3 text-left text-[14px] transition ${
                            done
                              ? 'border-[#0d9488]/30 bg-[#ecfdf5]/60 text-[#0f766e] line-through'
                              : 'border-[#e2e8f0] bg-white text-[#142543] hover:bg-[#f8fafc]'
                          }`}
                        >
                          {done ? (
                            <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#0d9488]" />
                          ) : (
                            <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#94a3b8]" />
                          )}
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {/* Self-Check Questions */}
              {(activeGuide.practicePrompts || []).length > 0 ? (
                <section className="space-y-3">
                  <h3 className="text-[14px] font-bold tracking-wider text-[#64748b] uppercase">
                    Self-check questions
                  </h3>
                  <div className="space-y-3">
                    {activeGuide.practicePrompts.map((prompt, idx) => {
                      const revealed = Boolean(revealedPrompts[idx]);
                      const hintVisible = Boolean(shownHints[idx]);
                      return (
                        <div
                          key={idx}
                          className="space-y-3 rounded-[14px] border border-[#e2e8f0] bg-white p-4"
                        >
                          <p className="text-[14px] font-semibold text-[#142543]">
                            {idx + 1}. {prompt.question}
                          </p>

                          {hintVisible && prompt.hint ? (
                            <p className="rounded-[10px] bg-[#fffbeb] px-3.5 py-2 text-[13px] text-[#92400e]">
                              <strong>Hint:</strong> {prompt.hint}
                            </p>
                          ) : null}

                          {revealed ? (
                            <div className="rounded-[10px] border border-[#0d9488]/25 bg-[#ecfdf5]/60 px-3.5 py-2.5 text-[13px] leading-[1.55] text-[#142543]">
                              <strong className="text-[#0f766e]">Answer:</strong> {prompt.answer}
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center gap-2">
                            {prompt.hint ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setShownHints((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1.5 text-[12px] font-semibold text-[#475569] transition hover:bg-white"
                              >
                                <Lightbulb className="h-3.5 w-3.5 text-[#d97706]" />
                                {hintVisible ? 'Hide hint' : 'Show hint'}
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPrompts((prev) => ({ ...prev, [idx]: !prev[idx] }))
                              }
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#2563eb]/35 bg-[#eff6ff] px-3 py-1.5 text-[12px] font-semibold text-[#2563eb] transition hover:bg-[#dbeafe]"
                            >
                              {revealed ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" />
                                  Hide answer
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  Reveal answer
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}
            </article>
          ) : null}
        </div>
      )}
    </div>
  );
}
