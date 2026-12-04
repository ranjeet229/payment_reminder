import type {
  ApiEnvelope,
  NotificationPreferencesUpdate,
  NotificationSettings,
} from "../types";
import { api } from "./api";

export const usersService = {
  async me(): Promise<{ name: string; email: string; timezone: string }> {
    const response = await api.get<
      ApiEnvelope<{ name: string; email: string; timezone: string }>
    >("/users/me");
    return response.data.data;
  },
  async preferences(): Promise<NotificationSettings> {
    const response = await api.get<ApiEnvelope<NotificationSettings>>(
      "/users/preferences",
    );
    return response.data.data;
  },
  async updatePreferences(
    preferences: NotificationPreferencesUpdate,
  ): Promise<NotificationSettings> {
    const response = await api.patch<ApiEnvelope<NotificationSettings>>(
      "/users/preferences",
      preferences,
    );
    return response.data.data;
  },
};
