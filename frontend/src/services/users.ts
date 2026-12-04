import type { ApiEnvelope, NotificationPreferences } from "../types";
import { api } from "./api";

export const usersService = {
  async me(): Promise<{ name: string; email: string; timezone: string }> {
    const response = await api.get<
      ApiEnvelope<{ name: string; email: string; timezone: string }>
    >("/users/me");
    return response.data.data;
  },
  async preferences(): Promise<NotificationPreferences> {
    const response = await api.get<ApiEnvelope<NotificationPreferences>>(
      "/users/preferences",
    );
    return response.data.data;
  },
  async updatePreferences(
    preferences: Partial<NotificationPreferences>,
  ): Promise<NotificationPreferences> {
    const response = await api.patch<ApiEnvelope<NotificationPreferences>>(
      "/users/preferences",
      preferences,
    );
    return response.data.data;
  },
};
