type NotificationListener = () => void;

const listenersByUser = new Map<string, Set<NotificationListener>>();

export function subscribeToNotificationEvents(
  userId: string,
  listener: NotificationListener,
): () => void {
  let listeners = listenersByUser.get(userId);
  if (!listeners) {
    listeners = new Set();
    listenersByUser.set(userId, listeners);
  }
  listeners.add(listener);

  return () => {
    listeners?.delete(listener);
    if (listeners?.size === 0) listenersByUser.delete(userId);
  };
}

export function publishNotificationChange(userId: string): void {
  for (const listener of listenersByUser.get(userId) ?? []) {
    listener();
  }
}
