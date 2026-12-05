import {
  BellRing,
  Check,
  ChevronDown,
  CircleUserRound,
  Mail,
  MessageSquareText,
  Smartphone,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Button,
  ErrorState,
  LoadingState,
  PageHeader,
  cx,
} from "../components/ui";
import { getApiError } from "../services/api";
import { usersService } from "../services/users";
import type {
  NotificationPreferences,
  NotificationPreferencesUpdate,
} from "../types";

const preferenceOptions: Array<{
  key: keyof NotificationPreferences;
  title: string;
  description: string;
  icon: typeof Mail;
}> = [
  {
    key: "emailEnabled",
    title: "Email reminders",
    description: "Get payment reminders at your account email address.",
    icon: Mail,
  },
  {
    key: "smsEnabled",
    title: "SMS notifications",
    description: "Get payment reminders by text message.",
    icon: Smartphone,
  },
  {
    key: "inAppEnabled",
    title: "In-app reminders",
    description: "Keep in-app reminders enabled for your account.",
    icon: MessageSquareText,
  },
];

const internationalPhoneNumber = /^\+[1-9]\d{7,14}$/;
const countryCallingCodes = [
  { id: "IN", country: "India", flag: "🇮🇳", code: "+91" },
  { id: "US", country: "United States", flag: "🇺🇸", code: "+1" },
  { id: "GB", country: "United Kingdom", flag: "🇬🇧", code: "+44" },
  { id: "CA", country: "Canada", flag: "🇨🇦", code: "+1" },
  { id: "AU", country: "Australia", flag: "🇦🇺", code: "+61" },
  { id: "AE", country: "United Arab Emirates", flag: "🇦🇪", code: "+971" },
  { id: "SG", country: "Singapore", flag: "🇸🇬", code: "+65" },
  { id: "JP", country: "Japan", flag: "🇯🇵", code: "+81" },
  { id: "DE", country: "Germany", flag: "🇩🇪", code: "+49" },
  { id: "FR", country: "France", flag: "🇫🇷", code: "+33" },
  { id: "IT", country: "Italy", flag: "🇮🇹", code: "+39" },
  { id: "ES", country: "Spain", flag: "🇪🇸", code: "+34" },
  { id: "NL", country: "Netherlands", flag: "🇳🇱", code: "+31" },
  { id: "IE", country: "Ireland", flag: "🇮🇪", code: "+353" },
  { id: "NZ", country: "New Zealand", flag: "🇳🇿", code: "+64" },
  { id: "PK", country: "Pakistan", flag: "🇵🇰", code: "+92" },
  { id: "BD", country: "Bangladesh", flag: "🇧🇩", code: "+880" },
  { id: "LK", country: "Sri Lanka", flag: "🇱🇰", code: "+94" },
  { id: "NP", country: "Nepal", flag: "🇳🇵", code: "+977" },
].sort((first, second) => second.code.length - first.code.length);
export default function SettingsPage() {
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["user"], queryFn: usersService.me });
  const preferences = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: usersService.preferences,
  });
  const [smsDialogOpen, setSmsDialogOpen] = useState(false);
  const [enableSmsOnSave, setEnableSmsOnSave] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState("IN");
  const [phoneDraft, setPhoneDraft] = useState("");
  const mutation = useMutation({
    mutationFn: (next: NotificationPreferencesUpdate) =>
      usersService.updatePreferences(next),
    onSuccess: (result, variables) => {
      queryClient.setQueryData(["notification-preferences"], result);
      if (variables.phoneNumber !== undefined) setSmsDialogOpen(false);
      if (variables.smsEnabled === false) {
        toast.info(
          "SMS notifications are not integrated yet. SMS reminders are now turned off.",
        );
      } else if (variables.emailEnabled === false) {
        toast.info(
          "Email notifications are not integrated yet. Email reminders are now turned off.",
        );
      } else {
        toast.success("Notification preference saved");
      }
    },
    onError: (error) =>
      toast.error(getApiError(error, "Unable to save notification preference.")),
  });

  if (profile.isLoading || preferences.isLoading) {
    return <LoadingState label="Loading your settings…" />;
  }
  if (profile.error || preferences.error) {
    return (
      <ErrorState
        message="Unable to load account settings. Please try again."
        retry={() => {
          void profile.refetch();
          void preferences.refetch();
        }}
      />
    );
  }

  const user = profile.data!;
  const values = preferences.data!;

  const openSmsDialog = (enableAfterSave: boolean) => {
    const savedPhone = values.phoneNumber ?? "";
    const savedCountry = countryCallingCodes.find(({ code }) =>
      savedPhone.startsWith(code),
    );
    setSelectedCountry(savedCountry?.id ?? "IN");
    setPhoneDraft(
      savedCountry ? savedPhone.slice(savedCountry.code.length) : "",
    );
    setEnableSmsOnSave(enableAfterSave);
    setSmsDialogOpen(true);
  };

  const togglePreference = (key: keyof NotificationPreferences) => {
    if (key === "emailEnabled") {
      if (values.emailEnabled) {
        mutation.mutate({ emailEnabled: false });
      } else {
        toast.info("Email notifications are not integrated yet.");
      }
    } else if (key === "inAppEnabled") {
      mutation.mutate({ inAppEnabled: !values.inAppEnabled });
    } else if (values.smsEnabled) {
      mutation.mutate({ smsEnabled: false });
    } else {
      toast.info("SMS notifications are not integrated yet.");
    }
  };

  const saveSmsNumber = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const dialCode =
      countryCallingCodes.find(({ id }) => id === selectedCountry)?.code ??
      "+91";
    const phoneNumber = `${dialCode}${phoneDraft.replace(/\D/g, "")}`;
    if (!internationalPhoneNumber.test(phoneNumber)) {
      toast.error("Enter a valid phone number for the selected country code.");
      return;
    }
    const update: NotificationPreferencesUpdate = { phoneNumber };
    if (enableSmsOnSave) update.smsEnabled = true;
    mutation.mutate(update);
  };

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
            <span className="settings-section-icon">
              <CircleUserRound size={18} />
            </span>
            <div>
              <h2>Profile</h2>
              <p>Your signed-in PayPing account details.</p>
            </div>
          </div>
          <div className="profile-card">
            <span className="profile-avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="profile-main">
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
            <span className="demo-pill settings-demo-pill">
              <span /> Active account
            </span>
          </div>
          <div className="profile-details">
            <div>
              <span>Full name</span>
              <strong>{user.name}</strong>
            </div>
            <div>
              <span>Email address</span>
              <strong>{user.email}</strong>
            </div>
            <div>
              <span>Timezone</span>
              <strong>{user.timezone}</strong>
            </div>
          </div>
          <div className="settings-info">
            <BellRing size={16} />
            <span>
              Profile details are read-only; profile editing is not available
              yet.
            </span>
          </div>
        </section>

        <section className="panel settings-panel notification-settings">
          <div className="settings-section-heading">
            <span className="settings-section-icon settings-bell-icon">
              <BellRing size={18} />
            </span>
            <div>
              <h2>Notification preferences</h2>
              <p>Your choices are saved to the backend account.</p>
            </div>
          </div>
          <div className="preference-list">
            {preferenceOptions.map(({ key, title, description, icon: Icon }) => {
              const deliveryNote =
                key === "emailEnabled"
                  ? "Email notifications are not integrated yet."
                  : key === "smsEnabled"
                    ? "SMS notifications are not integrated yet."
                    : "Payment alerts appear here at the reminder time selected for each payment.";

              return (
                <div className="preference-row" key={key}>
                  <span className="preference-icon">
                    <Icon size={18} />
                  </span>
                  <div className="preference-copy">
                    <strong>{title}</strong>
                    <span>{description}</span>
                    <small>{deliveryNote}</small>
                    {key === "smsEnabled" && values.phoneNumber && (
                      <button
                        type="button"
                        className="preference-change-number"
                        onClick={() => openSmsDialog(false)}
                      >
                        Change phone number
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={values[key]}
                    aria-label={title}
                    className={cx("switch", values[key] && "switch-on")}
                    disabled={mutation.isPending}
                    onClick={() => togglePreference(key)}
                  >
                    <span />
                  </button>
                </div>
              );
            })}
          </div>
          {mutation.isSuccess && (
            <p className="saved-note">
              <Check size={14} /> Changes are saved to your account.
            </p>
          )}
        </section>

        <section className="panel settings-panel account-notice">
          <div className="settings-section-heading">
            <span className="settings-section-icon">
              <CircleUserRound size={18} />
            </span>
            <div>
              <h2>Account access</h2>
              <p>Your account is protected by a server-managed session.</p>
            </div>
          </div>
          <div className="access-notice">
            <span className="access-status-dot" />
            <div>
              <strong>Signed in as {user.name}</strong>
              <p>
                Your reminders and payment history belong to this account. Use
                the sign-out control at the bottom of the sidebar to end your
                session.
              </p>
            </div>
          </div>
        </section>
      </div>

      {smsDialogOpen && (
        <div className="modal-backdrop">
          <section
            className="modal-card sms-phone-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sms-phone-title"
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">SMS REMINDERS</div>
                <h2 id="sms-phone-title">Your mobile number</h2>
                <p>
                  Enter the number that should receive your payment reminders.
                </p>
              </div>
              <button
                type="button"
                className="icon-button close-button"
                onClick={() => setSmsDialogOpen(false)}
                aria-label="Close dialog"
              >
                <X size={17} />
              </button>
            </div>
            <form className="reminder-form" onSubmit={saveSmsNumber}>
              <div className="phone-input-group full-field">
                <label className="field phone-country-field">
                  <span>Country code</span>
                  <span className="phone-country-select">
                    <select
                      value={selectedCountry}
                      onChange={(event) =>
                        setSelectedCountry(event.target.value)
                      }
                    >
                      {countryCallingCodes.map(({ id, country, flag, code }) => (
                        <option key={id} value={id}>
                          {flag} {id} {country} ({code})
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} aria-hidden="true" />
                  </span>
                </label>
                <label className="field phone-number-field">
                  <span>Phone number</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    pattern="[0-9]{5,14}"
                    maxLength={14}
                    placeholder="Enter mobile number"
                    value={phoneDraft}
                    onChange={(event) =>
                      setPhoneDraft(
                        event.target.value.replace(/\D/g, "").slice(0, 14),
                      )
                    }
                  />
                </label>
                <small className="phone-input-hint">
                  Select your country code, then enter your number without the
                  country code.
                </small>
              </div>
              <div className="notification-preview">
                <Smartphone size={17} />
                <span>
                  SMS messages are sent only for reminders you enable. Message
                  and data rates may apply.
                </span>
              </div>
              <div className="modal-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setSmsDialogOpen(false)}
                  disabled={mutation.isPending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={mutation.isPending}>
                  {mutation.isPending
                    ? "Saving…"
                    : enableSmsOnSave
                      ? "Save and enable SMS"
                      : "Save number"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
