/**
 * The only way the client talks to the API (ARCHITECTURE 10): fetch with the
 * session cookie, JSON in and out, and ApiError for every non-2xx answer.
 */

export const API_BASE = '/api';

const FRIENDLY_NETWORK_ERROR = 'We could not reach AutoLink. Check your connection and try again.';
const FRIENDLY_SERVER_ERROR = 'Something went wrong on our side. Please try again.';

export class ApiError extends Error {
  /**
   * @param {number} status HTTP status, 0 when the network failed
   * @param {string} code API error code, e.g. 'VALIDATION_ERROR'
   * @param {string} message safe to show to the user
   * @param {Array<{ path: string, message: string }> | undefined} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // A proxy error page or similar: not our JSON, handled as a server error below.
    return null;
  }
}

/**
 * @param {string} path e.g. '/auth/me'
 * @param {{ method?: string, body?: unknown, signal?: AbortSignal }} [options]
 *   body: a plain object is sent as JSON; FormData is sent as multipart
 * @returns {Promise<any>} parsed JSON, or null for 204
 * @throws {ApiError}
 */
export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const isForm = body instanceof FormData;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      signal,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', FRIENDLY_NETWORK_ERROR);
  }

  const data = await readJson(response);
  if (response.ok) return data;
  if (data?.code && typeof data.error === 'string') {
    throw new ApiError(response.status, data.code, data.error, data.details);
  }
  throw new ApiError(response.status, 'UNEXPECTED_RESPONSE', FRIENDLY_SERVER_ERROR);
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
};

/** @param {unknown} error */
export const isApiError = (error) => error instanceof ApiError;

/**
 * A message that is always safe to show: API messages as written, anything else generic.
 * @param {unknown} error
 */
export function errorMessage(error) {
  return isApiError(error) ? error.message : FRIENDLY_SERVER_ERROR;
}
