import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  Car,
  Check,
  ChefHat,
  CircleHelp,
  Clock3,
  Dog,
  House,
  LoaderCircle,
  MoreHorizontal,
  Plus,
  SprayCan,
  WalletCards,
  Zap,
} from "lucide-react";
import React, { useEffect } from "react";
import {
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import type { Occurrence, Reminder, ReminderCategory } from "../types";
import {
  remindersService,
  type ReminderInput,
} from "../services/reminders";
import { getApiError } from "../services/api";

export function cx(...values: Array<string | false | undefined | null>) {
  return values.filter(Boolean).join(" ");
}

export function formatMoney(amount: number, currency = "USD") {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "JPY" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(value: string | Date, options?: Intl.DateTimeFormatOptions) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...options,
  }).format(date);
}

export function dateFromKey(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function formatDateKey(value: string, options?: Intl.DateTimeFormatOptions) {
  return formatDate(dateFromKey(value), options);
}

export function formatRelativeDateKey(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const due = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `In ${days} days`;
}

export function categoryName(category: ReminderCategory) {
  return category === "STAFF" ? "Staff salary" : "Household bill";
}

export function CategoryIcon({
  title,
  category,
  size = 18,
}: {
  title: string;
  category: ReminderCategory;
  size?: number;
}) {
  const lower = title.toLowerCase();
  const Icon =
    lower.includes("cook") || lower.includes("chef")
      ? ChefHat
      : lower.includes("clean")
        ? SprayCan
        : lower.includes("driver")
          ? Car
          : lower.includes("dog") || lower.includes("walker")
            ? Dog
            : lower.includes("rent") || lower.includes("house")
              ? House
              : lower.includes("electric") || lower.includes("power")
                ? Zap
                : category === "STAFF"
                  ? CircleHelp
                  : WalletCards;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  const variant = normalized === "SUCCESS" ? "delivered" : normalized.toLowerCase();
  const label = normalized === "SUCCESS"
    ? "Delivered"
    : normalized === "RETRYING"
      ? "Retrying"
      : status.charAt(0) + status.slice(1).toLowerCase();
  return <span className={`status-badge status-${variant}`}>{label}</span>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <button className={cx("button", `button-${variant}`, className)} {...props}>
      {children}
    </button>
  );
}

