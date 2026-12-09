import { apiClient } from '@/lib/httpClient';
import {
  makeAttempt,
  makeMaterial,
  makeMicroDefense,
  makeQuestion,
  makeQuiz,
  makeRoom,
  makeUser,
  resetFixtureIds,
} from './fixtures';

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_MICRO_DEFENSES_PER_ATTEMPT = 2;
const DEFAULT_ESSAY_EXPECTED_SECONDS = 150;
const STATUS_TEXT = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

function fullName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
}

function utf8ByteLength(value) {
  return new TextEncoder().encode(String(value ?? '')).length;
}

function parseStrictNumber(raw) {
  if (typeof raw === 'boolean') return Number.NaN;
  if (typeof raw === 'string' && !raw.trim()) return Number.NaN;
  return Number(raw);
}

function normalizeRequestUrl(config) {
  const combined = `${config.baseURL || ''}${config.url || ''}`;
  const withoutOrigin = combined.replace(/^https?:\/\/[^/]+/i, '');
  const [rawPath = '/', queryString = ''] = withoutOrigin.split('?');
  const collapsed = rawPath.replace(/\/+/g, '/');
  const trimmed = collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed;
  const routePath = trimmed.replace(/^\/api(?=\/|$)/, '') || '/';
  const apiPath = routePath === '/' ? '/api' : `/api${routePath}`;
  return {
    routePath,
    apiPath,
    query: new URLSearchParams(queryString),
  };
}

function extractBearerToken(config) {
  const headers = config?.headers;
  if (!headers) return null;
  const raw =
    typeof headers.get === 'function'
      ? headers.get('Authorization') ?? headers.get('authorization')
      : headers.Authorization ?? headers.authorization;
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function parseRequestBody(data) {
  if (data === undefined || data === null) return null;
  if (typeof FormData !== 'undefined' && data instanceof FormData) return data;
  if (typeof data === 'string') {
    if (!data.trim()) return null;
    try {
      return JSON.parse(data);
    } catch {
      return data;
    }
  }
  return data;
}

async function readFileBytes(file) {
  if (typeof file?.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer());
  }
  if (
    typeof FileReader !== 'undefined' &&
    (typeof Blob === 'undefined' || file instanceof Blob)
  ) {
    const buffer = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
      reader.readAsArrayBuffer(file);
    });
    return new Uint8Array(buffer);
  }
  if (typeof file?.text === 'function') {
    return new TextEncoder().encode(await file.text());
  }
  return new Uint8Array(0);
}

function buildMockResponse(config, status, data) {
  return {
    status,
    statusText: STATUS_TEXT[status] || 'OK',
    headers: {},
    config,
    data,
  };
}

function throwHttpError(config, status, message, apiPath, validationErrors, extraBody) {
  const reason = STATUS_TEXT[status] || 'Error';
  const body = {
    status,
    error: reason,
    message,
    path: apiPath,
    timestamp: new Date().toISOString(),
    ...(validationErrors && Object.keys(validationErrors).length > 0
      ? { validationErrors }
      : {}),
    ...(extraBody && typeof extraBody === 'object' ? extraBody : {}),
  };
  const error = new Error(message);
  error.code = status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST';
  error.config = config;
  error.response = {
    status,
    statusText: reason,
    headers: {},
    config,
    data: body,
  };
  throw error;
}

function throwNetworkError(config) {
  const error = new Error('Network Error');
  error.code = 'ERR_NETWORK';
  error.config = config;
  throw error;
}

