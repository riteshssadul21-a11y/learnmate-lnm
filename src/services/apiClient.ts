import { env } from '../config/env';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status = 500, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
  skipAuth?: boolean;
}

class CentralizedApiClient {
  private accessToken: string | null = null;

  setAccessToken(token: string | null): void {
    this.accessToken = token;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  getBaseUrl(): string {
    return env.apiBaseUrl;
  }

  isMockMode(): boolean {
    return env.useMockApi;
  }

  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    if (env.useMockApi) {
      throw new ApiError(
        'Live API call attempted while VITE_USE_MOCK_API=true. Route through serviceRegistry instead.',
        503,
        'MOCK_MODE_ACTIVE'
      );
    }

    const { body, timeoutMs = env.apiTimeoutMs, skipAuth = false, headers, ...rest } = options;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    const requestHeaders = new Headers(headers);
    if (!(body instanceof FormData) && !requestHeaders.has('Content-Type')) {
      requestHeaders.set('Content-Type', 'application/json');
    }
    if (!skipAuth && this.accessToken) {
      requestHeaders.set('Authorization', `Bearer ${this.accessToken}`);
    }

    try {
      const response = await fetch(`${env.apiBaseUrl}${endpoint}`, {
        ...rest,
        headers: requestHeaders,
        body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      const payload = contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : await response.text().catch(() => null);

      if (!response.ok) {
        const message =
          (payload && typeof payload === 'object' && 'message' in payload && String(payload.message)) ||
          `Request failed with status ${response.status}`;
        const code =
          (payload && typeof payload === 'object' && 'code' in payload && String(payload.code)) ||
          'HTTP_ERROR';
        throw new ApiError(message, response.status, code, payload);
      }

      return payload as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ApiError('Request timed out waiting for backend server.', 408, 'TIMEOUT');
      }
      throw new ApiError(
        error instanceof Error ? error.message : 'Network error connecting to backend.',
        0,
        'NETWORK_ERROR'
      );
    } finally {
      window.clearTimeout(timer);
    }
  }
}

export const apiClient = new CentralizedApiClient();