export function LoadingState({ label = "Loading your payments…" }: { label?: string }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="spin" size={20} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div className="state-card error-state">
      <div className="state-icon danger-icon"><AlertCircle size={21} /></div>
      <h3>We couldn’t load this right now</h3>
      <p>{message}</p>
      <Button variant="secondary" onClick={retry}>Try again</Button>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="state-card">
      <div className="state-icon"><BellRing size={21} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = "blue",
  trend,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tone?: "blue" | "green" | "amber" | "violet";
  trend?: "up" | "down";
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon metric-${tone}`}>{icon}</div>
      <div className="metric-copy">
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
        <span className="metric-detail">
          {trend === "up" ? <ArrowUpRight size={13} /> : null}
          {trend === "down" ? <ArrowDownRight size={13} /> : null}
          {detail}
        </span>
      </div>
    </article>
  );
}

const reminderFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a payment name").max(120),
  category: z.enum(["STAFF", "BILL"]),
  amount: z.number().finite().min(0, "Amount cannot be negative"),
  currency: z.enum(["USD", "INR", "EUR", "GBP", "CAD", "AUD", "SGD", "AED", "JPY"]),
  dueDay: z.number().int().min(1).max(31),
  reminderDaysBefore: z.number().int().min(0).max(30),
  notificationTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().min(1).max(64),
});

type ReminderFormValues = z.infer<typeof reminderFormSchema>;

export function ReminderDialog({
  reminder,
  onClose,
}: {
  reminder?: Reminder;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderFormSchema),
    defaultValues: {
      title: reminder?.title ?? "",
      category: reminder?.category ?? "STAFF",
      amount: reminder?.amount ?? 0,
      currency: (reminder?.currency as ReminderFormValues["currency"]) ?? "INR",
      dueDay: reminder?.dueDay ?? 1,
      reminderDaysBefore: reminder?.reminderDaysBefore ?? 1,
      notificationTime: reminder?.notificationTime ?? "09:00",
      timezone: reminder?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC",
    },
  });
  const mutation = useMutation({
    mutationFn: (values: ReminderInput) =>
      reminder
        ? remindersService.update(reminder._id, values)
        : remindersService.create(values, crypto.randomUUID()),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reminders"] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming"] }),
        queryClient.invalidateQueries({ queryKey: ["payment-history"] }),
      ]);
      toast.success(reminder ? "Reminder updated" : "Reminder created");
      onClose();
    },
    onError: (error) =>
      toast.error(getApiError(error, "Unable to save this reminder.")),
  });

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !mutation.isPending) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mutation.isPending, onClose]);

  const values = form.watch();
  const daysBefore = values.reminderDaysBefore ?? 1;

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !mutation.isPending) onClose();
    }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="reminder-modal-title">
        <div className="modal-heading">
          <div>
            <div className="eyebrow">{reminder ? "Keep it up to date" : "Stay on top of it"}</div>
            <h2 id="reminder-modal-title">{reminder ? "Edit reminder" : "Add a reminder"}</h2>
            <p>Set the details and we’ll keep the schedule organized.</p>
          </div>
          <button type="button" className="icon-button close-button" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        <form className="reminder-form" onSubmit={form.handleSubmit((data) => mutation.mutate(data))}>
          <label className="field full-field">
            <span>Payment name</span>
            <input placeholder="e.g. House rent, Cook salary" {...form.register("title")} autoFocus />
            {form.formState.errors.title && <small className="field-error">{form.formState.errors.title.message}</small>}
          </label>
          <div className="form-grid">
            <label className="field">
              <span>Category</span>
              <select {...form.register("category")}>
                <option value="STAFF">Staff salary</option>
                <option value="BILL">Household bill</option>
              </select>
            </label>
            <label className="field">
              <span>Monthly amount</span>
              <input type="number" min="0" step="0.01" {...form.register("amount", { valueAsNumber: true })} />
              {form.formState.errors.amount && <small className="field-error">{form.formState.errors.amount.message}</small>}
            </label>
            <label className="field">
              <span>Currency</span>
              <select {...form.register("currency")}>
                {["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED", "JPY"].map((currency) => <option key={currency}>{currency}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Due day</span>
              <select {...form.register("dueDay", { valueAsNumber: true })}>
                {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => <option key={day} value={day}>Every month on the {day}{day === 1 ? "st" : day === 2 ? "nd" : day === 3 ? "rd" : "th"}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Remind me before</span>
              <select {...form.register("reminderDaysBefore", { valueAsNumber: true })}>
                {[0, 1, 2, 3, 5, 7, 14].map((days) => <option key={days} value={days}>{days === 0 ? "On the due date" : `${days} day${days > 1 ? "s" : ""} before`}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Notification time</span>
              <input type="time" {...form.register("notificationTime")} />
            </label>
            <label className="field full-field">
              <span>Timezone</span>
              <input {...form.register("timezone")} placeholder="Asia/Kolkata" />
              {form.formState.errors.timezone && <small className="field-error">{form.formState.errors.timezone.message}</small>}
            </label>
          </div>
          <div className="notification-preview">
            <BellRing size={16} />
            <span>
              {daysBefore === 0
              ? `You’ll be reminded on each due date at ${values.notificationTime ?? "09:00"}.`
              : `You’ll be reminded ${daysBefore} day${daysBefore === 1 ? "" : "s"} before each due date at ${values.notificationTime ?? "09:00"}.`}
            </span>
          </div>
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <LoaderCircle size={16} className="spin" />}
              {mutation.isPending ? "Saving…" : reminder ? "Save changes" : <><Plus size={16} /> Create reminder</>}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = "Confirm",
  danger,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <section className="confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="state-icon">{danger ? <AlertCircle size={21} /> : <CircleHelp size={21} />}</div>
        <h2 id="confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} disabled={busy}>
            {busy ? "Please wait…" : confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}

export function PaymentActions({
  reminderId,
  occurrence,
}: {
  reminderId: string;
  occurrence: Occurrence;
}) {
  const queryClient = useQueryClient();
  const paid = useMutation({
    mutationFn: () => remindersService.markPaid(reminderId),
    onSuccess: () => {
      toast.success("Payment marked as paid");
      void refreshPaymentQueries(queryClient);
    },
    onError: (error) => toast.error(getApiError(error, "Could not update payment status.")),
  });
  const snooze = useMutation({
    mutationFn: (durationMinutes: number) => remindersService.snooze(reminderId, durationMinutes),
    onSuccess: (_occurrence, durationMinutes) => {
      const duration = durationMinutes < 60
        ? `${durationMinutes} minute${durationMinutes === 1 ? "" : "s"}`
        : durationMinutes % 1440 === 0
          ? `${durationMinutes / 1440} day${durationMinutes === 1440 ? "" : "s"}`
          : `${durationMinutes / 60} hour${durationMinutes === 60 ? "" : "s"}`;
      toast.success(`Reminder snoozed for ${duration}`);
      void refreshPaymentQueries(queryClient);
    },
    onError: (error) => toast.error(getApiError(error, "Could not snooze this reminder.")),
  });
  const [menuOpen, setMenuOpen] = React.useState(false);
  if (["PAID", "CANCELLED"].includes(occurrence.status)) return null;
  return (
    <div className="action-menu-wrap">
      <button className="icon-button action-menu-trigger" type="button" aria-label="Payment actions" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
        <MoreHorizontal size={18} />
      </button>
      {menuOpen && (
        <div className="action-menu">
          <button type="button" onClick={() => { paid.mutate(); setMenuOpen(false); }} disabled={paid.isPending}><Check size={15} /> Mark as paid</button>
          {["PENDING", "SNOOZED"].includes(occurrence.status) && (
            <div className="snooze-options">
              <span><Clock3 size={14} /> Snooze for</span>
              {[["1 hour", 60], ["6 hours", 360], ["1 day", 1440], ["3 days", 4320], ["7 days", 10080] as [string, number]].map(([label, minutes]) => (
                <button type="button" key={label} onClick={() => { snooze.mutate(Number(minutes)); setMenuOpen(false); }} disabled={snooze.isPending}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function refreshPaymentQueries(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["reminders"] }),
    queryClient.invalidateQueries({ queryKey: ["upcoming"] }),
    queryClient.invalidateQueries({ queryKey: ["payment-history"] }),
  ]);
}
