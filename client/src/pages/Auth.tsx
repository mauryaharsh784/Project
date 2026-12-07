
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import {
  Link,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { Info } from "lucide-react";

import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

import { api, toApiFailure } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";

import type { User } from "@/lib/types";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Password validation
export function passwordIssue(pw: string): string | null {
  if (pw.length < 10) {
    return "Use at least 10 characters.";
  }

  if (
    !/[a-z]/.test(pw) ||
    !/[A-Z]/.test(pw) ||
    !/\d/.test(pw)
  ) {
    return "Include upper-case, lower-case and a number.";
  }

  return null;
}

// Common authentication layout
function Shell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="container-page grid place-items-center py-14 sm:py-20">
      <div className="glass w-full max-w-md p-7 sm:p-9">
        <LogoMark className="h-10 w-10" />

        <h1 className="mt-5 text-2xl font-semibold sm:text-3xl">
          {title}
        </h1>

        <p className="mt-2 text-sm text-ink-muted">
          {subtitle}
        </p>

        <div className="mt-7">
          {children}
        </div>

        <p className="mt-7 text-center text-sm text-ink-muted">
          {footer}
        </p>
      </div>
    </div>
  );
}

// Common API submission hook
function useAuthSubmit(
  path: string,
  onOk: (data: { user?: User }) => void
) {
  const { toast } = useToast();

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string>
  >({});

  async function submit(body: Record<string, unknown>) {
    setBusy(true);
    setNotice("");
    setFieldErrors({});

    try {
      const r = await api.post<{ user?: User }>(path, body);
      onOk(r.data ?? {});
    } catch (error) {
      const failure = toApiFailure(error);

      if (failure.status === 404 || failure.status === 503) {
        setNotice(
          "The account service isn't reachable right now. Please try again shortly."
        );
      } else {
        setFieldErrors(failure.fields);
        toast(failure.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    notice,
    fieldErrors,
    submit,
  };
}

// Common notice component
const Notice = ({ text }: { text: string }) =>
  text ? (
    <div
      role="status"
      className="mb-5 flex gap-3 rounded-xl border border-cyan-glow/30 bg-cyan-glow/5 p-4 text-sm text-cyan-glow"
    >
      <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      {text}
    </div>
  ) : null;

// LOGIN
export function Login() {
  useDocumentTitle("Log in");

  const [v, setV] = useState({
    email: "",
    password: "",
  });

  const [err, setErr] = useState<Record<string, string>>({});

  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [params] = useSearchParams();

  const next = params.get("next");

  const mode: "user" | "admin" =
    params.get("as") === "admin" ? "admin" : "user";

  const switchTo = (m: "user" | "admin") =>
    navigate(
      `/login?${m === "admin" ? "as=admin&" : ""}${
        next ? `next=${encodeURIComponent(next)}` : ""
      }`.replace(/[?&]$/, ""),
      { replace: true }
    );

  const {
    busy,
    notice,
    fieldErrors,
    submit,
  } = useAuthSubmit(
    mode === "admin"
      ? "/auth/admin-login"
      : "/auth/login",
    (data) => {
      if (data.user) {
        setUser(data.user);
      }

      navigate(
        next && /^\/(?!\/)/.test(next)
          ? next
          : data.user?.role === "admin"
            ? "/admin"
            : "/account",
        { replace: true }
      );
    }
  );

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();

    const errors: Record<string, string> = {};

    if (!EMAIL.test(v.email.trim())) {
      errors.email = "Enter a valid email address.";
    }

    if (!v.password) {
      errors.password = "Enter your password.";
    }

    setErr(errors);

    if (!Object.keys(errors).length) {
      void submit({
        email: v.email.trim(),
        password: v.password,
      });
    }
  };

  const errors = {
    ...fieldErrors,
    ...err,
  };

  return (
    <Shell
      title={mode === "admin" ? "Admin sign in" : "Welcome back"}
      subtitle={
        mode === "admin"
          ? "For Cyantra administrators. Add and remove products, manage orders and licences."
          : "Log in to manage your licences, devices and orders."
      }
      footer={
        mode === "admin" ? (
          <>
            Not an administrator?{" "}
            <button
              type="button"
              onClick={() => switchTo("user")}
              className="text-cyan-glow hover:underline"
            >
              Customer login
            </button>
            {" · "}
            <Link
              to="/register?as=admin"
              className="text-cyan-glow hover:underline"
            >
              Create admin account
            </Link>
          </>
        ) : (
          <>
            New to Cyantra?{" "}
            <Link
              to="/register"
              className="text-cyan-glow hover:underline"
            >
              Create an account
            </Link>
          </>
        )
      }
    >
      <div
        role="tablist"
        aria-label="Login type"
        className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-navy-900/60 p-1"
      >
        {(["user", "admin"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => switchTo(m)}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
              mode === m
                ? "bg-white/[0.1] text-ink shadow"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {m === "user" ? "User login" : "Admin login"}
          </button>
        ))}
      </div>

      <Notice text={notice} />

      <form
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
        aria-label="Log in"
      >
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={v.email}
          onChange={(x) =>
            setV({ ...v, email: x.target.value })
          }
          error={errors.email}
        />

        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={v.password}
          onChange={(x) =>
            setV({ ...v, password: x.target.value })
          }
          error={errors.password}
        />

        <div className="text-right text-sm">
          <Link
            to="/forgot-password"
            className="text-cyan-glow hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={busy}
        >
          {mode === "admin" ? "Sign in as admin" : "Log in"}
        </Button>
      </form>
    </Shell>
  );
}

// REGISTER
export function Register() {
  useDocumentTitle("Create account");

  const [params] = useSearchParams();

  const [type, setType] = useState<"user" | "admin">(
    params.get("as") === "admin" ? "admin" : "user"
  );

  const [v, setV] = useState({
    name: "",
    email: "",
    password: "",
    confirm: "",
    terms: false,
    adminCode: "",
  });

  const [err, setErr] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const {
    busy,
    notice,
    fieldErrors,
    submit,
  } = useAuthSubmit("/auth/register", () => {
    setDone(true);
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();

    const errors: Record<string, string> = {};

    if (v.name.trim().length < 2) {
      errors.name = "Enter your name.";
    }

    if (!EMAIL.test(v.email.trim())) {
      errors.email = "Enter a valid email address.";
    }

    const passwordError = passwordIssue(v.password);

    if (passwordError) {
      errors.password = passwordError;
    }

    if (v.confirm !== v.password) {
      errors.confirm = "Passwords don't match.";
    }

    if (type === "admin" && !v.adminCode.trim()) {
      errors.adminCode = "Enter the admin registration code.";
    }

    if (!v.terms) {
      errors.terms = "Please accept the Terms and Privacy Policy.";
    }

    setErr(errors);

    if (!Object.keys(errors).length) {
      void submit({
        name: v.name.trim(),
        email: v.email.trim(),
        password: v.password,
        accountType: type,
        ...(type === "admin"
          ? { adminCode: v.adminCode.trim() }
          : {}),
      });
    }
  };

  const errors = {
    ...fieldErrors,
    ...err,
  };

  if (done) {
    return (
      <Shell
        title="Check your email"
        subtitle={`We sent a verification link to ${v.email}. Verify your address to finish setting up your account.`}
        footer={
          <Link
            to={type === "admin" ? "/login?as=admin" : "/login"}
            className="text-cyan-glow hover:underline"
          >
            Back to log in
          </Link>
        }
      >
        <p className="text-sm text-ink-muted">
          Please check your Inbox and Junk Email folders.
        </p>
      </Shell>
    );
  }

  return (
    <Shell
      title={
        type === "admin"
          ? "Create admin account"
          : "Create your account"
      }
      subtitle={
        type === "admin"
          ? "For Cyantra staff. You need the admin registration code."
          : "Buy, activate and manage Cyantra products in one place."
      }
      footer={
        <>
          Already registered?{" "}
          <Link
            to="/login"
            className="text-cyan-glow hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      <div
        role="tablist"
        aria-label="Account type"
        className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-navy-900/60 p-1"
      >
        {(["user", "admin"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={type === m}
            onClick={() => {
              setType(m);
              setErr({});
            }}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
              type === m
                ? "bg-white/[0.1] text-ink shadow"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {m === "user" ? "User account" : "Admin account"}
          </button>
        ))}
      </div>

      <Notice text={notice} />

      <form
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
        aria-label="Create account"
      >
        <Input
          label="Full name"
          autoComplete="name"
          value={v.name}
          onChange={(x) =>
            setV({ ...v, name: x.target.value })
          }
          error={errors.name}
        />

        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={v.email}
          onChange={(x) =>
            setV({ ...v, email: x.target.value })
          }
          error={errors.email}
        />

        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          value={v.password}
          onChange={(x) =>
            setV({ ...v, password: x.target.value })
          }
          error={errors.password}
          hint="At least 10 characters with upper-case, lower-case and a number."
        />

        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={v.confirm}
          onChange={(x) =>
            setV({ ...v, confirm: x.target.value })
          }
          error={errors.confirm}
        />

        {type === "admin" && (
          <Input
            label="Admin registration code"
            type="password"
            autoComplete="off"
            value={v.adminCode}
            onChange={(x) =>
              setV({ ...v, adminCode: x.target.value })
            }
            error={errors.adminCode}
            hint="Given to you by the site owner."
          />
        )}

        <div>
          <label className="flex items-start gap-3 text-sm text-ink-muted">
            <input
              type="checkbox"
              checked={v.terms}
              onChange={(x) =>
                setV({ ...v, terms: x.target.checked })
              }
              aria-invalid={errors.terms ? true : undefined}
              className="mt-0.5 h-4 w-4 rounded border-white/20 bg-navy-900 accent-cyan-400"
            />

            <span>
              I agree to the{" "}
              <Link
                to="/terms"
                className="text-cyan-glow hover:underline"
              >
                Terms
              </Link>{" "}
              and{" "}
              <Link
                to="/privacy"
                className="text-cyan-glow hover:underline"
              >
                Privacy Policy
              </Link>.
            </span>
          </label>

          {errors.terms && (
            <p role="alert" className="mt-1.5 text-xs text-danger">
              {errors.terms}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={busy}
        >
          {type === "admin" ? "Create admin account" : "Create account"}
        </Button>
      </form>
    </Shell>
  );
}

// FORGOT PASSWORD
export function ForgotPassword() {
  useDocumentTitle("Reset password");

  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  const {
    busy,
    notice,
    submit,
  } = useAuthSubmit("/auth/forgot-password", () => {
    setDone(true);
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();

    if (!EMAIL.test(email.trim())) {
      setErr("Enter a valid email address.");
      return;
    }

    setErr("");
    void submit({ email: email.trim() });
  };

  if (done) {
    return (
      <Shell
        title="Check your email"
        subtitle="If an account exists for that address, we've sent a link to reset your password."
        footer={
          <Link
            to="/login"
            className="text-cyan-glow hover:underline"
          >
            Back to log in
          </Link>
        }
      >
        <span />
      </Shell>
    );
  }

  return (
    <Shell
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a reset link."
      footer={
        <Link
          to="/login"
          className="text-cyan-glow hover:underline"
        >
          Back to log in
        </Link>
      }
    >
      <Notice text={notice} />

      <form
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
        aria-label="Reset password"
      >
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(x) => setEmail(x.target.value)}
          error={err}
        />

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={busy}
        >
          Send reset link
        </Button>
      </form>
    </Shell>
  );
}

// RESET PASSWORD
export function ResetPassword() {
  useDocumentTitle("Create new password");

  const [params] = useSearchParams();
  const navigate = useNavigate();

  const token = params.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const {
    busy,
    notice,
    submit,
  } = useAuthSubmit("/auth/reset-password", () => {
    setDone(true);
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};

    if (!token) {
      nextErrors.token = "Reset link is missing. Request a new link.";
    }

    const passwordError = passwordIssue(password);

    if (passwordError) {
      nextErrors.password = passwordError;
    }

    if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(nextErrors);

    if (!Object.keys(nextErrors).length) {
      void submit({ token, password });
    }
  };

  if (done) {
    return (
      <Shell
        title="Password updated"
        subtitle="Your password has been reset successfully. You can now log in with your new password."
        footer={
          <Link
            to="/login"
            className="text-cyan-glow hover:underline"
          >
            Go to login
          </Link>
        }
      >
        <Button
          type="button"
          className="w-full"
          onClick={() => navigate("/login", { replace: true })}
        >
          Log in
        </Button>
      </Shell>
    );
  }

  return (
    <Shell
      title="Create a new password"
      subtitle="Enter a new password for your Cyantra account."
      footer={
        <Link
          to="/login"
          className="text-cyan-glow hover:underline"
        >
          Back to login
        </Link>
      }
    >
      <Notice text={notice} />

      {!token ? (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-danger">
            Reset token is missing. Please request a new password reset link.
          </p>

          <Link
            to="/forgot-password"
            className="text-cyan-glow hover:underline text-sm"
          >
            Request a new reset link
          </Link>
        </div>
      ) : (
        <form
          onSubmit={onSubmit}
          noValidate
          className="space-y-5"
          aria-label="Create new password"
        >
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(x) => setPassword(x.target.value)}
            error={errors.password}
            hint="At least 10 characters with upper-case, lower-case and a number."
          />

          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(x) => setConfirmPassword(x.target.value)}
            error={errors.confirmPassword}
          />

          {errors.token && (
            <p role="alert" className="text-sm text-danger">
              {errors.token}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={busy}
          >
            Update password
          </Button>
        </form>
      )}
    </Shell>
  );
}

// VERIFY EMAIL
export function VerifyEmail() {
  useDocumentTitle("Verify your email");

  const [params] = useSearchParams();
  const token = params.get("token") ?? "";

  const [status, setStatus] = useState<
    "loading" | "success" | "error"
  >("loading");

  const [message, setMessage] = useState(
    "Please wait while we verify your email address."
  );

  // Reuse the same request during React StrictMode effect replay.
  const requestRef = useRef<{
    token: string;
    promise: Promise<{ ok: boolean; message: string }>;
  } | null>(null);

  useEffect(() => {
    let active = true;

    if (!token) {
      setStatus("error");
      setMessage(
        "Verification token is missing. Please request a new verification email."
      );

      return () => {
        active = false;
      };
    }

    if (!requestRef.current || requestRef.current.token !== token) {
      const promise = (async () => {
        try {
          await api.post("/auth/verify-email", { token });

          return {
            ok: true,
            message:
              "Your email has been verified successfully. You can now log in.",
          };
        } catch (error) {
          const failure = toApiFailure(error);

          return {
            ok: false,
            message:
              failure.message ||
              "This verification link is invalid or has expired.",
          };
        }
      })();

      requestRef.current = {
        token,
        promise,
      };
    }

    requestRef.current.promise.then((result) => {
      if (!active) return;

      setStatus(result.ok ? "success" : "error");
      setMessage(result.message);
    });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <Shell
      title={
        status === "loading"
          ? "Verifying your email"
          : status === "success"
            ? "Email verified!"
            : "Verification failed"
      }
      subtitle={message}
      footer={
        <Link
          to="/login"
          className="text-cyan-glow hover:underline"
        >
          Back to login
        </Link>
      }
    >
      {status === "loading" && (
        <p className="text-center text-sm text-ink-muted">
          Verifying your email. Please wait...
        </p>
      )}

      {status === "success" && (
        <Button
          type="button"
          className="w-full"
          onClick={() => {
            window.location.assign("/login");
          }}
        >
          Continue to login
        </Button>
      )}

      {status === "error" && (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>

          <Link
            to="/login"
            className="block text-center text-cyan-glow hover:underline"
          >
            Go to login
          </Link>
        </div>
      )}
    </Shell>
  );
}
