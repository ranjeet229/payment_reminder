import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  headers: { "Content-Type": "application/json" },
  timeout: 12_000,
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      window.location.pathname.startsWith("/dashboard")
    ) {
      window.location.assign("/signin?expired=1");
    }
    return Promise.reject(error);
  },
);

export function isUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

export function getApiError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Unable to connect to PayPing. Check that the backend is running.";
    const body = error.response.data as
      | { error?: { message?: string } }
      | undefined;
    return body?.error?.message || fallback;
  }
  return fallback;
}
