import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CircleAlert,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { getApiError } from "../services/api";
import { authService } from "../services/auth";
import type { AuthUser } from "../services/auth";

const signinSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  rememberMe: z.boolean(),
});

const signupSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(100),
    email: z.string().trim().email("Enter a valid email address").max(254),
    password: z.string().min(8, "Use at least 8 characters").max(128),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

type SigninValues = z.infer<typeof signinSchema>;
type SignupValues = z.infer<typeof signupSchema>;

export default function AuthPage({ mode }: { mode: "signin" | "signup" }) {
  const isSignup = mode === "signup";
  const [searchParams] = useSearchParams();

  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <Link to="/" className="marketing-brand auth-brand">
          <span className="brand-mark"><BellRing size={18} /></span>
          <span>PayPing</span>
        </Link>
        <div className="auth-aside-content">
          <span className="marketing-kicker"><span /> NEVER MISS A PAYMENT</span>
          <h1>A calmer month<br />starts <span>right here.</span></h1>
          <p>Keep recurring payments clear, reminders timely, and your monthly routine in view.</p>
          <div className="auth-aside-note">
            <span><BellRing size={16} /></span>
            <div><strong>Your schedule, at a glance</strong><small>Payments and reminders in one place.</small></div>
          </div>
        </div>
        <span className="auth-aside-footer">PayPing <i>·</i> Never Miss a Payment. Stay in Control.</span>
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />
      </aside>
      <section className="auth-content">
        <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link>
        <div className="auth-card">
          <div className="auth-heading">
            <span className="auth-heading-icon"><BellRing size={19} /></span>
            <span className="auth-kicker">{isSignup ? "START YOUR PAYPING SPACE" : "WELCOME BACK"}</span>
            <h2>{isSignup ? "Create your account" : "Sign in to PayPing"}</h2>
            <p>{isSignup ? "A clearer monthly routine is just around the corner." : "Pick up where you left off with your monthly payments."}</p>
          </div>
          {searchParams.get("expired") === "1" && (
            <div className="auth-demo-warning" role="status">
              <CircleAlert size={16} />
              <span>Please sign in to access your dashboard.</span>
            </div>
          )}
          {isSignup ? <SignupForm /> : <SigninForm />}
          <p className="auth-switch">
            {isSignup ? "Already have an account?" : "New to PayPing?"}
            {" "}
            <Link to={isSignup ? "/signin" : "/signup"}>{isSignup ? "Sign in" : "Get started"}</Link>
          </p>
        </div>
        <p className="auth-privacy-note"><LockKeyhole size={13} /> Passwords are protected and sessions use secure, HTTP-only cookies.</p>
      </section>
    </main>
  );
}

function SignupForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const mutation = useMutation({
    mutationFn: authService.signup,
    onSuccess: (user: AuthUser) => {
      queryClient.setQueryData(["user"], user);
      toast.success("Your PayPing account is ready");
      navigate("/dashboard", { replace: true });
    },
    onError: (error) => toast.error(getApiError(error, "Unable to create your account.")),
  });

  return (
    <form className="auth-form"     onSubmit={form.handleSubmit((values) => {
      const { confirmPassword: _confirmPassword, ...input } = values;
      mutation.mutate({
        ...input,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
    })}>
      <label className="auth-field">
        <span>Your name</span>
        <span className="auth-input-wrap"><UserRound size={16} /><input type="text" autoComplete="name" placeholder="How should we address you?" {...form.register("name")} /></span>
        {form.formState.errors.name && <small className="auth-field-error">{form.formState.errors.name.message}</small>}
      </label>
      <label className="auth-field">
        <span>Email address</span>
        <span className="auth-input-wrap"><Mail size={16} /><input type="email" autoComplete="email" placeholder="you@example.com" {...form.register("email")} /></span>
        {form.formState.errors.email && <small className="auth-field-error">{form.formState.errors.email.message}</small>}
      </label>
      <label className="auth-field">
        <span>Password</span>
        <span className="auth-input-wrap"><LockKeyhole size={16} /><input type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="At least 8 characters" {...form.register("password")} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
        {form.formState.errors.password && <small className="auth-field-error">{form.formState.errors.password.message}</small>}
      </label>
      <label className="auth-field">
        <span>Confirm password</span>
        <span className="auth-input-wrap"><LockKeyhole size={16} /><input type="password" autoComplete="new-password" placeholder="Enter your password again" {...form.register("confirmPassword")} /></span>
        {form.formState.errors.confirmPassword && <small className="auth-field-error">{form.formState.errors.confirmPassword.message}</small>}
      </label>
      <button type="submit" className="button button-primary auth-submit" disabled={mutation.isPending}>
        {mutation.isPending ? "Creating account…" : "Create account"} <ArrowRight size={16} />
      </button>
    </form>
  );
}

function SigninForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<SigninValues>({
    resolver: zodResolver(signinSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });
  const mutation = useMutation({
    mutationFn: authService.signin,
    onSuccess: (user: AuthUser) => {
      queryClient.setQueryData(["user"], user);
      toast.success(`Welcome back, ${user.name}`);
      navigate("/dashboard", { replace: true });
    },
    onError: (error) => toast.error(getApiError(error, "Unable to sign in.")),
  });

  return (
    <form className="auth-form" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <label className="auth-field">
        <span>Email address</span>
        <span className="auth-input-wrap"><Mail size={16} /><input type="email" autoComplete="email" placeholder="you@example.com" {...form.register("email")} /></span>
        {form.formState.errors.email && <small className="auth-field-error">{form.formState.errors.email.message}</small>}
      </label>
      <label className="auth-field">
        <span>Password</span>
        <span className="auth-input-wrap"><LockKeyhole size={16} /><input type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" {...form.register("password")} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
        {form.formState.errors.password && <small className="auth-field-error">{form.formState.errors.password.message}</small>}
      </label>
      <label className="auth-remember"><input type="checkbox" {...form.register("rememberMe")} /> <span>Keep me signed in</span></label>
      <button type="submit" className="button button-primary auth-submit" disabled={mutation.isPending}>
        {mutation.isPending ? "Signing in…" : "Sign in"} <ArrowRight size={16} />
      </button>
    </form>
  );
}
