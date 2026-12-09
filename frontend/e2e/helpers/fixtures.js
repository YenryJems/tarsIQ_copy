const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let counters = {
  user: 1,
  room: 1,
  member: 1,
  material: 1,
  quiz: 1,
  question: 1,
  attempt: 1,
  answer: 1,
  microDefense: 1,
};

export function resetFixtureIds() {
  counters = {
    user: 1,
    room: 1,
    member: 1,
    material: 1,
    quiz: 1,
    question: 1,
    attempt: 1,
    answer: 1,
    microDefense: 1,
  };
}

function nextId(key) {
  const id = counters[key];
  counters[key] += 1;
  return id;
}

function deterministicJoinCode(seedNumber) {
  let code = '';
  let value = Math.max(1, seedNumber) * 7919 + 104729;
  for (let index = 0; index < 6; index += 1) {
    code += JOIN_CODE_ALPHABET[value % JOIN_CODE_ALPHABET.length];
    value = Math.floor(value / 7) + index * 13 + 31;
  }
  return code;
}

function clampExpectedSeconds(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 30;
  return Math.min(600, Math.max(5, Math.round(numeric)));
}

export function makeUser(overrides = {}) {
  const id = overrides.id ?? nextId('user');
  return {
    id,
    firstName: overrides.firstName ?? `User${id}`,
    lastName: overrides.lastName ?? 'Tester',
    email: overrides.email ?? `user${id}@tarsiq.test`,
    password: overrides.password ?? 'Password123!',
    role: overrides.role ?? 'USER',
    emailVerified: overrides.emailVerified ?? true,
  };
}

export function makeRoom(overrides = {}) {
  const id = overrides.id ?? nextId('room');
  const members = Array.isArray(overrides.members) ? overrides.members : [];
  return {
    id,
    title: overrides.title ?? `Sample Room ${id}`,
    description:
      overrides.description !== undefined
        ? overrides.description
        : `Assessment workspace for room ${id}.`,
    joinCode: overrides.joinCode ?? deterministicJoinCode(id),
    proctorId: overrides.proctorId ?? 1,
    proctorName: overrides.proctorName ?? 'Alex Rivera',
    myRole: overrides.myRole ?? 'PROCTOR',
    memberCount: overrides.memberCount ?? members.length,
    createdAt: overrides.createdAt ?? '2026-10-01T08:00:00.000Z',
    members,
  };
}

export function makeMaterial(overrides = {}) {
  const id = overrides.id ?? nextId('material');
  const extractedText =
    overrides.extractedText ??
    'Cells are the basic structural and functional units of living organisms. Mitochondria generate ATP through cellular respiration.';
  return {
    id,
    roomId: overrides.roomId ?? 1,
    roomTitle: overrides.roomTitle ?? 'Sample Room 1',
    originalFilename: overrides.originalFilename ?? `lecture-${id}.pdf`,
    contentType: overrides.contentType ?? 'application/pdf',
    fileSize: overrides.fileSize ?? 4096,
    status: overrides.status ?? 'COMPLETED',
    extractedText,
    extractedTextLength: overrides.extractedTextLength ?? extractedText.length,
    createdAt: overrides.createdAt ?? '2026-10-01T08:30:00.000Z',
  };
}

export function makeQuestion(overrides = {}) {
  const id = overrides.id ?? nextId('question');
  const questionOrder = overrides.questionOrder ?? id;
  return {
    id,
    questionOrder,
    questionText:
      overrides.questionText ?? `Which concept best describes topic #${questionOrder}?`,
    optionA: overrides.optionA ?? `Primary mechanism ${questionOrder}`,
    optionB: overrides.optionB ?? `Secondary pathway ${questionOrder}`,
    optionC: overrides.optionC ?? `Alternative hypothesis ${questionOrder}`,
    optionD: overrides.optionD ?? `Unrelated factor ${questionOrder}`,
    correctOption:
      overrides.correctOption !== undefined ? overrides.correctOption : 'A',
    explanation:
      overrides.explanation !== undefined
        ? overrides.explanation
        : `Option A directly reflects the uploaded study material for question ${questionOrder}.`,
    difficulty: overrides.difficulty ?? 'MEDIUM',
    expectedTimeSeconds: clampExpectedSeconds(overrides.expectedTimeSeconds ?? 30),
  };
}

