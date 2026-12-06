export interface AppEnvConfig {
  apiBaseUrl: string;
  apiTimeoutMs: number;
  useMockApi: boolean;
  enableDemoMode: boolean;
}

const rawApiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';

export const env: AppEnvConfig = {
  // Empty string uses Vite dev proxy (/api -> http://127.0.0.1:8000) or same-origin.
  // In production on Vercel, set VITE_API_BASE_URL to the deployed Render FastAPI origin.
  apiBaseUrl: rawApiBase.trim().replace(/\/+$/, ''),
  apiTimeoutMs: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 30000,
  useMockApi: true,
  enableDemoMode: false,
};