export function createMockBackend(initialSeed) {
  const origApiAdapter = apiClient.defaults.adapter;

  const state = {
    users: [],
    rooms: [],
    roomMembers: [],
    materials: [],
    quizzes: [],
    attempts: [],
    activeAccessTokens: new Map(),
    refreshUserId: null,
    tokenSeq: 1,
    nextIds: {
      user: 100,
      room: 100,
      member: 100,
      material: 100,
      quiz: 100,
      question: 1000,
      attempt: 100,
      answer: 1000,
      microDefense: 1000,
    },
    offline: false,
    queuedFailures: [],
    requests: [],
  };

  function allocateId(key) {
    const id = state.nextIds[key];
    state.nextIds[key] += 1;
    return id;
  }

  function syncNextId(key, items, nestedFn) {
    for (const item of items) {
      if (typeof item?.id === 'number' && item.id >= state.nextIds[key]) {
        state.nextIds[key] = item.id + 1;
      }
      if (nestedFn) nestedFn(item);
    }
  }

  function issueAccessToken(userId) {
    const token = `mock-access-${userId}-${state.tokenSeq}`;
    state.tokenSeq += 1;
    state.activeAccessTokens.set(token, userId);
    return token;
  }

  function revokeUserTokens(userId) {
    for (const [token, ownerId] of state.activeAccessTokens.entries()) {
      if (ownerId === userId) {
        state.activeAccessTokens.delete(token);
      }
    }
  }

  function findUserById(userId) {
    return state.users.find((u) => u.id === Number(userId)) || null;
  }

  function requireAuthenticatedUser(config, apiPath) {
    const token = extractBearerToken(config);
    if (!token || !state.activeAccessTokens.has(token)) {
      throwHttpError(
        config,
        401,
        'Authentication failed. Check your credentials or refresh session.',
        apiPath
      );
    }
    const userId = state.activeAccessTokens.get(token);
    const user = findUserById(userId);
    if (!user) {
      throwHttpError(
        config,
        403,
        'The authenticated account is no longer available',
        apiPath
      );
    }
    return user;
  }

  function generateUniqueJoinCode() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        const idx = (state.nextIds.room * 7 + attempt * 13 + i * 5) % JOIN_CODE_ALPHABET.length;
        code += JOIN_CODE_ALPHABET[idx];
      }
      if (!state.rooms.some((r) => r.joinCode.toUpperCase() === code)) {
        return code;
      }
    }
    return `RM${String(allocateId('room')).padStart(4, '0')}`;
  }

  function getRoomMemberships(roomId) {
    return state.roomMembers
      .filter((m) => m.roomId === Number(roomId))
      .sort((a, b) => new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime());
  }

  function isRoomMember(roomId, userId) {
    return state.roomMembers.some(
      (m) => m.roomId === Number(roomId) && m.userId === Number(userId)
    );
  }

  function toAuthResponse(user, accessToken) {
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role || 'USER',
    };
  }

  function toCurrentUserResponse(user) {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role || 'USER',
    };
  }

  function toRoomSummary(room, myRole) {
    const proctor = findUserById(room.proctorId);
    const proctorName = room.proctorName || fullName(proctor) || 'Proctor';
    const memberCount = getRoomMemberships(room.id).length;
    return {
      id: room.id,
      title: room.title,
      description: room.description ?? null,
      joinCode: myRole === 'PROCTOR' ? room.joinCode : null,
      proctorId: room.proctorId,
      proctorName,
      myRole,
      memberCount,
      createdAt: room.createdAt,
    };
  }

  function toRoomDetail(room, myRole) {
    const proctor = findUserById(room.proctorId);
    const proctorName = room.proctorName || fullName(proctor) || 'Proctor';
    const members =
      myRole === 'PROCTOR'
        ? getRoomMemberships(room.id).map((m) => {
            const memberUser = findUserById(m.userId);
            return {
              id: m.id,
              userId: m.userId,
              firstName: memberUser?.firstName ?? 'Member',
              lastName: memberUser?.lastName ?? String(m.userId),
              email: memberUser?.email ?? `member${m.userId}@tarsiq.test`,
              joinedAt: m.joinedAt,
            };
          })
        : [];
    return {
      id: room.id,
      title: room.title,
      description: room.description ?? null,
      joinCode: myRole === 'PROCTOR' ? room.joinCode : null,
      proctorId: room.proctorId,
      proctorName,
      myRole,
      createdAt: room.createdAt,
      members,
    };
  }

  function toMaterialResponse(material) {
    const room = state.rooms.find((r) => r.id === material.roomId);
    return {
      id: material.id,
      roomId: material.roomId,
      roomTitle: room?.title || material.roomTitle || `Room ${material.roomId}`,
      originalFilename: material.originalFilename,
      contentType: material.contentType,
      fileSize: material.fileSize,
      status: material.status,
      extractedTextLength: material.extractedTextLength ?? (material.extractedText?.length || 0),
      createdAt: material.createdAt,
    };
  }

  function toQuizSummary(quiz) {
    const room = state.rooms.find((r) => r.id === quiz.roomId);
    const material = state.materials.find((m) => m.id === quiz.materialId);
    return {
      id: quiz.id,
      roomId: quiz.roomId,
      roomTitle: room?.title || quiz.roomTitle || `Room ${quiz.roomId}`,
      materialId: quiz.materialId,
      materialFilename: material?.originalFilename || quiz.materialFilename || 'material.pdf',
      title: quiz.title,
      description: quiz.description ?? null,
      difficulty: quiz.difficulty || 'MEDIUM',
      timeLimitMinutes: quiz.timeLimitMinutes ?? 20,
      published: Boolean(quiz.published),
      questionCount: quiz.questions.length,
      createdAt: quiz.createdAt,
    };
  }

  function toQuizDetail(quiz, includeAnswerKey) {
    const room = state.rooms.find((r) => r.id === quiz.roomId);
    const material = state.materials.find((m) => m.id === quiz.materialId);
    return {
      id: quiz.id,
      roomId: quiz.roomId,
      roomTitle: room?.title || quiz.roomTitle || `Room ${quiz.roomId}`,
      materialId: quiz.materialId,
      materialFilename: material?.originalFilename || quiz.materialFilename || 'material.pdf',
      title: quiz.title,
      description: quiz.description ?? null,
      difficulty: quiz.difficulty || 'MEDIUM',
      timeLimitMinutes: quiz.timeLimitMinutes ?? 20,
      published: Boolean(quiz.published),
      createdAt: quiz.createdAt,
      questions: quiz.questions.map((q, index) => ({
        id: q.id,
        questionOrder: q.questionOrder ?? index + 1,
        questionText: q.questionText,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: includeAnswerKey ? q.correctOption : null,
        explanation: includeAnswerKey ? q.explanation : null,
        difficulty: q.difficulty || quiz.difficulty || 'MEDIUM',
        expectedTimeSeconds: q.expectedTimeSeconds ?? 30,
      })),
    };
  }

  function toAttemptResponse(attempt) {
    return {
      id: attempt.id,
      quizId: attempt.quizId,
      quizTitle: attempt.quizTitle,
      roomId: attempt.roomId,
      testTakerId: attempt.testTakerId,
      testTakerName: attempt.testTakerName,
      testTakerEmail: attempt.testTakerEmail,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      totalTabSwitches: attempt.totalTabSwitches,
      triageStatus: attempt.triageStatus,
      proctorApproved: Boolean(attempt.proctorApproved),
      proctorNote: attempt.proctorNote ?? null,
      submittedAt: attempt.submittedAt,
      answers: attempt.answers.map((a) => ({ ...a })),
      microDefenses: attempt.microDefenses.map((md) => ({ ...md })),
    };
  }

  function seed(data = {}) {
    if (Array.isArray(data.users)) {
      state.users = data.users.map((u) => makeUser({ ...u, email: normalizeEmail(u.email) }));
      syncNextId('user', state.users);
    }

    if (Array.isArray(data.rooms)) {
      state.rooms = data.rooms.map((r) => {
        const created = makeRoom(r);
        if (Array.isArray(r.members)) {
          for (const member of r.members) {
            const memberUserId = member.userId ?? member.id;
            if (
              memberUserId &&
              !state.roomMembers.some(
                (existing) =>
                  existing.roomId === created.id && existing.userId === memberUserId
              )
            ) {
              state.roomMembers.push({
                id: allocateId('member'),
                roomId: created.id,
                userId: memberUserId,
                joinedAt: member.joinedAt ?? '2026-10-01T08:15:00.000Z',
              });
            }
          }
        }
        return created;
      });
      syncNextId('room', state.rooms);
    }

    if (Array.isArray(data.roomMembers)) {
      for (const m of data.roomMembers) {
        const record = {
          id: m.id ?? allocateId('member'),
          roomId: m.roomId,
          userId: m.userId,
          joinedAt: m.joinedAt ?? '2026-10-01T08:15:00.000Z',
        };
        if (
          !state.roomMembers.some(
            (existing) => existing.roomId === record.roomId && existing.userId === record.userId
          )
        ) {
          state.roomMembers.push(record);
        }
      }
      syncNextId('member', state.roomMembers);
    }

    if (Array.isArray(data.materials)) {
      state.materials = data.materials.map((m) => makeMaterial(m));
      syncNextId('material', state.materials);
    }

    if (Array.isArray(data.quizzes)) {
      state.quizzes = data.quizzes.map((q) => makeQuiz(q));
      syncNextId('quiz', state.quizzes, (quiz) => {
        syncNextId('question', quiz.questions || []);
      });
    }

    if (Array.isArray(data.attempts)) {
      state.attempts = data.attempts.map((a) => makeAttempt(a));
      syncNextId('attempt', state.attempts, (attempt) => {
        syncNextId('answer', attempt.answers || []);
        syncNextId('microDefense', attempt.microDefenses || []);
      });
    }

    if (data.authenticatedUserId !== undefined && data.authenticatedUserId !== null) {
      state.refreshUserId = Number(data.authenticatedUserId);
      if (data.issueToken) {
        issueAccessToken(state.refreshUserId);
      }
    }
  }

  function reset() {
    state.users = [];
    state.rooms = [];
    state.roomMembers = [];
    state.materials = [];
    state.quizzes = [];
    state.attempts = [];
    state.activeAccessTokens.clear();
    state.refreshUserId = null;
    state.tokenSeq = 1;
    state.nextIds = {
      user: 100,
      room: 100,
      member: 100,
      material: 100,
      quiz: 100,
      question: 1000,
      attempt: 100,
      answer: 1000,
      microDefense: 1000,
    };
    state.offline = false;
    state.queuedFailures = [];
    state.requests = [];
    resetFixtureIds();
  }

  function failNext(method, pathOrRegex, status = 500, body = null) {
    state.queuedFailures.push({
      method: method ? String(method).toUpperCase() : '*',
      matcher: pathOrRegex,
      status,
      body,
    });
  }

  function setOffline(offline) {
    state.offline = Boolean(offline);
  }

  function expireAccessToken() {
    state.activeAccessTokens.clear();
  }

  function getRequests() {
    return state.requests.map((r) => ({ ...r }));
  }

  function clearRequests() {
    state.requests = [];
  }

  function matchFailure(method, routePath, apiPath) {
    const index = state.queuedFailures.findIndex((item) => {
      if (item.method !== '*' && item.method !== method) return false;
      if (item.matcher instanceof RegExp) {
        return item.matcher.test(routePath) || item.matcher.test(apiPath);
      }
      const target = String(item.matcher || '');
      const normalizedTarget = target.replace(/^\/api(?=\/|$)/, '') || '/';
      return target === apiPath || target === routePath || normalizedTarget === routePath;
    });
    if (index === -1) return null;
    const [matched] = state.queuedFailures.splice(index, 1);
    return matched;
  }

  async function handleRequest(config) {
    const method = String(config.method || 'get').toUpperCase();
    const { routePath, apiPath, query } = normalizeRequestUrl(config);
    const body = parseRequestBody(config.data);
    const bearerToken = extractBearerToken(config);

    state.requests.push({
      method,
      path: routePath,
      apiPath,
      query: Object.fromEntries(query.entries()),
      hasAuth: Boolean(bearerToken),
      body,
      timestamp: new Date().toISOString(),
    });

    if (state.offline) {
      throwNetworkError(config);
    }

    const injectedFailure = matchFailure(method, routePath, apiPath);
    if (injectedFailure) {
      if (injectedFailure.status === 0 || injectedFailure.body?.networkError) {
        throwNetworkError(config);
      }
      const msg =
        injectedFailure.body?.message ||
        `Injected ${injectedFailure.status} error for ${method} ${apiPath}`;
      throwHttpError(
        config,
        injectedFailure.status,
        msg,
        apiPath,
        injectedFailure.body?.validationErrors,
        injectedFailure.body
      );
    }

    // --- AUTH ---
    if (method === 'POST' && routePath === '/auth/register') {
      const firstName = String(body?.firstName ?? '').trim();
      const lastName = String(body?.lastName ?? '').trim();
      const email = normalizeEmail(body?.email);
      const password = String(body?.password ?? '');
      const validationErrors = {};

      if (!firstName) validationErrors.firstName = 'First name is required';
      if (!lastName) validationErrors.lastName = 'Last name is required';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        validationErrors.email = 'Please enter a valid email address';
      }
      if (!password.trim()) {
        validationErrors.password = 'Password is required';
      } else if (password.length < 8) {
        validationErrors.password = 'Password must be at least 8 characters';
      } else if (utf8ByteLength(password) > 72) {
        validationErrors.password = 'Password must not exceed 72 UTF-8 bytes';
      }

      if (Object.keys(validationErrors).length > 0) {
        const firstMsg = Object.values(validationErrors)[0];
        throwHttpError(config, 400, firstMsg, apiPath, validationErrors);
      }

      if (state.users.some((u) => normalizeEmail(u.email) === email)) {
        throwHttpError(config, 409, 'Email is already in use', apiPath);
      }

      const newUser = makeUser({
        id: allocateId('user'),
        firstName,
        lastName,
        email,
        password,
        role: 'USER',
        emailVerified: false,
        verificationToken: 'mock-verification-token',
      });
      state.users.push(newUser);
      return buildMockResponse(config, 201, null);
    }

    if (method === 'POST' && routePath === '/auth/verify-email') {
      const user = state.users.find((candidate) => candidate.verificationToken === body?.token);
      if (!user) {
        throwHttpError(config, 400, 'Invalid or expired verification link', apiPath);
      }
      user.emailVerified = true;
      user.verificationToken = null;
      return buildMockResponse(config, 204, null);
    }

    if (method === 'POST' && routePath === '/auth/resend-verification') {
      const email = normalizeEmail(body?.email);
      const user = state.users.find(
        (candidate) => normalizeEmail(candidate.email) === email && !candidate.emailVerified
      );
      if (user) user.verificationToken = 'mock-verification-token';
      return buildMockResponse(config, 204, null);
    }

    if (method === 'POST' && routePath === '/auth/login') {
      const email = normalizeEmail(body?.email);
      const password = String(body?.password ?? '');
      if (utf8ByteLength(password) > 72) {
        throwHttpError(config, 400, 'Password must not exceed 72 UTF-8 bytes', apiPath);
      }
      const user = state.users.find((u) => normalizeEmail(u.email) === email);
      if (!user || user.password !== password) {
        throwHttpError(config, 401, 'Invalid email or password', apiPath);
      }
      if (!user.emailVerified) {
        throwHttpError(config, 401, 'Please verify your email before signing in', apiPath);
      }
      state.refreshUserId = user.id;
      const accessToken = issueAccessToken(user.id);
      return buildMockResponse(config, 200, toAuthResponse(user, accessToken));
    }

    if (method === 'POST' && routePath === '/auth/refresh') {
      if (!state.refreshUserId) {
        throwHttpError(config, 401, 'Refresh session missing or expired', apiPath);
      }
      const user = findUserById(state.refreshUserId);
      if (!user) {
        state.refreshUserId = null;
        throwHttpError(config, 401, 'Refresh session invalid', apiPath);
      }
      const accessToken = issueAccessToken(user.id);
      return buildMockResponse(config, 200, toAuthResponse(user, accessToken));
    }

    if (method === 'POST' && routePath === '/auth/logout') {
      if (state.refreshUserId) {
        revokeUserTokens(state.refreshUserId);
      }
      state.refreshUserId = null;
      return buildMockResponse(config, 204, null);
    }

    if (method === 'GET' && routePath === '/auth/me') {
      const user = requireAuthenticatedUser(config, apiPath);
      return buildMockResponse(config, 200, toCurrentUserResponse(user));
    }

    if (method === 'POST' && routePath === '/auth/forgot-password') {
      return buildMockResponse(config, 200, {
        message: 'If an account exists for that email, a reset link is on its way.',
      });
    }

    if (method === 'POST' && routePath === '/auth/reset-password') {
      return buildMockResponse(config, 200, {
        message: 'Password updated.',
      });
    }

    if (method === 'PATCH' && routePath === '/auth/profile') {
      const user = requireAuthenticatedUser(config, apiPath);
      const nextName = String(body?.name ?? '').trim();
      if (nextName) {
        const [firstName, ...rest] = nextName.split(/\s+/);
        user.firstName = firstName;
        user.lastName = rest.join(' ') || user.lastName;
      }
      return buildMockResponse(config, 200, {
        ...toCurrentUserResponse(user),
        name: fullName(user),
      });
    }

    if (method === 'PATCH' && routePath === '/auth/password') {
      requireAuthenticatedUser(config, apiPath);
      return buildMockResponse(config, 200, { message: 'Password updated.' });
    }

    // --- ROOMS ---
    if (method === 'GET' && routePath === '/rooms') {
      const user = requireAuthenticatedUser(config, apiPath);
      const proctoring = state.rooms
        .filter((r) => r.proctorId === user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((r) => toRoomSummary(r, 'PROCTOR'));
      const joined = state.roomMembers
        .filter((m) => m.userId === user.id)
        .sort((a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime())
        .map((m) => state.rooms.find((r) => r.id === m.roomId))
        .filter(Boolean)
        .map((r) => toRoomSummary(r, 'TEST_TAKER'));
      return buildMockResponse(config, 200, { proctoring, joined });
    }

    if (method === 'POST' && routePath === '/rooms') {
      const user = requireAuthenticatedUser(config, apiPath);
      const title = String(body?.title ?? '').trim();
      const description =
        body?.description !== undefined && body?.description !== null
          ? String(body.description).trim()
          : null;
      const validationErrors = {};

      if (!title) {
        validationErrors.title = 'Room title is required';
      } else if (title.length > 255) {
        validationErrors.title = 'Title must be at most 255 characters';
      }
      if (description && description.length > 2000) {
        validationErrors.description = 'Description must be at most 2000 characters';
      }
      if (Object.keys(validationErrors).length > 0) {
        throwHttpError(
          config,
          400,
          Object.values(validationErrors)[0],
          apiPath,
          validationErrors
        );
      }

      const newRoom = makeRoom({
        id: allocateId('room'),
        title,
        description: description || null,
        joinCode: generateUniqueJoinCode(),
        proctorId: user.id,
        proctorName: fullName(user),
        myRole: 'PROCTOR',
        memberCount: 0,
        createdAt: new Date().toISOString(),
        members: [],
      });
      state.rooms.push(newRoom);
      return buildMockResponse(config, 201, toRoomSummary(newRoom, 'PROCTOR'));
    }

    if (method === 'POST' && routePath === '/rooms/join') {
      const user = requireAuthenticatedUser(config, apiPath);
      const normalizedCode = String(body?.joinCode ?? '').trim().toUpperCase();
      if (!normalizedCode) {
        throwHttpError(config, 400, 'Join code is required', apiPath, {
          joinCode: 'Join code is required',
        });
      }
      if (normalizedCode.length > 12) {
        throwHttpError(config, 400, 'Join code must be at most 12 characters', apiPath, {
          joinCode: 'Join code must be at most 12 characters',
        });
      }

      const room = state.rooms.find(
        (r) => String(r.joinCode || '').toUpperCase() === normalizedCode
      );
      if (!room) {
        throwHttpError(
          config,
          404,
          `Room not found with joinCode: '${normalizedCode}'`,
          apiPath
        );
      }
      if (room.proctorId === user.id) {
        throwHttpError(config, 400, 'You are already the proctor of this room', apiPath);
      }
      if (isRoomMember(room.id, user.id)) {
        throwHttpError(config, 409, 'You have already joined this room', apiPath);
      }

      state.roomMembers.push({
        id: allocateId('member'),
        roomId: room.id,
        userId: user.id,
        joinedAt: new Date().toISOString(),
      });
      return buildMockResponse(config, 201, toRoomSummary(room, 'TEST_TAKER'));
    }

    const roomDetailMatch = routePath.match(/^\/rooms\/(\d+)$/);
    if (method === 'GET' && roomDetailMatch) {
      const user = requireAuthenticatedUser(config, apiPath);
      const roomId = Number(roomDetailMatch[1]);
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) {
        throwHttpError(config, 404, `Room not found with id: '${roomId}'`, apiPath);
      }
      const isProctor = room.proctorId === user.id;
      const member = !isProctor && isRoomMember(roomId, user.id);
      if (!isProctor && !member) {
        throwHttpError(config, 403, 'You do not have access to this room', apiPath);
      }
      return buildMockResponse(
        config,
        200,
        toRoomDetail(room, isProctor ? 'PROCTOR' : 'TEST_TAKER')
      );
    }

    // --- MATERIALS ---
    const roomMaterialsMatch = routePath.match(/^\/rooms\/(\d+)\/materials$/);
    if (roomMaterialsMatch && method === 'POST') {
      const user = requireAuthenticatedUser(config, apiPath);
      const roomId = Number(roomMaterialsMatch[1]);
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) {
        throwHttpError(config, 404, `Room not found with id: '${roomId}'`, apiPath);
      }
      if (room.proctorId !== user.id) {
        throwHttpError(
          config,
          403,
          'Only the room proctor can upload materials',
          apiPath
        );
      }

      const file =
        typeof FormData !== 'undefined' && body instanceof FormData ? body.get('file') : null;
      if (!file || typeof file.size !== 'number' || file.size === 0) {
        throwHttpError(config, 400, 'File must not be empty', apiPath);
      }
      if (file.size > MAX_FILE_BYTES) {
        throwHttpError(config, 400, 'File exceeds the maximum allowed size', apiPath);
      }

      const filename = String(file.name || '').trim();
      if (!filename) {
        throwHttpError(config, 400, 'Filename is required', apiPath);
      }
      if (filename.length > 255) {
        throwHttpError(config, 400, 'Filename must not exceed 255 characters', apiPath);
      }

      const lower = filename.toLowerCase();
      const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.')) : '';
      if (ext !== '.pdf' && ext !== '.txt') {
        throwHttpError(config, 400, 'Only PDF and TXT files are allowed', apiPath);
      }

      const contentType = String(file.type || '');
      if (contentType !== 'application/pdf' && contentType !== 'text/plain') {
        throwHttpError(config, 400, 'Unsupported file content type', apiPath);
      }

      const bytes = await readFileBytes(file);
      let extractedText = '';
      if (ext === '.pdf') {
        const sig = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
        if (bytes.length < sig.length || sig.some((b, idx) => bytes[idx] !== b)) {
          throwHttpError(config, 400, 'Invalid PDF file', apiPath);
        }
        const decoded = new TextDecoder().decode(bytes);
        extractedText =
          decoded.replace(/^%PDF-[^\n]*\n?/, '').trim() ||
          `Extracted study content from ${filename}.`;
      } else {
        if (bytes.some((b) => b === 0)) {
          throwHttpError(config, 400, 'Invalid text file', apiPath);
        }
        extractedText = new TextDecoder().decode(bytes);
      }

      const material = makeMaterial({
        id: allocateId('material'),
        roomId: room.id,
        roomTitle: room.title,
        uploadedById: user.id,
        originalFilename: filename,
        contentType,
        fileSize: file.size,
        status: 'COMPLETED',
        extractedText,
        extractedTextLength: extractedText.length,
        createdAt: new Date().toISOString(),
      });
      state.materials.push(material);
      return buildMockResponse(config, 201, {
        id: material.id,
        roomId: material.roomId,
        originalFilename: material.originalFilename,
        contentType: material.contentType,
        fileSize: material.fileSize,
        status: material.status,
        extractedTextLength: material.extractedTextLength,
        createdAt: material.createdAt,
      });
    }

    if (roomMaterialsMatch && method === 'GET') {
      const user = requireAuthenticatedUser(config, apiPath);
      const roomId = Number(roomMaterialsMatch[1]);
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) {
        throwHttpError(config, 404, `Room not found with id: '${roomId}'`, apiPath);
      }
      const hasAccess = room.proctorId === user.id || isRoomMember(roomId, user.id);
      if (!hasAccess) {
        throwHttpError(config, 403, 'You do not have access to this room', apiPath);
      }
      const list = state.materials
        .filter((m) => m.roomId === roomId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id
        )
        .map(toMaterialResponse);
      return buildMockResponse(config, 200, list);
    }

    const materialTextMatch = routePath.match(/^\/materials\/(\d+)\/text$/);
    if (materialTextMatch && method === 'GET') {
      const user = requireAuthenticatedUser(config, apiPath);
      const materialId = Number(materialTextMatch[1]);
      const material = state.materials.find((m) => m.id === materialId);
      if (!material) {
        throwHttpError(config, 404, `Material not found with id: '${materialId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === material.roomId);
      const hasAccess = room && (room.proctorId === user.id || isRoomMember(room.id, user.id));
      if (!hasAccess) {
        throwHttpError(config, 403, 'You do not have access to this material', apiPath);
      }
      return buildMockResponse(config, 200, {
        id: material.id,
        roomId: material.roomId,
        originalFilename: material.originalFilename,
        extractedText: material.extractedText ?? '',
      });
    }

    if (method === 'GET' && routePath === '/materials') {
      const user = requireAuthenticatedUser(config, apiPath);
      const list = state.materials
        .filter((m) => {
          const room = state.rooms.find((r) => r.id === m.roomId);
          return m.uploadedById === user.id || Boolean(room && room.proctorId === user.id);
        })
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id
        )
        .map(toMaterialResponse);
      return buildMockResponse(config, 200, list);
    }

    // --- QUIZZES ---
    const generateQuizMatch = routePath.match(/^\/materials\/(\d+)\/generate-quiz$/);
    if (generateQuizMatch && method === 'POST') {
      const user = requireAuthenticatedUser(config, apiPath);
      const materialId = Number(generateQuizMatch[1]);
      const material = state.materials.find((m) => m.id === materialId);
      if (!material) {
        throwHttpError(config, 404, `Material not found with id: '${materialId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === material.roomId);
      if (!room || room.proctorId !== user.id) {
        throwHttpError(
          config,
          403,
          'Only the room proctor can generate quizzes from this material',
          apiPath
        );
      }
      if (!material.extractedText || !material.extractedText.trim()) {
        throwHttpError(
          config,
          400,
          'Material has no extracted text available for quiz generation',
          apiPath
        );
      }

      const questionCount =
        body?.questionCount !== undefined && body?.questionCount !== null
          ? Number(body.questionCount)
          : 10;
      const timeLimitMinutes =
        body?.timeLimitMinutes !== undefined && body?.timeLimitMinutes !== null
          ? Number(body.timeLimitMinutes)
          : 20;
      const difficulty =
        body?.difficulty !== undefined && body?.difficulty !== null
          ? String(body.difficulty).trim().toUpperCase()
          : 'MEDIUM';
      const rawTitle = body?.title ? String(body.title).trim() : '';

      const validationErrors = {};
      if (!['EASY', 'MEDIUM', 'HARD'].includes(difficulty)) {
        validationErrors.difficulty = 'Difficulty must be EASY, MEDIUM, or HARD';
      }
      if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 30) {
        validationErrors.questionCount = 'Question count must be between 1 and 30';
      }
      if (!Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 180) {
        validationErrors.timeLimitMinutes = 'Time limit must be between 1 and 180 minutes';
      }
      if (rawTitle.length > 255) {
        validationErrors.title = 'Title must be at most 255 characters';
      }
      if (Object.keys(validationErrors).length > 0) {
        throwHttpError(
          config,
          400,
          Object.values(validationErrors)[0],
          apiPath,
          validationErrors
        );
      }

      const defaultExpectedSeconds = { EASY: 20, MEDIUM: 35, HARD: 50 };
      const defaultSeconds = defaultExpectedSeconds[difficulty];
      const questions = Array.from({ length: questionCount }, (_, idx) =>
        makeQuestion({
          id: allocateId('question'),
          questionOrder: idx + 1,
          questionText: `Question ${idx + 1} from ${material.originalFilename}`,
          difficulty,
          expectedTimeSeconds: defaultSeconds,
        })
      );

      const quiz = makeQuiz({
        id: allocateId('quiz'),
        roomId: room.id,
        roomTitle: room.title,
        materialId: material.id,
        materialFilename: material.originalFilename,
        createdById: user.id,
        title: rawTitle || `${material.originalFilename} Quiz`,
        difficulty,
        timeLimitMinutes,
        published: Boolean(body?.publishImmediately),
        createdAt: new Date().toISOString(),
        questions,
      });
      state.quizzes.push(quiz);
      return buildMockResponse(config, 201, toQuizDetail(quiz, true));
    }

    const roomQuizzesMatch = routePath.match(/^\/rooms\/(\d+)\/quizzes$/);
    if (roomQuizzesMatch && method === 'GET') {
      const user = requireAuthenticatedUser(config, apiPath);
      const roomId = Number(roomQuizzesMatch[1]);
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) {
        throwHttpError(config, 404, `Room not found with id: '${roomId}'`, apiPath);
      }
      const isProctor = room.proctorId === user.id;
      const isMember = !isProctor && isRoomMember(roomId, user.id);
      if (!isProctor && !isMember) {
        throwHttpError(config, 403, 'You do not have access to this room', apiPath);
      }
      const list = state.quizzes
        .filter((q) => q.roomId === roomId && (isProctor || q.published))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id
        )
        .map(toQuizSummary);
      return buildMockResponse(config, 200, list);
    }

    if (method === 'GET' && routePath === '/quizzes') {
      const user = requireAuthenticatedUser(config, apiPath);
      const list = state.quizzes
        .filter((q) => {
          const room = state.rooms.find((r) => r.id === q.roomId);
          return q.createdById === user.id || Boolean(room && room.proctorId === user.id);
        })
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id
        )
        .map(toQuizSummary);
      return buildMockResponse(config, 200, list);
    }

    const quizDetailMatch = routePath.match(/^\/quizzes\/(\d+)$/);
    if (quizDetailMatch && method === 'GET') {
      const user = requireAuthenticatedUser(config, apiPath);
      const quizId = Number(quizDetailMatch[1]);
      const quiz = state.quizzes.find((q) => q.id === quizId);
      if (!quiz) {
        throwHttpError(config, 404, `Quiz not found with id: '${quizId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === quiz.roomId);
      const isProctor = room && room.proctorId === user.id;
      const isMember = room && !isProctor && isRoomMember(room.id, user.id);
      if (!isProctor && !isMember) {
        throwHttpError(config, 403, 'You do not have access to this quiz', apiPath);
      }
      if (!isProctor && !quiz.published) {
        throwHttpError(config, 403, 'This test is not published yet', apiPath);
      }
      return buildMockResponse(config, 200, toQuizDetail(quiz, isProctor));
    }

    if (quizDetailMatch && method === 'PUT') {
      const user = requireAuthenticatedUser(config, apiPath);
      const quizId = Number(quizDetailMatch[1]);
      const quiz = state.quizzes.find((q) => q.id === quizId);
      if (!quiz) {
        throwHttpError(config, 404, `Quiz not found with id: '${quizId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === quiz.roomId);
      if (!room || room.proctorId !== user.id) {
        throwHttpError(config, 403, 'Only the room proctor can edit this quiz', apiPath);
      }

      const title = String(body?.title ?? '').trim();
      const hasTimeLimit =
        body?.timeLimitMinutes !== undefined && body?.timeLimitMinutes !== null;
      const timeLimitMinutes = hasTimeLimit
        ? parseStrictNumber(body.timeLimitMinutes)
        : quiz.timeLimitMinutes;
      const hasQuizDifficulty =
        body?.difficulty !== undefined && body?.difficulty !== null;
      const quizDifficulty = hasQuizDifficulty
        ? String(body.difficulty).trim().toUpperCase()
        : null;
      const questionsInput = Array.isArray(body?.questions) ? body.questions : [];
      const validationErrors = {};

      if (!title) {
        validationErrors.title = 'Quiz title is required';
      } else if (title.length > 255) {
        validationErrors.title = 'Title must be at most 255 characters';
      }
      if (hasQuizDifficulty && !['EASY', 'MEDIUM', 'HARD'].includes(quizDifficulty)) {
        validationErrors.difficulty = 'Difficulty must be EASY, MEDIUM, or HARD';
      }
      if (
        hasTimeLimit &&
        (!Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 180)
      ) {
        validationErrors.timeLimitMinutes = 'Time limit must be between 1 and 180 minutes';
      }
      if (questionsInput.length === 0) {
        validationErrors.questions = 'Quiz must contain at least one question';
      }

      questionsInput.forEach((item, idx) => {
        if (!String(item?.questionText ?? '').trim()) {
          validationErrors[`questions[${idx}].questionText`] = 'Question text is required';
        }
        ['optionA', 'optionB', 'optionC', 'optionD'].forEach((opt) => {
          if (!String(item?.[opt] ?? '').trim()) {
            validationErrors[`questions[${idx}].${opt}`] = `${opt} is required`;
          }
        });
        if (!/^[ABCDabcd]$/.test(String(item?.correctOption ?? '').trim())) {
          validationErrors[`questions[${idx}].correctOption`] =
            'Correct option must be A, B, C, or D';
        }
        if (item?.difficulty !== undefined && item?.difficulty !== null) {
          const itemDifficulty = String(item.difficulty).trim().toUpperCase();
          if (!['EASY', 'MEDIUM', 'HARD'].includes(itemDifficulty)) {
            validationErrors[`questions[${idx}].difficulty`] =
              'Difficulty must be EASY, MEDIUM, or HARD';
          }
        }
        if (item?.expectedTimeSeconds !== undefined && item?.expectedTimeSeconds !== null) {
          const sec = parseStrictNumber(item.expectedTimeSeconds);
          if (!Number.isInteger(sec) || sec < 5 || sec > 600) {
            validationErrors[`questions[${idx}].expectedTimeSeconds`] =
              'Expected time must be between 5 and 600 seconds';
          }
        }
      });

      if (Object.keys(validationErrors).length > 0) {
        throwHttpError(
          config,
          400,
          Object.values(validationErrors)[0],
          apiPath,
          validationErrors
        );
      }

      quiz.title = title;
      quiz.description =
        body?.description !== undefined && body?.description !== null
          ? String(body.description).trim()
          : null;
      if (quizDifficulty) {
        quiz.difficulty = quizDifficulty;
      }
      quiz.timeLimitMinutes = timeLimitMinutes;
      quiz.questions = questionsInput.map((item, idx) => {
        const qDiff =
          item?.difficulty !== undefined && item?.difficulty !== null
            ? String(item.difficulty).trim().toUpperCase()
            : quiz.difficulty;
        const fallbackSeconds = qDiff === 'EASY' ? 20 : qDiff === 'HARD' ? 50 : 35;
        const hasExpectedSec =
          item?.expectedTimeSeconds !== undefined && item?.expectedTimeSeconds !== null;
        return makeQuestion({
          id: item.id ?? allocateId('question'),
          questionOrder: idx + 1,
          questionText: String(item.questionText).trim(),
          optionA: String(item.optionA).trim(),
          optionB: String(item.optionB).trim(),
          optionC: String(item.optionC).trim(),
          optionD: String(item.optionD).trim(),
          correctOption: String(item.correctOption).trim().toUpperCase(),
          explanation: item.explanation ? String(item.explanation).trim() : null,
          difficulty: qDiff,
          expectedTimeSeconds: hasExpectedSec
            ? parseStrictNumber(item.expectedTimeSeconds)
            : fallbackSeconds,
        });
      });
      quiz.questionCount = quiz.questions.length;
      return buildMockResponse(config, 200, toQuizDetail(quiz, true));
    }

    const publishQuizMatch = routePath.match(/^\/quizzes\/(\d+)\/publish$/);
    if (publishQuizMatch && method === 'PATCH') {
      const user = requireAuthenticatedUser(config, apiPath);
      const quizId = Number(publishQuizMatch[1]);
      const quiz = state.quizzes.find((q) => q.id === quizId);
      if (!quiz) {
        throwHttpError(config, 404, `Quiz not found with id: '${quizId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === quiz.roomId);
      if (!room || room.proctorId !== user.id) {
        throwHttpError(config, 403, 'Only the room proctor can publish this quiz', apiPath);
      }
      quiz.published = Boolean(body?.published);
      return buildMockResponse(config, 200, toQuizSummary(quiz));
    }

    // --- ATTEMPTS & TRIAGE ---
    const submitAttemptMatch = routePath.match(/^\/quizzes\/(\d+)\/attempts$/);
    if (submitAttemptMatch && method === 'POST') {
      const user = requireAuthenticatedUser(config, apiPath);
      const quizId = Number(submitAttemptMatch[1]);
      const quiz = state.quizzes.find((q) => q.id === quizId);
      if (!quiz) {
        throwHttpError(config, 404, `Quiz not found with id: '${quizId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === quiz.roomId);
      const isProctor = room && room.proctorId === user.id;
      const isMember = room && !isProctor && isRoomMember(room.id, user.id);
      if (!isProctor && !isMember) {
        throwHttpError(
          config,
          403,
          'You must join this room before taking its tests',
          apiPath
        );
      }
      if (!isProctor && !quiz.published) {
        throwHttpError(config, 403, 'This test is not published yet', apiPath);
      }

      const submissions = Array.isArray(body?.answers) ? body.answers : [];
      if (submissions.length === 0) {
        throwHttpError(config, 400, 'Answers are required', apiPath, {
          answers: 'Answers are required',
        });
      }

      const questionMap = new Map(quiz.questions.map((q) => [q.id, q]));
      const seenQuestionIds = new Set();
      let score = 0;
      let totalTabSwitches = 0;
      let anyFlagged = false;
      const answerRecords = [];
      const flaggedRecords = [];

      for (const sub of submissions) {
        const questionId = Number(sub?.questionId);
        const q = questionMap.get(questionId);
        if (!q) {
          throwHttpError(
            config,
            400,
            `Question ${sub?.questionId} does not belong to this quiz`,
            apiPath
          );
        }
        if (seenQuestionIds.has(questionId)) {
          throwHttpError(
            config,
            400,
            `Duplicate answer submitted for question ${questionId}`,
            apiPath
          );
        }
        seenQuestionIds.add(questionId);

        const rawTime = sub?.timeSpentSeconds ?? 0;
        const rawTabs = sub?.tabSwitches ?? 0;
        const timeSpentSeconds =
          typeof rawTime === 'boolean' || (typeof rawTime === 'string' && !rawTime.trim())
            ? Number.NaN
            : Number(rawTime);
        const tabSwitches =
          typeof rawTabs === 'boolean' || (typeof rawTabs === 'string' && !rawTabs.trim())
            ? Number.NaN
            : Number(rawTabs);
        if (
          !Number.isFinite(timeSpentSeconds) ||
          !Number.isFinite(tabSwitches) ||
          timeSpentSeconds < 0 ||
          tabSwitches < 0
        ) {
          throwHttpError(
            config,
            400,
            'Timing and tab switch metrics must be valid non-negative numbers',
            apiPath
          );
        }

        const selected = sub?.selectedOption
          ? String(sub.selectedOption).trim().toUpperCase()
          : '';
        const correct =
          Boolean(selected) &&
          selected === String(q.correctOption || '').trim().toUpperCase();
        if (correct) score += 1;
        totalTabSwitches += tabSwitches;

        const expectedSec = q.expectedTimeSeconds ?? 30;
        const minReasonableSec = Math.max(3, Math.floor(expectedSec / 4));
        const speedAnomaly = timeSpentSeconds > 0 && timeSpentSeconds <= minReasonableSec;
        const tabAnomaly = tabSwitches > 0;
        const flagged = speedAnomaly || tabAnomaly;

        let flagReason = null;
        if (speedAnomaly && tabAnomaly) {
          flagReason = `SPEED_ANOMALY & TAB_SWITCH (${timeSpentSeconds}s vs ${expectedSec}s expected, ${tabSwitches} tab switches)`;
        } else if (speedAnomaly) {
          flagReason = `SPEED_ANOMALY (${timeSpentSeconds}s vs ${expectedSec}s expected)`;
        } else if (tabAnomaly) {
          flagReason = `TAB_SWITCH (${tabSwitches} tab switch${tabSwitches === 1 ? '' : 'es'})`;
        }

        if (flagged) anyFlagged = true;

        const record = {
          id: allocateId('answer'),
          questionId: q.id,
          questionOrder: q.questionOrder,
          questionText: q.questionText,
          selectedOption: selected || null,
          correctOption: q.correctOption,
          correct,
          timeSpentSeconds,
          expectedTimeSeconds: expectedSec,
          tabSwitches,
          flagged,
          flagReason,
        };
        answerRecords.push(record);
        if (flagged) flaggedRecords.push(record);
      }

      const microDefenses = flaggedRecords
        .slice(0, MAX_MICRO_DEFENSES_PER_ATTEMPT)
        .map((ans) =>
          makeMicroDefense({
            id: allocateId('microDefense'),
            attemptAnswerId: ans.id,
            questionId: ans.questionId,
            questionText: ans.questionText,
            essayPrompt: `In 2-4 sentences, explain why you chose option ${ans.selectedOption || 'your answer'} for "${ans.questionText}".`,
            expectedTimeSeconds: DEFAULT_ESSAY_EXPECTED_SECONDS,
          })
        );

      const attempt = makeAttempt({
        id: allocateId('attempt'),
        quizId: quiz.id,
        quizTitle: quiz.title,
        roomId: room.id,
        testTakerId: user.id,
        testTakerName: fullName(user),
        testTakerEmail: user.email,
        score,
        totalQuestions: quiz.questions.length,
        totalTabSwitches,
        triageStatus: anyFlagged ? 'NEEDS_WATCHING' : 'VERIFIED',
        proctorApproved: !anyFlagged,
        proctorNote: null,
        submittedAt: new Date().toISOString(),
        answers: answerRecords,
        microDefenses,
      });
      state.attempts.push(attempt);
      return buildMockResponse(config, 201, toAttemptResponse(attempt));
    }

    const submitMdMatch = routePath.match(/^\/attempts\/(\d+)\/micro-defenses\/(\d+)$/);
    if (submitMdMatch && method === 'POST') {
      const user = requireAuthenticatedUser(config, apiPath);
      const attemptId = Number(submitMdMatch[1]);
      const mdId = Number(submitMdMatch[2]);

      const attempt = state.attempts.find((a) => a.id === attemptId);
      if (!attempt) {
        throwHttpError(config, 404, `Attempt not found with id: '${attemptId}'`, apiPath);
      }
      if (attempt.testTakerId !== user.id) {
        throwHttpError(
          config,
          403,
          'You can only submit Micro-Defense responses for your own attempt',
          apiPath
        );
      }

      const defense = attempt.microDefenses.find((md) => md.id === mdId);
      if (!defense) {
        const existsElsewhere = state.attempts.some((a) =>
          a.microDefenses.some((md) => md.id === mdId)
        );
        if (existsElsewhere) {
          throwHttpError(config, 400, 'Micro-Defense does not belong to this attempt', apiPath);
        }
        throwHttpError(config, 404, `MicroDefense not found with id: '${mdId}'`, apiPath);
      }

      const essay = String(body?.essay ?? '').trim();
      const timeTakenSeconds = Number(body?.timeTakenSeconds ?? 0);
      const validationErrors = {};

      if (!essay) {
        validationErrors.essay = 'Essay response is required';
      } else if (essay.length > 5000) {
        validationErrors.essay = 'Essay response must be at most 5000 characters';
      }
      if (!Number.isFinite(timeTakenSeconds) || timeTakenSeconds < 1) {
        validationErrors.timeTakenSeconds = 'Time taken must be at least 1 second';
      }

      if (Object.keys(validationErrors).length > 0) {
        throwHttpError(
          config,
          400,
          Object.values(validationErrors)[0],
          apiPath,
          validationErrors
        );
      }

      const wordCount = essay.split(/\s+/).filter(Boolean).length;
      const wpm = (wordCount / timeTakenSeconds) * 60;
      const implausible = (timeTakenSeconds <= 35 && wordCount >= 35) || wpm > 130;

      defense.testTakerEssay = essay;
      defense.timeTakenSeconds = timeTakenSeconds;
      defense.aiFlaggedImplausible = implausible;
      defense.aiAnalysis = implausible
        ? `Composition pace (${Math.round(wpm)} WPM, ${wordCount} words in ${timeTakenSeconds}s) is unusually fast relative to typical human typing speed. Recommended for proctor context review.`
        : `Composition pace (${Math.round(wpm)} WPM, ${wordCount} words in ${timeTakenSeconds}s) is consistent with genuine explanation.`;
      defense.submittedAt = new Date().toISOString();

      // Numeric attempt.score is NEVER altered by Micro-Defense submission.
      return buildMockResponse(config, 200, toAttemptResponse(attempt));
    }

    const roomAttemptsMatch = routePath.match(/^\/rooms\/(\d+)\/attempts$/);
    if (roomAttemptsMatch && method === 'GET') {
      const user = requireAuthenticatedUser(config, apiPath);
      const roomId = Number(roomAttemptsMatch[1]);
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) {
        throwHttpError(config, 404, `Room not found with id: '${roomId}'`, apiPath);
      }
      const isProctor = room.proctorId === user.id;
      const isMember = !isProctor && isRoomMember(roomId, user.id);
      if (!isProctor && !isMember) {
        throwHttpError(config, 403, 'You do not have access to attempts in this room', apiPath);
      }
      const list = state.attempts
        .filter((a) => a.roomId === roomId && (isProctor || a.testTakerId === user.id))
        .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
        .map(toAttemptResponse);
      return buildMockResponse(config, 200, list);
    }

    const attemptDetailMatch = routePath.match(/^\/attempts\/(\d+)$/);
    if (attemptDetailMatch && method === 'GET') {
      const user = requireAuthenticatedUser(config, apiPath);
      const attemptId = Number(attemptDetailMatch[1]);
      const attempt = state.attempts.find((a) => a.id === attemptId);
      if (!attempt) {
        throwHttpError(config, 404, `Attempt not found with id: '${attemptId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === attempt.roomId);
      const isProctor = room && room.proctorId === user.id;
      const isOwner = attempt.testTakerId === user.id;
      if (!isProctor && !isOwner) {
        throwHttpError(config, 403, 'You do not have access to this attempt', apiPath);
      }
      return buildMockResponse(config, 200, toAttemptResponse(attempt));
    }

    const triageMatch = routePath.match(/^\/attempts\/(\d+)\/triage$/);
    if (triageMatch && method === 'PATCH') {
      const user = requireAuthenticatedUser(config, apiPath);
      const attemptId = Number(triageMatch[1]);
      const attempt = state.attempts.find((a) => a.id === attemptId);
      if (!attempt) {
        throwHttpError(config, 404, `Attempt not found with id: '${attemptId}'`, apiPath);
      }
      const room = state.rooms.find((r) => r.id === attempt.roomId);
      if (!room || room.proctorId !== user.id) {
        throwHttpError(
          config,
          403,
          'Only the room proctor can review and approve attempts',
          apiPath
        );
      }

      if (typeof body?.approved !== 'boolean') {
        throwHttpError(config, 400, 'Approved flag is required', apiPath, {
          approved: 'Approved flag is required',
        });
      }
      const rawProctorNote =
        body?.proctorNote !== undefined && body?.proctorNote !== null
          ? String(body.proctorNote)
          : null;
      if (rawProctorNote !== null && rawProctorNote.length > 1000) {
        throwHttpError(config, 400, 'Note must be at most 1000 characters', apiPath, {
          proctorNote: 'Note must be at most 1000 characters',
        });
      }
      const proctorNote = rawProctorNote !== null ? rawProctorNote.trim() : null;

      attempt.proctorApproved = body.approved;
      attempt.triageStatus = body.approved ? 'VERIFIED' : 'NEEDS_WATCHING';
      attempt.proctorNote = proctorNote;
      return buildMockResponse(config, 200, toAttemptResponse(attempt));
    }

    throwHttpError(config, 404, `No mock route matched ${method} ${apiPath}`, apiPath);
  }

  const adapter = async (config) => handleRequest(config);

  apiClient.defaults.adapter = adapter;

  if (initialSeed) {
    seed(initialSeed);
  }

  return {
    seed,
    reset,
    failNext,
    setOffline,
    expireAccessToken,
    getRequests,
    clearRequests,
    uninstall: () => {
      apiClient.defaults.adapter = origApiAdapter;
    },
  };
}
