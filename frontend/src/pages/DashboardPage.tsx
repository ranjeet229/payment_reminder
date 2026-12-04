import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Plus,
  TrendingUp,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Button,
  CategoryIcon,
  EmptyState,
  ErrorState,
  formatDateKey,
  formatDate,
  formatMoney,
  formatRelativeDateKey,
  LoadingState,
  MetricCard,
  PageHeader,
  PaymentActions,
  StatusBadge,
} from "../components/ui";
import { useAddReminder } from "../App";
import {
  fetchAllReminders,
  fetchPaymentHistory,
  remindersService,
} from "../services/reminders";
import { usersService } from "../services/users";
import type { Occurrence, Reminder } from "../types";

function getReminderId(occurrence: Occurrence) {
  return typeof occurrence.reminderId === "string"
    ? occurrence.reminderId
    : occurrence.reminderId._id;
}

function getPopulatedReminder(occurrence: Occurrence): Pick<
  Reminder,
  "_id" | "title" | "category" | "amount" | "currency"
> | null {
  return typeof occurrence.reminderId === "string" ? null : occurrence.reminderId;
}

function MonthlyCommitments({ reminders }: { reminders: Reminder[] }) {
  const currencies = Array.from(new Set(reminders.map((reminder) => reminder.currency)));
  const byCurrency = currencies.map((currency) => {
    const currencyReminders = reminders.filter((reminder) => reminder.currency === currency);
    return {
      currency,
      staff: currencyReminders
        .filter((reminder) => reminder.category === "STAFF")
        .reduce((sum, reminder) => sum + reminder.amount, 0),
      household: currencyReminders
        .filter((reminder) => reminder.category === "BILL")
        .reduce((sum, reminder) => sum + reminder.amount, 0),
      other: currencyReminders
        .filter((reminder) => reminder.category !== "STAFF" && reminder.category !== "BILL")
        .reduce((sum, reminder) => sum + reminder.amount, 0),
    };
  });
  const staff = reminders
    .filter((reminder) => reminder.isActive && reminder.category === "STAFF")
    .reduce((sum, reminder) => sum + reminder.amount, 0);
  const household = reminders
    .filter((reminder) => reminder.isActive && reminder.category === "BILL")
    .reduce((sum, reminder) => sum + reminder.amount, 0);
  const other = reminders
    .filter((reminder) => reminder.isActive && reminder.category !== "STAFF" && reminder.category !== "BILL")
    .reduce((sum, reminder) => sum + reminder.amount, 0);
  const currency = currencies[0] ?? "INR";
  const chartData = [
    { name: "Staff", amount: staff },
    { name: "Household", amount: household },
    { name: "Other", amount: other },
  ];
  const total = staff + household + other;
  return (
    <section className="panel commitment-panel">
      <div className="panel-heading">
        <div><h2>Monthly commitments</h2><p>Your recurring payment mix</p></div>
        <span className="panel-icon"><TrendingUp size={17} /></span>
      </div>
      <div className="chart-total">
        <strong>{currencies.length > 1 ? "Multiple currencies" : formatMoney(total, currency)}</strong>
        <span>{currencies.length > 1 ? "Shown separately; no currency conversion" : "per month across active reminders"}</span>
      </div>
      {currencies.length > 1 ? (
        <div className="currency-breakdown">
          {byCurrency.map((amounts) => (
            <div className="currency-breakdown-row" key={amounts.currency}>
              <strong>{amounts.currency}</strong>
              <span>Staff <b>{formatMoney(amounts.staff, amounts.currency)}</b></span>
              <span>Household <b>{formatMoney(amounts.household, amounts.currency)}</b></span>
              <span>Other <b>{formatMoney(amounts.other, amounts.currency)}</b></span>
            </div>
          ))}
        </div>
      ) : total > 0 ? (
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={chartData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="staffFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4568e8" stopOpacity={0.19} />
                  <stop offset="95%" stopColor="#4568e8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#edf0f5" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#8790a0", fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8790a0", fontSize: 12 }} />
              <Tooltip formatter={(value) => formatMoney(Number(value), currency)} />
              <Area type="monotone" dataKey="amount" stroke="#4568e8" fill="url(#staffFill)" strokeWidth={2.5} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="chart-empty">Add an active reminder to see your monthly breakdown.</div>
      )}
      <div className="chart-legend">
        <span><i className="legend-dot legend-blue" />Staff <strong>{formatMoney(staff, currency)}</strong></span>
        <span><i className="legend-dot legend-violet" />Household <strong>{formatMoney(household, currency)}</strong></span>
        <span><i className="legend-dot legend-amber" />Other <strong>{formatMoney(other, currency)}</strong></span>
      </div>
    </section>
  );
}

function UpcomingPreview({ occurrences }: { occurrences: Occurrence[] }) {
  if (!occurrences.length) {
    return (
      <EmptyState
        title="Your schedule is clear"
        description="There are no upcoming payments in the next 30 days."
        action={<Link className="text-link" to="/dashboard/reminders">View all reminders <ArrowRight size={14} /></Link>}
      />
    );
  }
  return (
    <div className="upcoming-preview-list">
      {occurrences.slice(0, 5).map((occurrence) => {
        const reminder = getPopulatedReminder(occurrence);
        if (!reminder) return null;
        return (
          <div className="upcoming-preview-row" key={occurrence._id}>
            <span className="payment-avatar"><CategoryIcon title={reminder.title} category={reminder.category} /></span>
            <div className="upcoming-preview-copy">
              <strong>{reminder.title}</strong>
              <span>{occurrence.status === "SNOOZED"
                ? `Snoozed until ${formatDate(occurrence.snoozedUntil ?? occurrence.scheduledAt)}`
                : <>{formatDateKey(occurrence.dueDateKey)} <span className="inline-dot">·</span> {formatRelativeDateKey(occurrence.dueDateKey)}</>}</span>
            </div>
            <div className="upcoming-preview-amount">
              <strong>{formatMoney(reminder.amount, reminder.currency)}</strong>
              <StatusBadge status={occurrence.status} />
            </div>
            <PaymentActions reminderId={getReminderId(occurrence)} occurrence={occurrence} />
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  const openAddReminder = useAddReminder();
  const user = useQuery({ queryKey: ["user"], queryFn: usersService.me });
  const reminders = useQuery({ queryKey: ["reminders", "all"], queryFn: fetchAllReminders });
  const upcoming = useQuery({ queryKey: ["upcoming"], queryFn: remindersService.upcoming });
  const history = useQuery({ queryKey: ["payment-history"], queryFn: fetchPaymentHistory });

  if (reminders.isLoading || upcoming.isLoading || history.isLoading) return <LoadingState />;
  const firstError = reminders.error ?? upcoming.error ?? history.error ?? user.error;
  if (firstError) {
    return <ErrorState message="Unable to load your payment overview. Please try again." retry={() => {
      void reminders.refetch();
      void upcoming.refetch();
      void history.refetch();
      void user.refetch();
    }} />;
  }

  const allReminders = reminders.data ?? [];
  const active = allReminders.filter((reminder) => reminder.isActive);
  const amountByCurrency = (rows: Array<{ reminder: Reminder }>) => {
    const totals = new Map<string, number>();
    rows.forEach(({ reminder }) => totals.set(
      reminder.currency,
      (totals.get(reminder.currency) ?? 0) + reminder.amount,
    ));
    return totals;
  };
  const activeByCurrency = amountByCurrency(active.map((reminder) => ({ reminder })));
  const nextPayments = upcoming.data ?? [];
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const paidThisMonth = (history.data ?? []).filter(({ occurrence }) =>
    occurrence.status === "PAID" && occurrence.paidAt &&
    new Date(occurrence.paidAt) >= monthStart,
  );
  const paidByCurrency = amountByCurrency(paidThisMonth);
  const currency = activeByCurrency.keys().next().value ?? allReminders[0]?.currency ?? "INR";
  const activeCurrencies = Array.from(activeByCurrency.keys());
  const paidCurrencies = Array.from(paidByCurrency.keys());
  const monthlyValue = activeCurrencies.length > 1
    ? "Multiple"
    : formatMoney(activeByCurrency.get(currency) ?? 0, currency);
  const paidValue = paidCurrencies.length > 1
    ? "Multiple"
    : formatMoney(paidByCurrency.get(paidCurrencies[0] ?? currency) ?? 0, paidCurrencies[0] ?? currency);
  const displayName = user.data?.name ?? "there";

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="YOUR HOME"
        title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, ${displayName}`}
        description="Here's your monthly payment overview."
        action={<Button onClick={openAddReminder}><Plus size={16} /> Add reminder</Button>}
      />

      <section className="metrics-grid" aria-label="Monthly payment summary">
        <MetricCard label="Monthly commitments" value={monthlyValue} detail={activeCurrencies.length > 1 ? "Currencies shown separately" : "Across active reminders"} icon={<CircleDollarSign size={19} />} tone="blue" />
        <MetricCard label="Active reminders" value={String(active.length)} detail={`${allReminders.length - active.length} paused`} icon={<BellIcon />} tone="violet" />
        <MetricCard label="Upcoming payments" value={String(nextPayments.length)} detail="Due in the next 30 days" icon={<Clock3 size={19} />} tone="amber" />
        <MetricCard label="Paid this month" value={paidValue} detail={`${paidThisMonth.length} occurrence${paidThisMonth.length === 1 ? "" : "s"} marked paid${paidCurrencies.length > 1 ? " · not converted" : ""}`} icon={<CheckCircle2 size={19} />} tone="green" />
      </section>

      <section className="dashboard-grid">
        <MonthlyCommitments reminders={active} />
        <section className="panel upcoming-panel">
          <div className="panel-heading">
            <div><h2>Coming up</h2><p>Your next payment dates</p></div>
            <Link to="/dashboard/upcoming" className="text-link">View schedule <ArrowRight size={14} /></Link>
          </div>
          <UpcomingPreview occurrences={nextPayments} />
        </section>
      </section>

      <section className="panel activity-panel">
        <div className="panel-heading">
          <div><h2>Recent payment activity</h2><p>Payment completion from your occurrence history</p></div>
          <Link to="/dashboard/history" className="text-link">View history <ArrowRight size={14} /></Link>
        </div>
        {(history.data ?? []).filter((row) => row.occurrence.status === "PAID").slice(0, 4).length ? (
          <div className="activity-list">
            {(history.data ?? []).filter((row) => row.occurrence.status === "PAID").slice(0, 4).map(({ reminder, occurrence }) => (
              <div className="activity-row" key={occurrence._id}>
                <span className="activity-check"><CheckCircle2 size={17} /></span>
                <div><strong>{reminder.title}</strong><span>Marked paid on {occurrence.paidAt ? formatDate(occurrence.paidAt) : formatDateKey(occurrence.dueDateKey)}</span></div>
                <strong className="activity-amount">{formatMoney(reminder.amount, reminder.currency)}</strong>
              </div>
            ))}
          </div>
        ) : (
          <div className="activity-empty">
            <span className="empty-check"><CheckCircle2 size={18} /></span>
            <div><strong>No completed payments yet</strong><span>When you mark an occurrence as paid, it will show up here.</span></div>
          </div>
        )}
      </section>
      <p className="dashboard-footnote"><Banknote size={14} /> Monthly commitments reflect active recurring reminders. Payment totals use their configured currencies.</p>
    </div>
  );
}

function BellIcon() {
  return <Clock3 size={19} />;
}
