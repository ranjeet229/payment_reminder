import { ArrowDownToLine, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  CategoryIcon,
  EmptyState,
  ErrorState,
  formatDateKey,
  formatDate,
  formatMoney,
  LoadingState,
  PageHeader,
  PaymentActions,
  StatusBadge,
  categoryName,
} from "../components/ui";
import { fetchPaymentHistory } from "../services/reminders";

const filters = [
  { value: "ALL", label: "All" },
  { value: "PAID", label: "Paid" },
  { value: "PENDING", label: "Pending" },
  { value: "SENT", label: "Sent" },
  { value: "FAILED", label: "Failed" },
  { value: "CANCELLED", label: "Cancelled" },
] as const;

export default function HistoryPage() {
  const [status, setStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const history = useQuery({
    queryKey: ["payment-history"],
    queryFn: fetchPaymentHistory,
  });

  const visible = useMemo(() => (history.data ?? []).filter(({ reminder, occurrence }) => {
    const matchesStatus = status === "ALL" || occurrence.status === status;
    const matchesSearch = `${reminder.title} ${categoryName(reminder.category)}`
      .toLowerCase().includes(search.trim().toLowerCase());
    return matchesStatus && matchesSearch;
  }), [history.data, search, status]);

  if (history.isLoading) return <LoadingState label="Gathering payment history…" />;
  if (history.error) {
    return <ErrorState message="Unable to load payment history. Please try again." retry={() => void history.refetch()} />;
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="YOUR RECORD"
        title="Payment history"
        description="Review payments due through today and notification delivery. Future scheduled payments are on Upcoming."
      />
      <section className="panel history-panel">
        <div className="history-toolbar">
          <div className="history-tabs" role="tablist" aria-label="Filter payment history">
            {filters.map((filter) => (
              <button
                type="button"
                role="tab"
                aria-selected={status === filter.value}
                className={status === filter.value ? "history-tab history-tab-active" : "history-tab"}
                key={filter.value}
                onClick={() => setStatus(filter.value)}
              >
                {filter.label}
                {filter.value === "ALL" && <span className="tab-count">{history.data?.length ?? 0}</span>}
              </button>
            ))}
          </div>
          <label className="search-field history-search">
            <Search size={16} />
            <input aria-label="Search payment history" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search payments…" />
          </label>
        </div>
        {visible.length ? (
          <>
            <div className="history-table-wrap">
              <table className="history-table">
                <thead><tr><th>Payment</th><th>Due date</th><th>Amount</th><th>Payment status</th><th>Notification delivery</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {visible.map(({ reminder, occurrence, notification }) => (
                    <tr key={occurrence._id}>
                      <td><div className="table-payment"><span className="payment-avatar"><CategoryIcon title={reminder.title} category={reminder.category} /></span><span><strong>{reminder.title}</strong><small>{categoryName(reminder.category)}</small></span></div></td>
                      <td>{formatDateKey(occurrence.dueDateKey)}</td>
                      <td><strong className="table-amount">{formatMoney(reminder.amount, reminder.currency)}</strong></td>
                      <td><StatusBadge status={occurrence.status} /></td>
                      <td>
                        {notification
                          ? <div className="notification-cell"><StatusBadge status={notification.status} /><small>{notification.channel} · {formatDate(notification.timestamp, { year: undefined })}</small>{notification.error && <small className="notification-error-detail" title={notification.error}>{notification.error}</small>}</div>
                          : <span className="not-recorded">No delivery record</span>}
                      </td>
                      <td><PaymentActions reminderId={reminder._id} occurrence={occurrence} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="history-note"><ArrowDownToLine size={14} /> Payment status and notification delivery are shown separately. A sent notification does not mean a payment was completed.</div>
          </>
        ) : (
          <EmptyState
            title={search || status !== "ALL" ? "No matching payment records" : "No payment history yet"}
            description={search || status !== "ALL" ? "Try a different search or status filter." : "Payment activity appears here as occurrences become due. Future schedules are listed in Upcoming."}
          />
        )}
      </section>
    </div>
  );
}
