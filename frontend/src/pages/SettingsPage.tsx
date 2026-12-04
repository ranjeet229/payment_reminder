import { BellRing, Check, CircleUserRound, Mail, MessageSquareText, Smartphone } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ErrorState, LoadingState, PageHeader, cx } from "../components/ui";
import { getApiError } from "../services/api";
import { usersService } from "../services/users";
import type { NotificationPreferences } from "../types";

const preferenceOptions: Array<{
  key: keyof NotificationPreferences;
  title: string;
  description: string;
  icon: typeof Mail;
  deliveryNote: string;
}> = [
  {
    key: "emailEnabled",
    title: "Email reminders",
    description: "Save your preference for email notifications.",
    icon: Mail,
    deliveryNote: "Email delivery is not configured in this demo.",
  },
  {
    key: "pushEnabled",
    title: "Push notifications",
    description: "Save your preference for push notifications.",
    icon: Smartphone,
    deliveryNote: "Push delivery is not configured in this demo.",
  },
  {
    key: "inAppEnabled",
    title: "In-app reminders",
    description: "Keep in-app reminders enabled for your account.",
    icon: MessageSquareText,
    deliveryNote: "The backend records this preference; notifications currently use a mock provider.",
  },
];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["user"], queryFn: usersService.me });
  const preferences = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: usersService.preferences,
  });
  const mutation = useMutation({
    mutationFn: (next: Partial<NotificationPreferences>) =>
      usersService.updatePreferences(next),
    onSuccess: (result) => {
      queryClient.setQueryData(["notification-preferences"], result);
      toast.success("Notification preference saved");
    },
    onError: (error) =>
      toast.error(getApiError(error, "Unable to save notification preference.")),
  });

  if (profile.isLoading || preferences.isLoading) return <LoadingState label="Loading your settings…" />;
  if (profile.error || preferences.error) {
    return <ErrorState message="Unable to load account settings. Please try again." retry={() => {
      void profile.refetch();
      void preferences.refetch();
    }} />;
  }

  const user = profile.data!;
  const values = preferences.data!;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="YOUR WORKSPACE"
        title="Settings"
        description="Manage your account details and notification preferences."
      />
      <div className="settings-layout">
        <section className="panel settings-panel">
          <div className="settings-section-heading">
            <span className="settings-section-icon"><CircleUserRound size={18} /></span>
            <div><h2>Profile</h2><p>Your signed-in PayPing account details.</p></div>
          </div>
          <div className="profile-card">
            <span className="profile-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <div className="profile-main"><strong>{user.name}</strong><span>{user.email}</span></div>
            <span className="demo-pill settings-demo-pill"><span /> Active account</span>
          </div>
          <div className="profile-details">
            <div><span>Full name</span><strong>{user.name}</strong></div>
            <div><span>Email address</span><strong>{user.email}</strong></div>
            <div><span>Timezone</span><strong>{user.timezone}</strong></div>
          </div>
          <div className="settings-info"><BellRing size={16} /><span>Profile details are read-only; profile editing is not available yet.</span></div>
        </section>

        <section className="panel settings-panel notification-settings">
          <div className="settings-section-heading">
            <span className="settings-section-icon settings-bell-icon"><BellRing size={18} /></span>
            <div><h2>Notification preferences</h2><p>Your choices are saved to the backend account.</p></div>
          </div>
          <div className="preference-list">
            {preferenceOptions.map(({ key, title, description, icon: Icon, deliveryNote }) => (
              <div className="preference-row" key={key}>
                <span className="preference-icon"><Icon size={18} /></span>
                <div className="preference-copy">
                  <strong>{title}</strong>
                  <span>{description}</span>
                  <small>{deliveryNote}</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={values[key]}
                  aria-label={title}
                  className={cx("switch", values[key] && "switch-on")}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ [key]: !values[key] })}
                >
                  <span />
                </button>
              </div>
            ))}
          </div>
          {mutation.isSuccess && <p className="saved-note"><Check size={14} /> Changes are saved to your account.</p>}
        </section>

        <section className="panel settings-panel account-notice">
          <div className="settings-section-heading">
            <span className="settings-section-icon"><CircleUserRound size={18} /></span>
            <div><h2>Account access</h2><p>Your account is protected by a server-managed session.</p></div>
          </div>
          <div className="access-notice">
            <span className="access-status-dot" />
            <div><strong>Signed in as {user.name}</strong><p>Your reminders and payment history belong to this account. Use the sign-out control at the bottom of the sidebar to end your session.</p></div>
          </div>
        </section>
      </div>
    </div>
  );
}
