import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Button,
  CategoryIcon,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  formatMoney,
  LoadingState,
  PageHeader,
  ReminderDialog,
  categoryName,
  cx,
} from "../components/ui";
import { useAddReminder } from "../App";
import { getApiError } from "../services/api";
import { remindersService } from "../services/reminders";
import type { Reminder } from "../types";

const PAGE_SIZE = 8;

export default function RemindersPage() {
  const queryClient = useQueryClient();
  const openAddReminder = useAddReminder();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "dueDay" | "title" | "amount">("dueDay");
  const [page, setPage] = useState(1);
  const [editReminder, setEditReminder] = useState<Reminder>();
  const [deleteReminder, setDeleteReminder] = useState<Reminder>();

  const filters = useMemo(() => ({
    page,
    limit: PAGE_SIZE,
    search: search.trim() || undefined,
    category: category ? category as "STAFF" | "BILL" : undefined,
    isActive: activeFilter ? activeFilter === "active" : undefined,
    sortBy,
    sortOrder: sortBy === "createdAt" ? "desc" as const : "asc" as const,
  }), [page, search, category, activeFilter, sortBy]);

  const reminders = useQuery({
    queryKey: ["reminders", filters],
    queryFn: () => remindersService.list(filters),
    placeholderData: (previous) => previous,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      remindersService.setActive(id, isActive),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reminders"] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming"] }),
      ]);
      toast.success(variables.isActive ? "Reminder activated" : "Reminder paused");
    },
    onError: (error) => toast.error(getApiError(error, "Unable to update reminder status.")),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => remindersService.remove(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reminders"] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming"] }),
        queryClient.invalidateQueries({ queryKey: ["payment-history"] }),
      ]);
      toast.success("Reminder deleted. Future occurrences were cancelled.");
      setDeleteReminder(undefined);
    },
    onError: (error) => toast.error(getApiError(error, "Unable to delete reminder.")),
  });

  if (reminders.isLoading) return <LoadingState label="Loading your reminders…" />;
  if (reminders.error) return <ErrorState message="Unable to load reminders. Please try again." retry={() => void reminders.refetch()} />;
  const data = reminders.data;
  const items = data?.items ?? [];

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="YOUR SCHEDULE"
        title="All reminders"
        description="A clear view of every recurring payment you manage."
        action={<Button onClick={openAddReminder}><Plus size={16} /> Add reminder</Button>}
      />
      <section className="panel reminder-panel">
        <div className="reminder-toolbar">
          <label className="search-field">
            <Search size={16} />
            <input aria-label="Search reminders" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search payments…" />
            {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>×</button>}
          </label>
          <div className="toolbar-filters">
            <select aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
              <option value="">All categories</option>
              <option value="STAFF">Staff salary</option>
              <option value="BILL">Household bill</option>
            </select>
            <select aria-label="Filter by status" value={activeFilter} onChange={(event) => { setActiveFilter(event.target.value); setPage(1); }}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
            </select>
            <select aria-label="Sort reminders" value={sortBy} onChange={(event) => { setSortBy(event.target.value as typeof sortBy); setPage(1); }}>
              <option value="dueDay">Due day</option>
              <option value="title">Name</option>
              <option value="amount">Amount</option>
              <option value="createdAt">Recently added</option>
            </select>
          </div>
        </div>
        {items.length > 0 ? (
          <>
            <div className="reminder-table-wrap">
              <table className="reminder-table">
                <thead><tr><th>Payment</th><th>Category</th><th>Monthly amount</th><th>Due</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {items.map((reminder) => (
                    <ReminderTableRow
                      key={reminder._id}
                      reminder={reminder}
                      busy={statusMutation.isPending}
                      onEdit={() => setEditReminder(reminder)}
                      onToggle={() => statusMutation.mutate({ id: reminder._id, isActive: !reminder.isActive })}
                      onDelete={() => setDeleteReminder(reminder)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>{data?.pagination.total ?? 0} reminder{data?.pagination.total === 1 ? "" : "s"}</span>
              <div>
                <span>Page {data?.pagination.page ?? 1} of {Math.max(data?.pagination.pages ?? 1, 1)}</span>
                <button type="button" className="icon-button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label="Previous page"><ChevronLeft size={17} /></button>
                <button type="button" className="icon-button" disabled={page >= (data?.pagination.pages ?? 1)} onClick={() => setPage((value) => value + 1)} aria-label="Next page"><ChevronRight size={17} /></button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title={search || category || activeFilter ? "No reminders match your filters" : "No reminders yet"}
            description={search || category || activeFilter ? "Try changing the search or filters to find what you’re looking for." : "Start by adding your first monthly salary or household bill reminder."}
            action={search || category || activeFilter
              ? <Button variant="secondary" onClick={() => { setSearch(""); setCategory(""); setActiveFilter(""); }}>Clear filters</Button>
              : <Button onClick={openAddReminder}><Plus size={16} /> Create your first reminder</Button>}
          />
        )}
      </section>
      {editReminder && <ReminderDialog reminder={editReminder} onClose={() => setEditReminder(undefined)} />}
      {deleteReminder && (
        <ConfirmDialog
          title={`Delete ${deleteReminder.title}?`}
          description="This reminder will be removed and its future pending payments will be cancelled. Previous payment history is kept."
          confirmLabel="Delete reminder"
          danger
          busy={deleteMutation.isPending}
          onCancel={() => setDeleteReminder(undefined)}
          onConfirm={() => deleteMutation.mutate(deleteReminder._id)}
        />
      )}
    </div>
  );
}

function ReminderTableRow({
  reminder,
  busy,
  onEdit,
  onToggle,
  onDelete,
}: {
  reminder: Reminder;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <tr>
      <td>
        <div className="table-payment">
          <span className="payment-avatar"><CategoryIcon title={reminder.title} category={reminder.category} /></span>
          <span><strong>{reminder.title}</strong><small>Remind {reminder.reminderDaysBefore === 0 ? "on due date" : `${reminder.reminderDaysBefore} day${reminder.reminderDaysBefore === 1 ? "" : "s"} before`} · {reminder.notificationTime}</small></span>
        </div>
      </td>
      <td><span className="category-label">{categoryName(reminder.category)}</span></td>
      <td><strong className="table-amount">{formatMoney(reminder.amount, reminder.currency)}</strong></td>
      <td><span className="due-day">Every month, {reminder.dueDay}{ordinal(reminder.dueDay)}</span></td>
      <td><button type="button" className={cx("toggle-status", reminder.isActive && "toggle-on")} onClick={onToggle} disabled={busy} aria-label={`${reminder.isActive ? "Pause" : "Activate"} ${reminder.title}`}><span />{reminder.isActive ? "Active" : "Paused"}</button></td>
      <td className="table-actions-cell">
        <div className="action-menu-wrap">
          <button type="button" className="icon-button action-menu-trigger" aria-label={`Actions for ${reminder.title}`} aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal size={18} /></button>
          {open && <div className="action-menu">
            <button type="button" onClick={() => { setOpen(false); onEdit(); }}><Pencil size={15} /> Edit reminder</button>
            <button type="button" onClick={() => { setOpen(false); onToggle(); }}><span className="menu-status-dot" />{reminder.isActive ? "Pause reminder" : "Activate reminder"}</button>
            <button type="button" className="menu-danger" onClick={() => { setOpen(false); onDelete(); }}><Trash2 size={15} /> Delete reminder</button>
          </div>}
        </div>
      </td>
    </tr>
  );
}

function ordinal(day: number) {
  if (day > 10 && day < 14) return "th";
  return ["th", "st", "nd", "rd"][day % 10] || "th";
}
