import {
  Activity,
  BellRing,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  Menu,
  Plus,
  Settings2,
  X,
} from "lucide-react";
import {
  Component,
  createContext,
  lazy,
  Suspense,
  useContext,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button, LoadingState, ReminderDialog, cx } from "./components/ui";
import { usersService } from "./services/users";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const RemindersPage = lazy(() => import("./pages/RemindersPage"));
const UpcomingPage = lazy(() => import("./pages/UpcomingPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

const AddReminderContext = createContext<(() => void) | null>(null);

export function useAddReminder() {
  const open = useContext(AddReminderContext);
  if (!open) throw new Error("useAddReminder must be used inside the application layout");
  return open;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("PayPing UI error", error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="fatal-error">
          <div className="state-icon"><CircleHelp size={22} /></div>
          <h1>Something didn’t load as expected</h1>
          <p>Refresh the page to try again. Your saved reminders are safe.</p>
          <Button onClick={() => window.location.reload()}>Refresh PayPing</Button>
        </main>
      );
    }
    return this.props.children;
  }
}

const navItems = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/reminders", label: "All reminders", icon: BellRing },
  { to: "/upcoming", label: "Upcoming payments", icon: CalendarDays },
  { to: "/history", label: "Payment history", icon: Activity },
];

function PageTitle() {
  const location = useLocation();
  const current = navItems.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );
  return current?.label ?? "Settings";
}

function AppLayout() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const user = useQuery({ queryKey: ["user"], queryFn: usersService.me });
  const openAddReminder = () => setDialogOpen(true);

  return (
    <AddReminderContext.Provider value={openAddReminder}>
      <div className="app-shell">
        {mobileNavOpen && <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
        <aside className={cx("sidebar", mobileNavOpen && "sidebar-open")}>
          <Link to="/" className="brand" onClick={() => setMobileNavOpen(false)}>
            <span className="brand-mark"><BellRing size={18} /></span>
            <span><strong>PayPing</strong><small>Monthly payment manager</small></span>
            <button type="button" className="icon-button mobile-close" aria-label="Close menu" onClick={(event) => { event.preventDefault(); setMobileNavOpen(false); }}><X size={18} /></button>
          </Link>
          <div className="sidebar-label">Workspace</div>
          <nav className="side-nav" aria-label="Main navigation">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => cx("nav-link", isActive && "nav-link-active")}
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{label}</span>
                {label === "Upcoming payments" && <span className="nav-trailing"><Clock3 size={14} /></span>}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="help-card">
              <span className="help-icon"><CircleHelp size={16} /></span>
              <div><strong>Need a hand?</strong><small>Manage your monthly routine</small></div>
            </div>
            <NavLink to="/settings" className={({ isActive }) => cx("nav-link settings-link", isActive && "nav-link-active")} onClick={() => setMobileNavOpen(false)}>
              <Settings2 size={18} strokeWidth={1.8} /><span>Settings</span>
            </NavLink>
            <div className="sidebar-user">
              <span className="user-avatar">{user.data?.name?.slice(0, 1).toUpperCase() ?? "P"}</span>
              <span className="user-copy"><strong>{user.error ? "Profile unavailable" : user.data?.name ?? "Demo workspace"}</strong><small>{user.error ? "Unable to load profile" : user.data?.email ?? "PayPing demo account"}</small></span>
              <ChevronDown size={16} className="user-chevron" />
            </div>
          </div>
        </aside>
        <main className="main-shell">
          <header className="topbar">
            <div className="topbar-title">
              <button type="button" className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
              <span className="breadcrumb-muted">Workspace</span><span className="breadcrumb-slash">/</span><strong><PageTitle /></strong>
            </div>
            <div className="topbar-actions">
              <span className="demo-pill"><span /> Demo mode</span>
              <Button className="top-add-button" onClick={openAddReminder}><Plus size={16} /> Add reminder</Button>
            </div>
          </header>
          <div className="main-content">
            <Suspense fallback={<LoadingState />}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/reminders" element={<RemindersPage />} />
                <Route path="/upcoming" element={<UpcomingPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
          <footer className="app-footer">
            <span>PayPing <span className="footer-dot">·</span> Never miss a payment. Stay in control.</span>
            <span className="footer-api">Connected to your reminder API</span>
          </footer>
        </main>
        {dialogOpen && <ReminderDialog onClose={() => setDialogOpen(false)} />}
      </div>
    </AddReminderContext.Provider>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppLayout />
    </AppErrorBoundary>
  );
}
