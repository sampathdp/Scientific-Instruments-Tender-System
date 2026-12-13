import axios, { AxiosError, type AxiosRequestConfig } from "axios";

/**
 * Centralised API client. Session-cookie authentication (Laravel Sanctum SPA mode):
 * the CSRF token is read from the XSRF-TOKEN cookie and sent back as a header.
 * No tokens are stored in localStorage or exposed through environment variables.
 */
export const http = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
});

export async function ensureCsrfCookie(): Promise<void> {
  await axios.get("/sanctum/csrf-cookie", { withCredentials: true });
}

type RetriableConfig = AxiosRequestConfig & { _csrfRetried?: boolean };

http.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const status = error.response?.status;
    const config = error.config as RetriableConfig | undefined;
    // CSRF token expired: refresh once and retry.
    if (status === 419 && config && !config._csrfRetried) {
      config._csrfRetried = true;
      await ensureCsrfCookie();
      return http.request(config);
    }
    if (status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/login?next=${next}`;
    }
    return Promise.reject(error);
  },
);

export interface ApiErrorBody {
  message?: string;
  errors?: Record<string, string[]>;
}

export function apiErrorBody(error: unknown): ApiErrorBody {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as ApiErrorBody | undefined;
    if (data && typeof data === "object") return data;
    return { message: error.message };
  }
  return { message: error instanceof Error ? error.message : "Unexpected error." };
}

export function errorMessage(error: unknown): string {
  const body = apiErrorBody(error);
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 403) return body.message && body.message !== "This action is unauthorized." ? body.message : "You do not have permission to perform this action.";
    if (status === 404) return "The record was not found.";
    if (status === 429) return "Too many requests. Please wait a moment and try again.";
    if (status && status >= 500) return "The server could not complete the request. Please try again.";
  }
  return body.message ?? "Something went wrong.";
}

export function apiStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await http.get<T>(url, { params });
  return data;
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await http.post<T>(url, body);
  return data;
}

export async function apiPut<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await http.put<T>(url, body);
  return data;
}

export async function apiDelete<T>(url: string): Promise<T> {
  const { data } = await http.delete<T>(url);
  return data;
}

/** Fetch a protected file (PDF/CSV) with the session cookie and open or download it. */
export async function openFile(url: string, opts: { download?: boolean; filename?: string; params?: Record<string, unknown> } = {}): Promise<void> {
  const res = await http.get<Blob>(url, { responseType: "blob", params: opts.params });
  const blob = res.data;
  const objectUrl = URL.createObjectURL(blob);
  if (opts.download) {
    const disposition = String(res.headers["content-disposition"] ?? "");
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = opts.filename ?? match?.[1] ?? "download";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(objectUrl, "_blank", "noopener");
  }
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}
