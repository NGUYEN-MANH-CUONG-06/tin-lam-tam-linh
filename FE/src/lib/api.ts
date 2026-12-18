import { ApiError, createSessionApiClient } from "./sessionApiClient";
import { fetchApiWithTimeout } from "./fetchApiWithTimeout";
import { apiBaseUrl } from "./apiBaseUrl";

const API_URL = apiBaseUrl(
  import.meta.env.VITE_API_URL,
  import.meta.env.PROD,
);

const apiConfigurationError = API_URL
  ? ""
  : "Địa chỉ máy chủ chưa được cấu hình đúng. Vui lòng liên hệ bộ phận hỗ trợ.";

const client = createSessionApiClient({
  baseUrl: API_URL,
  fetcher: fetchApiWithTimeout,
  onSessionEnd: reason => {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("tltl:session-ended", {detail: reason}));
  },
  rememberMe: () =>
    typeof window !== "undefined" &&
    localStorage.getItem("tltl-remember-me") === "true",
});

export { ApiError };
export type { SessionRefreshResult } from "./sessionApiClient";

export function setAccessToken(token: string | null) {
  client.setAccessToken(token);
}

export function beginSessionTransition(clearToken = true) {
  return client.beginSessionTransition(clearToken);
}

export function isSessionCurrent(generation: number) {
  return client.isSessionCurrent(generation);
}

export function getSessionGeneration() {
  return client.getSessionGeneration();
}

export function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (apiConfigurationError) {
    return Promise.reject(
      new ApiError(0, apiConfigurationError),
    );
  }

  return client.apiRequest<T>(path, init);
}

export async function refreshAccessToken(): Promise<string | null> {
  const result = await refreshAccessTokenState();
  return result.status === "authenticated" ? result.token : null;
}

export function refreshAccessTokenState() {
  if (apiConfigurationError) {
    return Promise.resolve({ status: "unavailable" as const, error: new ApiError(0, apiConfigurationError) });
  }
  return client.refreshAccessTokenState();
}
