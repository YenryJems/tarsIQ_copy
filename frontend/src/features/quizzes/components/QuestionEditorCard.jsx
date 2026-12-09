import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Copy, Plus, Trash2, X } from 'lucide-react';
import FormField from '@/components/ui/FormField';

const QUESTION_TYPE_OPTIONS = [
  { value: 'MULTIPLE_CHOICE', label: 'Multiple choice' },
  { value: 'IDENTIFICATION', label: 'Identification' },
  { value: 'ESSAY', label: 'Essay (Proctor-checked)' },
];

export default function QuestionEditorCard({
  question,
  index,
  totalQuestions,
  fieldErrors,
  onChangeField,
  onRemove,
  onDuplicate,
  onMoveUp,
  onMoveDown,
}) {
  const questionType = question.questionType || 'MULTIPLE_CHOICE';
  const acceptedAnswers =
    Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0
      ? question.acceptedAnswers
      : [''];

  const handleAcceptedAnswerChange = (ansIndex, value) => {
    const next = acceptedAnswers.map((item, idx) => (idx === ansIndex ? value : item));
    onChangeField(index, 'acceptedAnswers', next);
  };

  const handleAddAcceptedAnswer = () => {
    onChangeField(index, 'acceptedAnswers', [...acceptedAnswers, '']);
  };

  const handleRemoveAcceptedAnswer = (ansIndex) => {
    if (acceptedAnswers.length <= 1) return;
    onChangeField(
      index,
      'acceptedAnswers',
      acceptedAnswers.filter((_, idx) => idx !== ansIndex)
    );
  };

  return (
    <article className="space-y-4 rounded-[16px] border border-[#e2e8f0] bg-white p-6 shadow-[var(--shadow-soft-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[14px] font-semibold text-[#142543]">
            Question {index + 1}
          </span>
          <label htmlFor={`q-${index}-questionType`} className="sr-only">
            Question {index + 1} type
          </label>
          <select
            id={`q-${index}-questionType`}
            aria-label={`Question ${index + 1} type`}
            value={questionType}
            onChange={(event) => onChangeField(index, 'questionType', event.target.value)}
            className="rounded-[10px] border border-[#2563eb]/30 bg-[#eff6ff] px-3 py-1 text-[12px] font-semibold text-[#2563eb] outline-none focus:border-[#2563eb]"
          >
            {QUESTION_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {question.groundingStatus === 'GROUNDED' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[11px] font-semibold text-[#0f766e]">
              <CheckCircle2 className="h-3 w-3" />
              Grounded
            </span>
          ) : question.groundingStatus === 'UNGROUNDED' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#fef2f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#dc2626]">
              <AlertTriangle className="h-3 w-3" />
              Not in materials
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onMoveUp ? (
            <button
              type="button"
              disabled={index === 0}
              aria-label={`Move question ${index + 1} up`}
              title="Move up"
              onClick={() => onMoveUp(index)}
              className="inline-flex items-center rounded-[10px] border border-[#e2e8f0] bg-white p-1.5 text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {onMoveDown ? (
            <button
              type="button"
              disabled={index >= totalQuestions - 1}
              aria-label={`Move question ${index + 1} down`}
              title="Move down"
              onClick={() => onMoveDown(index)}
              className="inline-flex items-center rounded-[10px] border border-[#e2e8f0] bg-white p-1.5 text-[#64748b] transition hover:bg-[#f8fafc] hover:text-[#142543] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {onDuplicate ? (
            <button
              type="button"
              onClick={() => onDuplicate(index)}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#2563eb] transition hover:bg-[#eff6ff]"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>
          ) : null}
          <button
            type="button"
            disabled={totalQuestions <= 1}
            onClick={() => onRemove(index)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#b91c1c] transition hover:bg-[#fff1f2] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove question
          </button>
        </div>
      </div>

      {question.groundingStatus === 'UNGROUNDED' && question.groundingNote ? (
        <div className="rounded-[10px] border border-[#dc2626]/25 bg-[#fef2f2] px-3.5 py-2 text-[12px] text-[#991b1b]">
          <strong>AI Grounding Audit:</strong> {question.groundingNote}
        </div>
      ) : question.groundingStatus === 'GROUNDED' && question.groundingNote ? (
        <p className="text-[12px] text-[#0f766e]">
          <strong>Grounded:</strong> {question.groundingNote}
        </p>
      ) : null}

      <div>
        <label
          htmlFor={`q-${index}-questionText`}
          className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
        >
          Question text <span className="text-[#ef4444]">*</span>
        </label>
        <textarea
          id={`q-${index}-questionText`}
          rows={2}
          value={question.questionText}
          placeholder={
            questionType === 'ESSAY'
              ? 'Write the essay prompt students should answer...'
              : questionType === 'IDENTIFICATION'
                ? 'Write the identification question or definition...'
                : 'Write the multiple-choice question...'
          }
          onChange={(event) => onChangeField(index, 'questionText', event.target.value)}
          className={`w-full rounded-[12px] border bg-white px-3.5 py-2.5 text-[14px] text-[#142543] transition outline-none focus:ring-2 ${
            fieldErrors[`questions[${index}].questionText`]
              ? 'border-[#ef4444] focus:border-[#ef4444] focus:ring-[#fff1f2]'
              : 'border-[#e2e8f0] focus:border-[#2563eb] focus:ring-[#eff6ff]'
          }`}
        />
        {fieldErrors[`questions[${index}].questionText`] ? (
          <p className="mt-1 text-[12px] font-semibold text-[#b91c1c]">
            {fieldErrors[`questions[${index}].questionText`]}
          </p>
        ) : null}
      </div>

      {/* Type-specific answer configuration */}
      {questionType === 'MULTIPLE_CHOICE' ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {['A', 'B', 'C', 'D'].map((optKey) => {
              const fieldName = `option${optKey}`;
              return (
                <FormField
                  key={optKey}
                  label={`Option ${optKey}`}
                  name={`q-${index}-${fieldName}`}
                  required
                  value={question[fieldName] ?? ''}
                  onChange={(event) => onChangeField(index, fieldName, event.target.value)}
                  error={fieldErrors[`questions[${index}].${fieldName}`]}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField
              select
              label="Correct option"
              name={`q-${index}-correctOption`}
              value={question.correctOption || 'A'}
              onChange={(event) => onChangeField(index, 'correctOption', event.target.value)}
              error={fieldErrors[`questions[${index}].correctOption`]}
            >
              <option value="A">Option A</option>
              <option value="B">Option B</option>
              <option value="C">Option C</option>
              <option value="D">Option D</option>
            </FormField>

            <FormField
              select
              label="Question difficulty"
              name={`q-${index}-difficulty`}
              value={question.difficulty}
              onChange={(event) => onChangeField(index, 'difficulty', event.target.value)}
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </FormField>

            <FormField
              label="Expected time (seconds)"
              name={`q-${index}-expectedTimeSeconds`}
              type="number"
              min={5}
              max={1200}
              required
              value={question.expectedTimeSeconds}
              onChange={(event) => onChangeField(index, 'expectedTimeSeconds', event.target.value)}
              error={fieldErrors[`questions[${index}].expectedTimeSeconds`]}
              helperText="5 to 1200 seconds"
            />
          </div>
        </>
      ) : questionType === 'IDENTIFICATION' ? (
        <>
          <div className="space-y-3 rounded-[14px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-[#142543]">
                  Accepted answers <span className="text-[#ef4444]">*</span>
                </p>
                <p className="text-[12px] text-[#64748b]">
                  Add every valid spelling, abbreviation, or phrasing variant that should be marked correct.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAcceptedAnswer}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#2563eb]/40 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#2563eb] transition hover:bg-[#eff6ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add accepted answer
              </button>
            </div>

            <div className="space-y-2">
              {acceptedAnswers.map((ans, ansIndex) => (
                <div key={ansIndex} className="flex items-center gap-2">
                  <span className="w-16 shrink-0 text-[12px] font-semibold text-[#64748b]">
                    Case {ansIndex + 1}
                  </span>
                  <input
                    id={`q-${index}-acceptedAnswer-${ansIndex}`}
                    aria-label={`Question ${index + 1} accepted answer ${ansIndex + 1}`}
                    type="text"
                    value={ans}
                    placeholder={
                      ansIndex === 0
                        ? 'e.g., Central Processing Unit'
                        : 'e.g., CPU or alternate accepted answer'
                    }
                    onChange={(event) => handleAcceptedAnswerChange(ansIndex, event.target.value)}
                    className={`w-full rounded-[10px] border bg-white px-3 py-2 text-[14px] text-[#142543] outline-none focus:ring-2 ${
                      fieldErrors[`questions[${index}].acceptedAnswers`]
                        ? 'border-[#ef4444] focus:border-[#ef4444] focus:ring-[#fff1f2]'
                        : 'border-[#e2e8f0] focus:border-[#2563eb] focus:ring-[#eff6ff]'
                    }`}
                  />
                  {acceptedAnswers.length > 1 ? (
                    <button
                      type="button"
                      aria-label={`Remove accepted answer ${ansIndex + 1}`}
                      onClick={() => handleRemoveAcceptedAnswer(ansIndex)}
                      className="inline-flex cursor-pointer items-center rounded-[10px] border border-[#e2e8f0] bg-white p-2 text-[#64748b] transition hover:bg-[#fff1f2] hover:text-[#b91c1c]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            {fieldErrors[`questions[${index}].acceptedAnswers`] ? (
              <p className="text-[12px] font-semibold text-[#b91c1c]">
                {fieldErrors[`questions[${index}].acceptedAnswers`]}
              </p>
            ) : null}

            <label className="flex cursor-pointer items-center gap-2 pt-1 text-[13px] font-medium text-[#142543]">
              <input
                type="checkbox"
                checked={Boolean(question.caseSensitive)}
                onChange={(event) => onChangeField(index, 'caseSensitive', event.target.checked)}
                className="h-4 w-4 rounded border-[#cbd5e1] text-[#2563eb]"
              />
              <span>
                Case-sensitive matching{' '}
                <span className="font-normal text-[#64748b]">
                  (leave unchecked to accept any capitalization of your listed answers)
                </span>
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              select
              label="Question difficulty"
              name={`q-${index}-difficulty`}
              value={question.difficulty}
              onChange={(event) => onChangeField(index, 'difficulty', event.target.value)}
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </FormField>

            <FormField
              label="Expected time (seconds)"
              name={`q-${index}-expectedTimeSeconds`}
              type="number"
              min={5}
              max={1200}
              required
              value={question.expectedTimeSeconds}
              onChange={(event) => onChangeField(index, 'expectedTimeSeconds', event.target.value)}
              error={fieldErrors[`questions[${index}].expectedTimeSeconds`]}
              helperText="5 to 1200 seconds"
            />
          </div>
        </>
      ) : (
        /* ESSAY */
        <>
          <div className="space-y-3 rounded-[14px] border border-[#0d9488]/25 bg-[#ecfdf5]/50 p-4">
            <p className="text-[13px] font-semibold text-[#0f766e]">
              Proctor-checked essay question
            </p>
            <p className="text-[12px] leading-[1.5] text-[#64748b]">
              Students write an open-ended essay response in locked exam mode. You will review and
              grade each student&apos;s answer directly in <strong>Results &amp; review</strong>.
            </p>
            <div>
              <label
                htmlFor={`q-${index}-referenceAnswer`}
                className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
              >
                Grading rubric / key points (optional · proctor only)
              </label>
              <textarea
                id={`q-${index}-referenceAnswer`}
                rows={2}
                value={question.referenceAnswer ?? ''}
                placeholder="Key concepts or rubric criteria to look for while grading (hidden from test takers)"
                onChange={(event) => onChangeField(index, 'referenceAnswer', event.target.value)}
                className="w-full rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] text-[#142543] transition outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              select
              label="Question difficulty"
              name={`q-${index}-difficulty`}
              value={question.difficulty}
              onChange={(event) => onChangeField(index, 'difficulty', event.target.value)}
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </FormField>

            <FormField
              label="Expected time (seconds)"
              name={`q-${index}-expectedTimeSeconds`}
              type="number"
              min={5}
              max={1200}
              required
              value={question.expectedTimeSeconds}
              onChange={(event) => onChangeField(index, 'expectedTimeSeconds', event.target.value)}
              error={fieldErrors[`questions[${index}].expectedTimeSeconds`]}
              helperText="5 to 1200 seconds (e.g. 120s for short essays)"
            />
          </div>
        </>
      )}

      <div>
        <label
          htmlFor={`q-${index}-explanation`}
          className="mb-1.5 block text-[12px] leading-[1.45] font-semibold text-[#64748b]"
        >
          Explanation (proctor &amp; post-review only)
        </label>
        <textarea
          id={`q-${index}-explanation`}
          rows={2}
          value={question.explanation}
          onChange={(event) => onChangeField(index, 'explanation', event.target.value)}
          className="w-full rounded-[12px] border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[14px] text-[#142543] transition outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#eff6ff]"
        />
      </div>
    </article>
  );
}
