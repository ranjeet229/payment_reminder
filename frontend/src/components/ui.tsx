import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  Car,
  Check,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  CalendarDays,
  Dog,
  House,
  LoaderCircle,
  MoreHorizontal,
  Plus,
  SprayCan,
  WalletCards,
  X,
  Zap,
} from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import {
  REMINDER_CATEGORIES,
  type Occurrence,
  type Reminder,
  type ReminderCategory,
} from "../types";
import {
  remindersService,
  type ReminderInput,
} from "../services/reminders";
import { getApiError } from "../services/api";

export function cx(...values: Array<string | false | undefined | null>) {
  return values.filter(Boolean).join(" ");
}

export function formatOrdinalDay(day: number) {
  const lastTwoDigits = day % 100;
  const suffix =
    lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? "th"
      : ["th", "st", "nd", "rd"][day % 10] || "th";
  return `${day}${suffix}`;
}

export interface DropdownOption<T extends string | number> {
  value: T;
  label: string;
}

export function Dropdown<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  disabled = false,
  numericTypeahead = false,
}: {
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  numericTypeahead?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(
    options.findIndex((option) => option.value === value),
    0,
  );
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    width: number;
    above: boolean;
  }>();
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeaheadRef = useRef("");
  const typeaheadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedOption = options.find((option) => option.value === value);

  useEffect(() => () => {
    if (typeaheadTimeoutRef.current) {
      clearTimeout(typeaheadTimeoutRef.current);
    }
  }, []);

  useEffect(() => {
    if (open) return;
    typeaheadRef.current = "";
    if (typeaheadTimeoutRef.current) {
      clearTimeout(typeaheadTimeoutRef.current);
      typeaheadTimeoutRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const closeOnScroll = (event: Event) => {
      if (
        event.target instanceof Node &&
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const closeMenu = () => setOpen(false);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeMenu);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  const showMenu = () => {
    if (disabled || options.length === 0) return;
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(rect.width, window.innerWidth - 16);
    const menuHeight = Math.min(260, window.innerHeight - 16);
    const above =
      window.innerHeight - rect.bottom < menuHeight + 8 &&
      rect.top > menuHeight + 8;
    setActiveIndex(selectedIndex);
    setPosition({
      top: above ? rect.top - 8 : rect.bottom + 8,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      above,
    });
    setOpen(true);
  };

  const focusOption = (index: number) => {
    if (!options.length) return;
    const nextIndex = Math.max(0, Math.min(options.length - 1, index));
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };

  const chooseOption = (option: DropdownOption<T>) => {
    if (typeaheadTimeoutRef.current) {
      clearTimeout(typeaheadTimeoutRef.current);
      typeaheadTimeoutRef.current = null;
    }
    typeaheadRef.current = "";
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleNumericTypeahead = (digit: string) => {
    if (typeaheadTimeoutRef.current) {
      clearTimeout(typeaheadTimeoutRef.current);
      typeaheadTimeoutRef.current = null;
    }
    const findMatches = (query: string) =>
      options
        .map((option, index) => {
          const label = option.label.trim();
          const normalizedLabel = label.replace(/^0+(?=\d)/, "");
          return {
            option,
            index,
            exact: label === query || normalizedLabel === query,
            matches:
              label.startsWith(query) || normalizedLabel.startsWith(query),
          };
        })
        .filter((entry) => entry.matches);
    let buffer = `${typeaheadRef.current}${digit}`;
    let matches = findMatches(buffer);

    if (matches.length === 0) {
      buffer = digit;
      matches = findMatches(buffer);
    }
    typeaheadRef.current = buffer;
    if (matches.length === 0) return;

    const exactMatch = matches.find((entry) => entry.exact);
    const target = exactMatch ?? matches[0];
    if (!target) return;
    setActiveIndex(target.index);
    optionRefs.current[target.index]?.focus();

    if (exactMatch && matches.length === 1) {
      chooseOption(exactMatch.option);
      return;
    }

    typeaheadTimeoutRef.current = setTimeout(() => {
      const optionToChoose = exactMatch?.option ?? target.option;
      typeaheadRef.current = "";
      typeaheadTimeoutRef.current = null;
      chooseOption(optionToChoose);
    }, 700);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (numericTypeahead && /^\d$/.test(event.key)) {
      event.preventDefault();
      if (!open) showMenu();
      handleNumericTypeahead(event.key);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      showMenu();
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (numericTypeahead && /^\d$/.test(event.key)) {
      event.preventDefault();
      handleNumericTypeahead(event.key);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      focusOption(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusOption(activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOption(options.length - 1);
    }
  };

  return (
    <div className={cx("dropdown", className)}>
      <button
        ref={triggerRef}
        type="button"
        className={cx("dropdown-trigger", open && "dropdown-trigger-open")}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`dropdown-${id}`}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : showMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="dropdown-trigger-label">
          {selectedOption?.label ?? String(value)}
        </span>
        <ChevronDown className="dropdown-chevron" size={16} aria-hidden="true" />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          id={`dropdown-${id}`}
          className={cx("dropdown-menu", position.above && "dropdown-menu-above")}
          role="listbox"
          aria-label={ariaLabel}
          style={{
            top: position.top,
            left: position.left,
            width: position.width,
          }}
          onKeyDown={handleMenuKeyDown}
        >
          {options.map((option, index) => (
            <button
              key={String(option.value)}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              className="dropdown-option"
              role="option"
              aria-selected={option.value === value}
              onFocus={() => setActiveIndex(index)}
              onClick={() => chooseOption(option)}
            >
              <span>{option.label}</span>
              {option.value === value && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

export function MonthlyDueDayPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (day: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [viewingMonth, setViewingMonth] = useState(() =>
    getNextCalendarMonth(value),
  );
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    width: number;
    above: boolean;
  }>();
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const closeOnScroll = (event: Event) => {
      if (
        event.target instanceof Node &&
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const closeMenu = () => setOpen(false);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeMenu);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, [open]);

  const showPicker = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const above = spaceBelow < 360 && spaceAbove > spaceBelow;
    setViewingMonth(getNextCalendarMonth(value));
    setPosition({
      top: above ? rect.top - 8 : rect.bottom + 8,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      above,
    });
    setOpen(true);
  };

  const month = viewingMonth.getMonth();
  const year = viewingMonth.getFullYear();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(viewingMonth);
  const today = new Date();

  return (
    <div className="monthly-date-picker">
      <button
        ref={triggerRef}
        type="button"
        className={cx("dropdown-trigger", "monthly-date-trigger", open && "dropdown-trigger-open")}
        aria-label={`Due date: ${formatOrdinalDay(value)} of each month`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`due-day-picker-${id}`}
        onClick={() => (open ? setOpen(false) : showPicker())}
      >
        <CalendarDays size={15} className="monthly-date-icon" aria-hidden="true" />
        <span className="dropdown-trigger-label">{formatOrdinalDay(value)}</span>
        <ChevronDown className="dropdown-chevron" size={16} aria-hidden="true" />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          id={`due-day-picker-${id}`}
          className={cx("monthly-date-menu", position.above && "monthly-date-menu-above")}
          role="dialog"
          aria-label="Choose a monthly due day"
          style={{
            top: position.top,
            left: position.left,
            width: position.width,
          }}
        >
          <div className="monthly-date-heading">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous month"
              onClick={() => setViewingMonth((current) =>
                new Date(current.getFullYear(), current.getMonth() - 1, 1),
              )}
            >
              <ChevronLeft size={17} />
            </button>
            <strong>{monthLabel}</strong>
            <button
              type="button"
              className="icon-button"
              aria-label="Next month"
              onClick={() => setViewingMonth((current) =>
                new Date(current.getFullYear(), current.getMonth() + 1, 1),
              )}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <div className="monthly-date-weekdays" aria-hidden="true">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((weekday) => (
              <span key={weekday}>{weekday}</span>
            ))}
          </div>
          <div className="monthly-date-grid">
            {Array.from({ length: firstWeekday }, (_, index) => (
              <span key={`empty-${index}`} aria-hidden="true" />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const isToday =
                day === today.getDate() &&
                month === today.getMonth() &&
                year === today.getFullYear();
              return (
                <button
                  key={day}
                  type="button"
                  className={cx(
                    "monthly-date-day",
                    day === value && "monthly-date-day-selected",
                    isToday && "monthly-date-day-today",
                  )}
                  aria-label={`${monthLabel} ${day}`}
                  aria-pressed={day === value}
                  onClick={() => {
                    onChange(day);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <p className="monthly-date-note">
            Repeats monthly. Shorter months use their final day.
          </p>
        </div>,
        document.body,
      )}
    </div>
  );
}

function getNextCalendarMonth(day: number) {
  const today = new Date();
  for (let offset = 0; offset < 13; offset += 1) {
    const month = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    if (day <= daysInMonth && (offset > 0 || day >= today.getDate())) {
      return month;
    }
  }
  return new Date(today.getFullYear(), today.getMonth(), 1);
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
  const labels: Record<ReminderCategory, string> = {
    STAFF: "Staff salary",
    BILL: "Household bill",
    RENT: "Rent",
    UTILITIES: "Utilities",
    EDUCATION: "Education",
    INSURANCE: "Insurance",
    LOAN: "Loan / EMI",
    SUBSCRIPTION: "Subscription",
    OTHER: "Other",
  };
  return labels[category];
}

export const reminderCategoryOptions: DropdownOption<ReminderCategory>[] =
  REMINDER_CATEGORIES.map((value) => ({ value, label: categoryName(value) }));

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
      <LoaderCircle className="spin" size={30} />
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

const reminderCurrencies = [
  "USD",
  "INR",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "AED",
  "JPY",
] as const;

const reminderFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a payment name").max(120),
  category: z.enum(REMINDER_CATEGORIES),
  amount: z.number().finite().min(0, "Amount cannot be negative"),
  currency: z.enum(reminderCurrencies),
  dueDay: z.number().int().min(1).max(31),
  reminderDaysBefore: z.number().int().min(0).max(30),
  notificationTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().min(1).max(64),
});

type ReminderFormValues = z.infer<typeof reminderFormSchema>;

const currencyOptions: DropdownOption<ReminderFormValues["currency"]>[] = ([
  "INR",
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "AED",
  "JPY",
] as const).map((currency) => ({ value: currency, label: currency }));

const timezoneOptionsByCurrency: Record<
  ReminderFormValues["currency"],
  readonly DropdownOption<string>[]
> = {
  INR: [{ value: "Asia/Kolkata", label: "India Standard Time — Kolkata" }],
  USD: [
    { value: "America/New_York", label: "Eastern Time — New York" },
    { value: "America/Chicago", label: "Central Time — Chicago" },
    { value: "America/Denver", label: "Mountain Time — Denver" },
    { value: "America/Los_Angeles", label: "Pacific Time — Los Angeles" },
    { value: "America/Anchorage", label: "Alaska Time — Anchorage" },
    { value: "Pacific/Honolulu", label: "Hawaii Time — Honolulu" },
  ],
  EUR: [
    { value: "Europe/Paris", label: "Central European Time — Paris" },
    { value: "Europe/Berlin", label: "Central European Time — Berlin" },
    { value: "Europe/Rome", label: "Central European Time — Rome" },
    { value: "Europe/Madrid", label: "Central European Time — Madrid" },
    { value: "Europe/Amsterdam", label: "Central European Time — Amsterdam" },
    { value: "Europe/Athens", label: "Eastern European Time — Athens" },
    { value: "Europe/Helsinki", label: "Eastern European Time — Helsinki" },
    { value: "Europe/Dublin", label: "Irish Standard Time — Dublin" },
  ],
  GBP: [{ value: "Europe/London", label: "United Kingdom Time — London" }],
  CAD: [
    { value: "America/Toronto", label: "Eastern Time — Toronto" },
    { value: "America/Winnipeg", label: "Central Time — Winnipeg" },
    { value: "America/Edmonton", label: "Mountain Time — Edmonton" },
    { value: "America/Vancouver", label: "Pacific Time — Vancouver" },
    { value: "America/Halifax", label: "Atlantic Time — Halifax" },
    { value: "America/St_Johns", label: "Newfoundland Time — St. John's" },
  ],
  AUD: [
    { value: "Australia/Sydney", label: "Eastern Time — Sydney" },
    { value: "Australia/Melbourne", label: "Eastern Time — Melbourne" },
    { value: "Australia/Brisbane", label: "Queensland Time — Brisbane" },
    { value: "Australia/Adelaide", label: "Central Time — Adelaide" },
    { value: "Australia/Perth", label: "Western Time — Perth" },
    { value: "Australia/Darwin", label: "Northern Territory Time — Darwin" },
  ],
  SGD: [{ value: "Asia/Singapore", label: "Singapore Time — Singapore" }],
  AED: [{ value: "Asia/Dubai", label: "Gulf Standard Time — Dubai" }],
  JPY: [{ value: "Asia/Tokyo", label: "Japan Standard Time — Tokyo" }],
};

type ClockParts = {
  hour: number;
  minute: number;
  period: "AM" | "PM";
};

function parseClock(value: string): ClockParts {
  const [hours24, minute] = value.split(":").map(Number);
  return {
    hour: hours24 % 12 || 12,
    minute,
    period: hours24 >= 12 ? "PM" : "AM",
  };
}

export function formatClock(value: string): string {
  const { hour, minute, period } = parseClock(value);
  return `${hour}:${String(minute).padStart(2, "0")} ${period}`;
}

function to24HourClock({ hour, minute, period }: ClockParts): string {
  const hours24 = (hour % 12) + (period === "PM" ? 12 : 0);
  return `${String(hours24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function ReminderDialog({
  reminder,
  onClose,
}: {
  reminder?: Reminder;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const initialCurrency =
    reminderCurrencies.find((currency) => currency === reminder?.currency) ??
    "INR";
  const form = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderFormSchema),
    defaultValues: {
      title: reminder?.title ?? "",
      category: reminder?.category ?? "STAFF",
      amount: reminder?.amount ?? 0,
      currency: initialCurrency,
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
  const timeParts = parseClock(values.notificationTime);
  const currencyTimezones = timezoneOptionsByCurrency[values.currency];
  const timezoneOptions = currencyTimezones.some(
    (option) => option.value === values.timezone,
  )
    ? currencyTimezones
    : [
        ...currencyTimezones,
        {
          value: values.timezone,
          label: `Current timezone — ${values.timezone}`,
        },
      ];
  const updateTime = (next: Partial<ClockParts>) => {
    form.setValue(
      "notificationTime",
      to24HourClock({ ...timeParts, ...next }),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  return (
    <div className="modal-backdrop">
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="reminder-modal-title">
        <div className="modal-heading">
          <div>
            <div className="eyebrow">{reminder ? "Keep it up to date" : "Stay on top of it"}</div>
            <h2 id="reminder-modal-title">{reminder ? "Edit reminder" : "Add a reminder"}</h2>
            <p>Set the details and we’ll keep the schedule organized.</p>
          </div>
          <button type="button" className="icon-button close-button" onClick={onClose} aria-label="Close dialog"><X size={17} strokeWidth={2} /></button>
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
              <Dropdown
                value={values.category}
                options={reminderCategoryOptions}
                ariaLabel="Category"
                onChange={(category) =>
                  form.setValue("category", category, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
            </label>
            <label className="field">
              <span>Monthly amount</span>
              <input type="number" min="0" step="0.01" {...form.register("amount", { valueAsNumber: true })} />
              {form.formState.errors.amount && <small className="field-error">{form.formState.errors.amount.message}</small>}
            </label>
            <label className="field">
              <span>Currency</span>
              <Dropdown
                value={values.currency}
                options={currencyOptions}
                ariaLabel="Currency"
                onChange={(currency) => {
                  form.setValue("currency", currency, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  if (currency !== values.currency) {
                    form.setValue(
                      "timezone",
                      timezoneOptionsByCurrency[currency][0].value,
                      { shouldDirty: true, shouldValidate: true },
                    );
                  }
                }}
              />
            </label>
            <label className="field">
              <span>Due day</span>
              <MonthlyDueDayPicker
                value={values.dueDay}
                onChange={(day) =>
                  form.setValue("dueDay", day, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
            </label>
            <label className="field">
              <span>Remind me before</span>
              <Dropdown
                value={values.reminderDaysBefore}
                options={[0, 1, 2, 3, 5, 7, 14].map((days) => ({
                  value: days,
                  label:
                    days === 0
                      ? "On the due date"
                      : `${days} day${days > 1 ? "s" : ""} before`,
                }))}
                ariaLabel="Remind me before"
                onChange={(days) =>
                  form.setValue("reminderDaysBefore", days, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
            </label>
            <label className="field">
              <span>Notification time</span>
              <div className="time-picker">
                <Dropdown<number>
                  value={timeParts.hour}
                  numericTypeahead
                  options={Array.from({ length: 12 }, (_, index) => {
                    const hour = index + 1;
                    return {
                      value: hour,
                      label: String(hour).padStart(2, "0"),
                    };
                  })}
                  ariaLabel="Notification hour"
                  onChange={(hour) => updateTime({ hour })}
                />
                <Dropdown<number>
                  value={timeParts.minute}
                  numericTypeahead
                  options={Array.from({ length: 60 }, (_, minute) => ({
                    value: minute,
                    label: String(minute).padStart(2, "0"),
                  }))}
                  ariaLabel="Notification minute"
                  onChange={(minute) => updateTime({ minute })}
                />
                <Dropdown<"AM" | "PM">
                  value={timeParts.period}
                  options={[
                    { value: "AM", label: "AM" },
                    { value: "PM", label: "PM" },
                  ]}
                  ariaLabel="AM or PM"
                  onChange={(period) => updateTime({ period })}
                />
              </div>
            </label>
            <label className="field full-field">
              <span>Timezone</span>
              <Dropdown
                value={values.timezone}
                options={timezoneOptions}
                ariaLabel="Timezone"
                onChange={(timezone) =>
                  form.setValue("timezone", timezone, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
              {form.formState.errors.timezone && <small className="field-error">{form.formState.errors.timezone.message}</small>}
            </label>
          </div>
          <div className="notification-preview">
            <BellRing size={16} />
            <span>
              {daysBefore === 0
              ? `You’ll be reminded on each due date at ${formatClock(values.notificationTime)}.`
              : `You’ll be reminded ${daysBefore} day${daysBefore === 1 ? "" : "s"} before each due date at ${formatClock(values.notificationTime)}.`}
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
    mutationFn: () => remindersService.markPaid(reminderId, occurrence._id),
    onSuccess: () => {
      toast.success("Payment marked as paid");
      void refreshPaymentQueries(queryClient);
    },
    onError: (error) => toast.error(getApiError(error, "Could not update payment status.")),
  });
  const snooze = useMutation({
    mutationFn: (durationMinutes: number) => remindersService.snooze(reminderId, durationMinutes, occurrence._id),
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
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !actionMenuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  if (["PAID", "CANCELLED"].includes(occurrence.status)) return null;
  return (
    <div className="action-menu-wrap" ref={actionMenuRef}>
      <button ref={triggerRef} className="icon-button action-menu-trigger" type="button" aria-label="Payment actions" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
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
