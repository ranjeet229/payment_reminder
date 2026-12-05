import {
  Activity,
  BellRing,
  CalendarDays,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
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
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button, ErrorState, LoadingState, ReminderDialog, cx } from "./components/ui";
import { NotificationCenter } from "./components/NotificationCenter";
import { authService } from "./services/auth";
import { isUnauthorized, getApiError } from "./services/api";
import { usersService } from "./services/users";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const RemindersPage = lazy(() => import("./pages/RemindersPage"));
const UpcomingPage = lazy(() => import("./pages/UpcomingPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const HomePage = lazy(() => import("./pages/HomePage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));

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
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/dashboard/reminders", label: "All reminders", icon: BellRing },
  { to: "/dashboard/upcoming", label: "Upcoming payments", icon: CalendarDays },
  { to: "/dashboard/history", label: "Payment history", icon: Activity },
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
  const userInitials = user.data?.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "P";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: authService.logout,
    onSuccess: async () => {
      await queryClient.clear();
      toast.success("You’ve signed out");
      navigate("/signin", { replace: true });
    },
    onError: (error) => toast.error(getApiError(error, "Unable to sign out.")),
  });
  const openAddReminder = () => setDialogOpen(true);

  return (
    <AddReminderContext.Provider value={openAddReminder}>
      <div className="app-shell">
        {mobileNavOpen && <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
        <aside className={cx("sidebar", mobileNavOpen && "sidebar-open")}>
          <Link to="/dashboard" className="brand" onClick={() => setMobileNavOpen(false)}>
            <span className="brand-mark"><BellRing size={18} /></span>
            <span><strong>PayPing</strong><small>Monthly payment manager</small></span>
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
            <NavLink to="/dashboard/settings" className={({ isActive }) => cx("nav-link settings-link", isActive && "nav-link-active")} onClick={() => setMobileNavOpen(false)}>
              <Settings2 size={18} strokeWidth={1.8} /><span>Settings</span>
            </NavLink>
            <div className="sidebar-user">
              <span className="user-avatar">{user.data?.name?.slice(0, 1).toUpperCase() ?? "P"}</span>
              <span className="user-copy"><strong>{user.error ? "Profile unavailable" : user.data?.name ?? "Loading account…"}</strong><small>{user.error ? "Unable to load profile" : user.data?.email ?? "Your PayPing account"}</small></span>
              <button type="button" className="sidebar-logout" aria-label="Sign out" title="Sign out" disabled={logout.isPending} onClick={() => logout.mutate()}><LogOut size={16} /></button>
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
              <NotificationCenter />
              <span className="topbar-user">
                <span className="topbar-avatar" aria-hidden="true">{userInitials}</span>
              </span>
            </div>
          </header>
          <div className="main-content">
            <Suspense fallback={<LoadingState />}>
              <Routes>
                <Route index element={<DashboardPage />} />
                <Route path="reminders" element={<RemindersPage />} />
                <Route path="upcoming" element={<UpcomingPage />} />
                <Route path="history" element={<HistoryPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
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

function ProtectedApp() {
  const user = useQuery({
    queryKey: ["user"],
    queryFn: usersService.me,
    retry: false,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
  if (user.isLoading) return <LoadingState label="Checking your session…" />;
  if (user.error) {
    if (isUnauthorized(user.error)) return <Navigate to="/signin" replace />;
    return (
      <ErrorState
        message={getApiError(user.error, "Unable to verify your session.")}
        retry={() => void user.refetch()}
      />
    );
  }
  return <AppLayout />;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const user = useQuery({
    queryKey: ["user"],
    queryFn: usersService.me,
    retry: false,
  });
  if (user.isLoading) return <LoadingState label="Checking your session…" />;
  if (user.data) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<LoadingState />}>
        <Routes>
          <Route path="/" element={<GuestOnly><HomePage /></GuestOnly>} />
          <Route path="/signin" element={<GuestOnly><AuthPage mode="signin" /></GuestOnly>} />
          <Route path="/signup" element={<GuestOnly><AuthPage mode="signup" /></GuestOnly>} />
          <Route path="/dashboard/*" element={<ProtectedApp />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  );
}
