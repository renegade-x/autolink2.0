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
 * @param {{ method?: string, body?: unknown, signal?: AbortSignal,
 *   headers?: Record<string, string> }} [options]
 *   body: a plain object is sent as JSON; FormData is sent as multipart;
 *   headers: extra request headers, e.g. Idempotency-Key
 * @returns {Promise<any>} parsed JSON, or null for 204
 * @throws {ApiError}
 */
export async function apiRequest(path, { method = 'GET', body, signal, headers } = {}) {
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
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', FRIENDLY_NETWORK_ERROR);
  }

  const data = await readJson(response);
  if (response.ok) return data;
  throw toApiError(response.status, data);
}

/** Our `{ error, code, details }` body as an ApiError; anything else is a generic one. */
function toApiError(status, data) {
  return data?.code && typeof data.error === 'string'
    ? new ApiError(status, data.code, data.error, data.details)
    : new ApiError(status, 'UNEXPECTED_RESPONSE', FRIENDLY_SERVER_ERROR);
}

/**
 * Multipart upload that reports progress (fetch cannot), with the same answers and
 * errors as apiRequest.
 * @param {string} path
 * @param {FormData} body
 * @param {{ method?: 'POST' | 'PUT', onProgress?: (fraction: number) => void,
 *   signal?: AbortSignal }} [options]
 * @returns {Promise<any>}
 * @throws {ApiError | DOMException} DOMException 'AbortError' when cancelled
 */
export function uploadWithProgress(path, body, { method = 'POST', onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${API_BASE}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      let data = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // Not our JSON (proxy error page): reported as a server error below.
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(toApiError(xhr.status, data));
    };
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK_ERROR', FRIENDLY_NETWORK_ERROR));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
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
