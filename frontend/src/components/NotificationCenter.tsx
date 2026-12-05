import {
  Bell,
  CheckCheck,
  LoaderCircle,
  MoreHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  formatDate,
  formatDateKey,
  formatMoney,
  formatRelativeDateKey,
} from "./ui";
import { getApiError } from "../services/api";
import { notificationsService } from "../services/notifications";
import type { InAppNotification } from "../types";

type NotificationTab = "system" | "alerts";

function getNotificationTab(
  notification: InAppNotification | undefined,
): NotificationTab {
  return notification?.type === "SYSTEM" ? "system" : "alerts";
}

function formatNotificationAge(createdAt: string): string {
  const timestamp = new Date(createdAt).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes === 0) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  return formatDate(createdAt, { year: undefined });
}

function NotificationActions({
  notification,
  onMarkRead,
  onDelete,
  markReadPending,
  deletePending,
}: {
  notification: InAppNotification;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
  markReadPending: boolean;
  deletePending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    above: boolean;
  }>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const closeMenu = () => setOpen(false);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, [open]);

  const toggleMenu = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 200;
    const menuHeight = notification.readAt ? 48 : 88;
    const gap = 6;
    const padding = 8;
    const above =
      window.innerHeight - rect.bottom < menuHeight + gap &&
      rect.top > menuHeight + gap;
    setPosition({
      top: above ? rect.top - gap : rect.bottom + gap,
      left: Math.max(
        padding,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - padding),
      ),
      above,
    });
    setOpen(true);
  };

  return (
    <div className="notification-card-utilities">
      <time
        dateTime={notification.createdAt}
        title={formatDate(notification.createdAt)}
      >
        {formatNotificationAge(notification.createdAt)}
      </time>
      <button
        ref={triggerRef}
        type="button"
        className="notification-more-button"
        aria-label={`More actions for ${notification.reminderTitle}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggleMenu}
      >
        <MoreHorizontal size={18} />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          className={`action-menu reminder-actions-menu notification-actions-menu${position.above ? " reminder-actions-menu-above" : ""}`}
          role="menu"
          style={{ top: position.top, left: position.left }}
        >
          {!notification.readAt && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onMarkRead(notification._id);
              }}
              disabled={markReadPending}
            >
              <CheckCheck size={15} />
              Mark as read
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="menu-danger"
            onClick={() => {
              onDelete(notification._id);
            }}
            disabled={deletePending}
          >
            {deletePending ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Trash2 size={15} />
            )}
            {deletePending ? "Deleting notification…" : "Delete notification"}
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>("alerts");
  const queryClient = useQueryClient();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const notifications = useQuery({
    queryKey: ["in-app-notifications"],
    queryFn: () => notificationsService.list(),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  useEffect(() => {
    const refreshInbox = () => {
      void queryClient.invalidateQueries({
        queryKey: ["in-app-notifications"],
      });
    };
    const stream = notificationsService.stream();
    stream.addEventListener("notification", refreshInbox);
    stream.addEventListener("open", refreshInbox);
    return () => stream.close();
  }, [queryClient]);
  const markRead = useMutation({
    mutationFn: notificationsService.markRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["in-app-notifications"] }),
    onError: (error) =>
      toast.error(getApiError(error, "Unable to update this notification.")),
  });
  const markAllRead = useMutation({
    mutationFn: notificationsService.markAllRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["in-app-notifications"] }),
    onError: (error) =>
      toast.error(getApiError(error, "Unable to update notifications.")),
  });
  const deleteNotification = useMutation({
    mutationFn: notificationsService.remove,
    onSuccess: async () => {
      toast.success("Notification deleted");
      await queryClient.invalidateQueries({
        queryKey: ["in-app-notifications"],
      });
    },
    onError: (error) =>
      toast.error(getApiError(error, "Unable to delete this notification.")),
  });

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const items = notifications.data?.items ?? [];
  const newestNotification = items[0];
  const unreadCount = notifications.data?.unreadCount ?? 0;
  const previousNewestNotification = useRef<InAppNotification | null>(null);

  useEffect(() => {
    if (!newestNotification) return;
    const previous = previousNewestNotification.current;
    const isNewerNotification =
      previous &&
      newestNotification._id !== previous._id &&
      new Date(newestNotification.createdAt).getTime() >
        new Date(previous.createdAt).getTime();
    if (!previous || isNewerNotification) {
      setActiveTab(getNotificationTab(newestNotification));
    }
    previousNewestNotification.current = newestNotification;
  }, [newestNotification?._id, newestNotification?.createdAt]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="icon-button notification-trigger"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => {
          if (!open) setActiveTab(getNotificationTab(newestNotification));
          setOpen((value) => !value);
        }}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="notification-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && createPortal(
        <>
          <button
            type="button"
            className="notification-backdrop"
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
          />
          <aside
            id="notification-panel"
            className="notification-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
          >
            <header className="notification-panel-header">
              <h2>Notifications</h2>
              <button
                ref={closeRef}
                type="button"
                className="icon-button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X size={20} />
              </button>
            </header>
            <div className="notification-tabs" role="tablist" aria-label="Notification type">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "system"}
                className={activeTab === "system" ? "notification-tab notification-tab-active" : "notification-tab"}
                onClick={() => setActiveTab("system")}
              >
                System
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "alerts"}
                className={activeTab === "alerts" ? "notification-tab notification-tab-active" : "notification-tab"}
                onClick={() => setActiveTab("alerts")}
              >
                Alert{unreadCount > 0 ? ` (${unreadCount})` : ""}
              </button>
            </div>
            <div className="notification-panel-actions">
              <span>{unreadCount ? `${unreadCount} unread` : "You're all caught up"}</span>
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                disabled={!unreadCount || markAllRead.isPending}
              >
                <CheckCheck size={15} />
                Mark all as read
              </button>
            </div>
            <div className="notification-list">
              {activeTab === "system" ? (
                <div className="notification-empty">
                  <Bell size={22} />
                  <strong>No system messages</strong>
                  <span>Account and service updates will appear here.</span>
                </div>
              ) : notifications.isLoading ? (
                <div className="notification-empty">Loading notifications…</div>
              ) : notifications.error ? (
                <div className="notification-error">
                  <p>{getApiError(notifications.error, "Unable to load notifications.")}</p>
                  <button type="button" onClick={() => void notifications.refetch()}>
                    Try again
                  </button>
                </div>
              ) : items.length ? (
                items.map((notification) => (
                  <article
                    className={notification.readAt
                      ? "notification-card"
                      : "notification-card notification-card-unread"}
                    key={notification._id}
                  >
                    <span className="notification-card-icon" aria-hidden="true">
                      <Bell size={19} />
                    </span>
                    <div className="notification-card-content">
                      <div className="notification-card-meta">
                        <span>Payment reminder</span>
                      </div>
                      <strong>{notification.reminderTitle}</strong>
                      <p>
                        Due {formatDateKey(notification.dueDateKey)} ·{" "}
                        {formatMoney(notification.amount, notification.currency)}
                      </p>
                      <span className="notification-card-relative">
                        {formatRelativeDateKey(notification.dueDateKey)}
                      </span>
                    </div>
                    <NotificationActions
                      notification={notification}
                      onMarkRead={(id) => markRead.mutate(id)}
                      onDelete={(id) => deleteNotification.mutate(id)}
                      markReadPending={markRead.isPending}
                      deletePending={
                        deleteNotification.isPending &&
                        deleteNotification.variables === notification._id
                      }
                    />
                  </article>
                ))
              ) : (
                <div className="notification-empty">
                  <Bell size={22} />
                  <strong>No payment alerts yet</strong>
                  <span>Alerts appear here at the reminder time you selected.</span>
                </div>
              )}
            </div>
          </aside>
        </>,
        document.body,
      )}
    </>
  );
}