export function makeQuiz(overrides = {}) {
  const id = overrides.id ?? nextId('quiz');
  const questions = Array.isArray(overrides.questions)
    ? overrides.questions.map((question, index) =>
        makeQuestion({
          questionOrder: index + 1,
          difficulty: overrides.difficulty ?? 'MEDIUM',
          ...question,
        })
      )
    : [
        makeQuestion({ questionOrder: 1, difficulty: overrides.difficulty ?? 'MEDIUM' }),
        makeQuestion({
          questionOrder: 2,
          correctOption: 'B',
          difficulty: overrides.difficulty ?? 'MEDIUM',
        }),
        makeQuestion({
          questionOrder: 3,
          correctOption: 'C',
          difficulty: overrides.difficulty ?? 'MEDIUM',
        }),
      ];

  return {
    id,
    roomId: overrides.roomId ?? 1,
    roomTitle: overrides.roomTitle ?? 'Sample Room 1',
    materialId: overrides.materialId ?? 1,
    materialFilename: overrides.materialFilename ?? 'lecture-1.pdf',
    title: overrides.title ?? `Assessment Quiz ${id}`,
    description:
      overrides.description !== undefined
        ? overrides.description
        : `Generated assessment covering room ${overrides.roomId ?? 1} material.`,
    difficulty: overrides.difficulty ?? 'MEDIUM',
    timeLimitMinutes: overrides.timeLimitMinutes ?? 20,
    published: overrides.published ?? false,
    questionCount: overrides.questionCount ?? questions.length,
    createdAt: overrides.createdAt ?? '2026-10-01T09:00:00.000Z',
    questions,
  };
}

export function makeMicroDefense(overrides = {}) {
  const id = overrides.id ?? nextId('microDefense');
  return {
    id,
    attemptAnswerId: overrides.attemptAnswerId ?? nextId('answer'),
    questionId: overrides.questionId ?? 1,
    questionText:
      overrides.questionText ?? 'Which concept best describes topic #1?',
    essayPrompt:
      overrides.essayPrompt ??
      'In 2-4 sentences, explain the reasoning behind your answer choice.',
    expectedTimeSeconds: overrides.expectedTimeSeconds ?? 150,
    testTakerEssay: overrides.testTakerEssay ?? null,
    timeTakenSeconds: overrides.timeTakenSeconds ?? null,
    aiFlaggedImplausible: overrides.aiFlaggedImplausible ?? false,
    aiAnalysis: overrides.aiAnalysis ?? null,
    submittedAt: overrides.submittedAt ?? null,
  };
}

export function makeAttempt(overrides = {}) {
  const id = overrides.id ?? nextId('attempt');
  const answers = Array.isArray(overrides.answers) ? overrides.answers : [];
  const microDefenses = Array.isArray(overrides.microDefenses)
    ? overrides.microDefenses
    : [];
  const triageStatus = overrides.triageStatus ?? 'VERIFIED';

  return {
    id,
    quizId: overrides.quizId ?? 1,
    quizTitle: overrides.quizTitle ?? 'Assessment Quiz 1',
    roomId: overrides.roomId ?? 1,
    testTakerId: overrides.testTakerId ?? 2,
    testTakerName: overrides.testTakerName ?? 'Jordan Lee',
    testTakerEmail: overrides.testTakerEmail ?? 'student@tarsiq.test',
    score: overrides.score ?? 3,
    totalQuestions: overrides.totalQuestions ?? (answers.length || 3),
    totalTabSwitches: overrides.totalTabSwitches ?? 0,
    triageStatus,
    proctorApproved:
      overrides.proctorApproved !== undefined
        ? overrides.proctorApproved
        : triageStatus === 'VERIFIED',
    proctorNote: overrides.proctorNote ?? null,
    submittedAt: overrides.submittedAt ?? '2026-10-01T10:00:00.000Z',
    answers,
    microDefenses,
  };
}
