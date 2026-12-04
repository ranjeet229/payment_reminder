import type { ApiEnvelope } from "../types";
import { api } from "./api";

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  timezone: string;
}

export const authService = {
  async signup(input: {
    name: string;
    email: string;
    password: string;
    timezone: string;
  }) {
    const response = await api.post<ApiEnvelope<AuthUser>>(
      "/auth/signup",
      input,
    );
    return response.data.data;
  },
  async signin(input: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) {
    const response = await api.post<ApiEnvelope<AuthUser>>(
      "/auth/signin",
      input,
    );
    return response.data.data;
  },
  async logout() {
    await api.post<ApiEnvelope<{ signedOut: boolean }>>("/auth/logout");
  },
};
