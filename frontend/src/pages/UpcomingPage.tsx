import { CalendarDays, ChevronLeft, ChevronRight, List, PanelTop, Plus } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Button,
  CategoryIcon,
  EmptyState,
  ErrorState,
  dateFromKey,
  formatDate,
  formatDateKey,
  formatMoney,
  formatRelativeDateKey,
  LoadingState,
  PageHeader,
  PaymentActions,
  StatusBadge,
} from "../components/ui";
import { useAddReminder } from "../App";
import { remindersService } from "../services/reminders";
import type { Occurrence, Reminder } from "../types";

type PopulatedReminder = Pick<
  Reminder,
  "_id" | "title" | "category" | "amount" | "currency"
>;

function populatedReminder(occurrence: Occurrence): PopulatedReminder | null {
  return typeof occurrence.reminderId === "string" ? null : occurrence.reminderId;
}

function occurrenceReminderId(occurrence: Occurrence) {
  return typeof occurrence.reminderId === "string"
    ? occurrence.reminderId
    : occurrence.reminderId._id;
}

export default function UpcomingPage() {
  const openAddReminder = useAddReminder();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [monthOffset, setMonthOffset] = useState(0);
  const upcoming = useQuery({ queryKey: ["upcoming"], queryFn: remindersService.upcoming });
  const items = (upcoming.data ?? []).filter((item) => populatedReminder(item));
  const displayedMonth = new Date();
  displayedMonth.setDate(1);
  displayedMonth.setMonth(displayedMonth.getMonth() + monthOffset);
  const visibleItems = useMemo(() => items.filter((occurrence) => {
    const date = dateFromKey(occurrence.dueDateKey);
    return date.getFullYear() === displayedMonth.getFullYear() && date.getMonth() === displayedMonth.getMonth();
  }), [items, displayedMonth.getFullYear(), displayedMonth.getMonth()]);

  if (upcoming.isLoading) return <LoadingState label="Loading your upcoming payments…" />;
  if (upcoming.error) return <ErrorState message="Unable to load upcoming payments. Please try again." retry={() => void upcoming.refetch()} />;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="PLAN AHEAD"
        title="Upcoming payments"
        description="A 30-day look at what’s coming up, straight from your payment schedule."
        action={<Button onClick={openAddReminder}><Plus size={16} /> Add reminder</Button>}
      />
      <div className="schedule-summary">
        <div className="schedule-summary-icon"><CalendarDays size={20} /></div>
        <div><strong>{items.length} scheduled occurrence{items.length === 1 ? "" : "s"}</strong><span>Upcoming in the next 30 days</span></div>
        <div className="schedule-summary-note">Monthly occurrences are shown separately from recurring reminder amounts.</div>
      </div>
      <section className="panel schedule-panel">
        <div className="schedule-toolbar">
          <div className="month-picker">
            <button type="button" className="icon-button" disabled={monthOffset <= 0} onClick={() => setMonthOffset((offset) => Math.max(0, offset - 1))} aria-label="Previous month"><ChevronLeft size={17} /></button>
            <strong>{displayedMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong>
            <button type="button" className="icon-button" disabled={monthOffset >= 1} onClick={() => setMonthOffset((offset) => Math.min(1, offset + 1))} aria-label="Next month"><ChevronRight size={17} /></button>
          </div>
          <div className="view-switch" role="group" aria-label="Schedule view">
            <button className={view === "list" ? "view-selected" : ""} type="button" onClick={() => setView("list")}><List size={15} /> List</button>
            <button className={view === "calendar" ? "view-selected" : ""} type="button" onClick={() => setView("calendar")}><PanelTop size={15} /> Calendar</button>
          </div>
        </div>
        {visibleItems.length === 0 ? (
          <EmptyState
            title={monthOffset === 0 ? "Nothing due this month" : "No payments in this period"}
            description="Your upcoming schedule will appear here as soon as there are occurrences to show."
            action={<Button variant="secondary" onClick={openAddReminder}><Plus size={16} /> Add a reminder</Button>}
          />
        ) : view === "calendar" ? (
          <CalendarView month={displayedMonth} occurrences={visibleItems} />
        ) : (
          <div className="schedule-list">
            {visibleItems.map((occurrence) => {
              const reminder = populatedReminder(occurrence);
              if (!reminder) return null;
              return (
                <article className="schedule-item" key={occurrence._id}>
                  <div className="schedule-date-block">
                    <span>{new Date(occurrence.dueDate).toLocaleDateString(undefined, { month: "short" })}</span>
                    <strong>{new Date(occurrence.dueDate).getDate()}</strong>
                  </div>
                  <span className="payment-avatar"><CategoryIcon title={reminder.title} category={reminder.category} /></span>
                  <div className="schedule-item-copy">
                    <strong>{reminder.title}</strong>
                    <span>{occurrence.status === "SNOOZED"
                      ? `Snoozed until ${formatDate(occurrence.snoozedUntil ?? occurrence.scheduledAt)}`
                      : <>{formatRelativeDateKey(occurrence.dueDateKey)} <span className="inline-dot">·</span> Due {formatDateKey(occurrence.dueDateKey)}</>}</span>
                  </div>
                  <div className="schedule-item-amount">
                    <strong>{formatMoney(reminder.amount, reminder.currency)}</strong>
                    <span>monthly</span>
                  </div>
                  <StatusBadge status={occurrence.status} />
                  <PaymentActions reminderId={occurrenceReminderId(occurrence)} occurrence={occurrence} />
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function CalendarView({ month, occurrences }: { month: Date; occurrences: Occurrence[] }) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leading = firstDay.getDay();
  const cells = Array.from({ length: Math.ceil((leading + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - leading + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });
  const byDay = new Map<number, Occurrence[]>();
  for (const occurrence of occurrences) {
    const day = dateFromKey(occurrence.dueDateKey).getDate();
    byDay.set(day, [...(byDay.get(day) ?? []), occurrence]);
  }
  return (
    <div className="calendar-wrap">
      <div className="calendar-grid calendar-weekdays">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="calendar-grid calendar-days">
        {cells.map((day, index) => (
          <div className={`calendar-cell ${day ? "" : "calendar-cell-muted"}`} key={`${day ?? "blank"}-${index}`}>
            {day && <><span className="calendar-day-number">{day}</span>{(byDay.get(day) ?? []).map((occurrence) => {
              const reminder = populatedReminder(occurrence);
              if (!reminder) return null;
              return <div className="calendar-event" key={occurrence._id}><i />{reminder.title}<strong>{formatMoney(reminder.amount, reminder.currency)}</strong></div>;
            })}</>}
          </div>
        ))}
      </div>
    </div>
  );
}
