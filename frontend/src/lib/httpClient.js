import { getAccessToken, setAccessToken } from './accessToken';

const baseURL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = null, fieldErrors = {}, cause } = {}) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function toApiError(error) {
  if (error instanceof ApiError) return error;

  const body = error?.response?.data ?? error?.data;
  const message =
    body?.message ||
    error?.message ||
    'Something went wrong. Please try again.';

  return new ApiError(message, {
    status: error?.response?.status ?? error?.status ?? null,
    fieldErrors: body?.validationErrors || {},
    cause: error,
  });
}

function resolveUrl(url = '') {
  if (/^https?:\/\//i.test(url)) return url;
  const normalizedPath = url.startsWith('/') ? url : `/${url}`;
  return `${baseURL}${normalizedPath}`;
}

async function parseResponseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function executeTransport(config) {
  if (typeof apiClient.defaults.adapter === 'function') {
    return apiClient.defaults.adapter(config);
  }

  const method = (config.method || 'GET').toUpperCase();
  const headers = { ...config.headers };
  const isFormData =
    typeof FormData !== 'undefined' && config.data instanceof FormData;

  let body;
  if (config.data !== undefined && config.data !== null && method !== 'GET' && method !== 'HEAD') {
    if (isFormData) {
      delete headers['Content-Type'];
      delete headers['content-type'];
      body = config.data;
    } else if (typeof config.data === 'string') {
      body = config.data;
    } else {
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
      body = JSON.stringify(config.data);
    }
  } else {
    delete headers['Content-Type'];
    delete headers['content-type'];
  }

  const response = await fetch(resolveUrl(config.url), {
    method,
    headers,
    body,
    credentials: config.withCredentials === false ? 'same-origin' : 'include',
  });

  const data =
    config.responseType === 'blob' && response.ok
      ? await response.blob()
      : await parseResponseBody(response);

  if (!response.ok) {
    const error = new Error(
      data?.message || `Request failed with status code ${response.status}`
    );
    error.response = {
      status: response.status,
      statusText: response.statusText,
      data,
    };
    throw error;
  }

  return {
    status: response.status,
    statusText: response.statusText,
    data,
    config,
  };
}

let refreshPromise = null;
const AUTH_BROADCAST_CHANNEL_NAME = 'tarsiq-auth-sync';
let authBroadcastChannel = null;

if (typeof BroadcastChannel !== 'undefined') {
  try {
    authBroadcastChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL_NAME);
    authBroadcastChannel.onmessage = (event) => {
      if (event?.data?.type === 'TOKEN_REFRESHED' && event.data.accessToken) {
        setAccessToken(event.data.accessToken);
      }
    };
  } catch {
    authBroadcastChannel = null;
  }
}

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = executeTransport({
      baseURL,
      method: 'post',
      url: '/auth/refresh',
      data: null,
      headers: {},
      withCredentials: true,
    })
      .then(({ data }) => {
        const payload = data?.data ?? data;
        const token = payload?.accessToken || payload?.token;
        if (!token) {
          throw new ApiError('The refresh response did not include an access token.');
        }
        setAccessToken(token);
        try {
          authBroadcastChannel?.postMessage({ type: 'TOKEN_REFRESHED', accessToken: token });
        } catch {
          // Ignore BroadcastChannel posting errors in restricted contexts
        }
        return payload;
      })
      .catch((error) => {
        const normalized = toApiError(error);
        // Only clear the session token on explicit auth rejection (401/403),
        // keeping in-progress exam tabs in offline backup mode during transient network drops.
        if (normalized.status === 401 || normalized.status === 403) {
          setAccessToken(null);
        }
        throw normalized;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiClient(rawConfig) {
  const config = {
    baseURL,
    withCredentials: true,
    ...rawConfig,
    headers: {
      'Content-Type': 'application/json',
      ...(rawConfig?.headers || {}),
    },
  };

  if (config.headers['Content-Type'] === undefined) {
    delete config.headers['Content-Type'];
  }

  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    delete config.headers.Authorization;
  }

  try {
    return await executeTransport(config);
  } catch (error) {
    const url = config.url || '';
    const isPublicAuthRequest =
      /^\/?auth\/(login|register|verify-email|resend-verification|refresh|forgot-password|reset-password|logout)(\/|$)/.test(
        url
      );
    const status = error?.response?.status ?? error?.status;

    if (status !== 401 || config._retry || isPublicAuthRequest) {
      throw toApiError(error);
    }

    config._retry = true;
    try {
      const latestToken = getAccessToken();
      if (latestToken && latestToken !== token) {
        config.headers.Authorization = `Bearer ${latestToken}`;
        return await executeTransport(config);
      }
      const payload = await refreshAccessToken();
      config.headers.Authorization = `Bearer ${payload.accessToken || payload.token}`;
      return await executeTransport(config);
    } catch (refreshError) {
      throw toApiError(refreshError);
    }
  }
}

apiClient.defaults = {
  baseURL,
  adapter: null,
};

apiClient.get = (url, config = {}) => apiClient({ ...config, method: 'get', url });
apiClient.delete = (url, config = {}) => apiClient({ ...config, method: 'delete', url });
apiClient.post = (url, data, config = {}) => apiClient({ ...config, method: 'post', url, data });
apiClient.put = (url, data, config = {}) => apiClient({ ...config, method: 'put', url, data });
apiClient.patch = (url, data, config = {}) => apiClient({ ...config, method: 'patch', url, data });

export function unwrapResponse(response) {
  const body = response?.data;
  return body && Object.hasOwn(body, 'data') ? body.data : body;
}
