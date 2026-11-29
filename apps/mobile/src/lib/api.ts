import * as SecureStore from "expo-secure-store";

// ── Backend API URL ──────────────────────────────────────────
// Reads EXPO_PUBLIC_API_URL from apps/mobile/.env (or falls back to localhost).
// User can also customize this right from the login screen.
const DEFAULT_API_BASE =
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";
const API_URL_KEY = "inboxzero_api_url";
const TOKEN_KEY = "inboxzero_jwt";

export async function getApiBase(): Promise<string> {
  const custom = await SecureStore.getItemAsync(API_URL_KEY);
  return custom?.trim() || DEFAULT_API_BASE;
}

export async function setApiBase(url: string): Promise<void> {
  const cleaned = url.trim().replace(/\/+$/, "");
  await SecureStore.setItemAsync(API_URL_KEY, cleaned);
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T = unknown>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const baseUrl = await getApiBase();
  const token = await getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...opts.headers,
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = (body as { error?: { code?: string; message?: string } }).error;
    throw new ApiError(
      res.status,
      err?.code ?? "UNKNOWN",
      err?.message ?? `Request failed (${res.status})`,
    );
  }

  // 204 No Content
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
