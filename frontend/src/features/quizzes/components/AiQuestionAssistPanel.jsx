import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { ToastNotice } from '@/components/ui/ToastNotification';
import MaterialPicker from '@/features/materials/components/MaterialPicker';
import { toApiError } from '@/lib/httpClient';
import { quizApi } from '../api/quizApi';

const DELIVERABLES = [
  {
    type: 'MULTIPLE_CHOICE',
    title: 'Multiple choice',
    description: 'Options A–D + answer key',
    accent: 'border-[#2563eb]/30 bg-[#eff6ff]/60 text-[#1e3a8a]',
    buttonClass: 'bg-[#2563eb] hover:bg-[#1e3a8a]',
  },
  {
    type: 'IDENTIFICATION',
    title: 'Identification',
    description: 'Prompt + accepted answers',
    accent: 'border-[#0d9488]/30 bg-[#ecfdf5]/60 text-[#0f766e]',
    buttonClass: 'bg-[#0d9488] hover:bg-[#0f766e]',
  },
  {
    type: 'ESSAY',
    title: 'Essay',
    description: 'Open prompt + grading rubric',
    accent: 'border-[#7c3aed]/30 bg-[#f5f3ff]/60 text-[#5b21b6]',
    buttonClass: 'bg-[#7c3aed] hover:bg-[#6d28d9]',
  },
];

export default function AiQuestionAssistPanel({
  roomId,
  materials = [],
  selectedMaterialIds = [],
  onChangeSelectedMaterials,
  difficulty = 'MEDIUM',
  onQuestionsGenerated,
  onGoToMaterials,
}) {
  const [counts, setCounts] = useState({
    MULTIPLE_CHOICE: 5,
    IDENTIFICATION: 3,
    ESSAY: 2,
  });
  const [activeType, setActiveType] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const selectedCount = selectedMaterialIds.length;

  const draftMutation = useMutation({
    mutationFn: ({ questionType, questionCount }) =>
      quizApi.draftRoomQuestions(roomId, {
        materialIds: selectedMaterialIds.slice(0, 3),
        questionType,
        questionCount: Math.min(15, Math.max(1, Number(questionCount) || 3)),
        difficulty,
      }),
    onMutate: ({ questionType }) => {
      setActiveType(questionType);
      setErrorMessage(null);
      setStatusMessage(null);
    },
    onSuccess: (draft, variables) => {
      const generatedCount = draft?.questions?.length || 0;
      const typeLabel =
        variables.questionType === 'IDENTIFICATION'
          ? 'Identification'
          : variables.questionType === 'ESSAY'
            ? 'Essay'
            : 'Multiple choice';
      setStatusMessage(
        `Added ${generatedCount} AI ${typeLabel} question${generatedCount === 1 ? '' : 's'} from ${selectedMaterialIds.length} material${selectedMaterialIds.length === 1 ? '' : 's'}.`
      );
      onQuestionsGenerated?.(draft);
    },
    onError: (err) => {
      setErrorMessage(toApiError(err).message);
    },
    onSettled: () => {
      setActiveType(null);
    },
  });

  return (
    <div className="space-y-4 rounded-[14px] border border-[#2563eb]/20 bg-gradient-to-br from-[#eff6ff]/65 to-white p-4">
      <ToastNotice message={statusMessage} type="success" triggerKey={statusMessage} />
      <ToastNotice message={errorMessage} type="error" triggerKey={errorMessage} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-[8px] bg-[#2563eb] text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <div>
            <p className="text-[14px] font-semibold text-[#142543]">
              AI Question Generator · Up to 3 materials
            </p>
            <p className="text-[12px] text-[#64748b]">
              Reads PDFs, slides, diagrams, and text files directly ({difficulty} difficulty).
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] ring-1 ring-[#e2e8f0]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#0d9488]" />
          AI verifies grounding on publish
        </span>
      </div>

      {/* Scalable Searchable Material Picker (Max 3) */}
      <MaterialPicker
        materials={materials}
        selectedIds={selectedMaterialIds}
        onChangeSelectedIds={onChangeSelectedMaterials}
        maxSelection={3}
        label="Room materials"
        emptyMessage="Upload a PDF, TXT, PNG, or JPG in Materials to attach files or generate AI questions."
        onGoToMaterials={onGoToMaterials}
      />

      {/* 3 Dedicated Deliverable Generators: Multiple Choice, Identification, Essay */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {DELIVERABLES.map((item) => {
          const isRunning = draftMutation.isPending && activeType === item.type;
          return (
            <div
              key={item.type}
              className={`flex flex-col justify-between gap-3 rounded-[12px] border p-3.5 ${item.accent}`}
            >
              <div>
                <p className="text-[13px] font-bold">{item.title}</p>
                <p className="text-[11px] opacity-80">{item.description}</p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={15}
                  aria-label={`${item.title} count`}
                  value={counts[item.type]}
                  onChange={(event) =>
                    setCounts((prev) => ({ ...prev, [item.type]: event.target.value }))
                  }
                  className="w-16 rounded-[8px] border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#142543] outline-none focus:border-[#2563eb]"
                />
                <button
                  type="button"
                  disabled={draftMutation.isPending || selectedCount === 0}
                  onClick={() =>
                    draftMutation.mutate({
                      questionType: item.type,
                      questionCount: counts[item.type],
                    })
                  }
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${item.buttonClass}`}
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
}
