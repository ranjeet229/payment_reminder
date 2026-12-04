import type { ApiEnvelope, InAppNotification, InAppNotificationInbox } from "../types";
import { api } from "./api";

export const notificationsService = {
  stream(): EventSource {
    return new EventSource(
      api.getUri({ url: "/users/notifications/stream" }),
      { withCredentials: true },
    );
  },
  async list(limit = 50): Promise<InAppNotificationInbox> {
    const response = await api.get<ApiEnvelope<InAppNotificationInbox>>(
      "/users/notifications",
      { params: { limit } },
    );
    return response.data.data;
  },
  async markRead(id: string): Promise<InAppNotification> {
    const response = await api.patch<ApiEnvelope<InAppNotification>>(
      `/users/notifications/${id}/read`,
    );
    return response.data.data;
  },
  async markAllRead(): Promise<{ updated: number }> {
    const response = await api.patch<ApiEnvelope<{ updated: number }>>(
      "/users/notifications/read-all",
    );
    return response.data.data;
  },
  async remove(id: string): Promise<{ deleted: boolean }> {
    const response = await api.delete<ApiEnvelope<{ deleted: boolean }>>(
      `/users/notifications/${id}`,
    );
    return response.data.data;
  },
};
