"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import {
  createAccount,
  readEmailSession,
  signInAccount,
  signOutEmail,
  subscribeEmailSession,
  type AppRole,
  type EmailSession,
} from "@/lib/emailSession";

function roleLabel(role: AppRole) {
  return role === "clinician" ? "Clinician" : "Patient";
}

export function RequireEmail({
  role,
  children,
}: {
  role: AppRole;
  children: ReactNode | ((session: EmailSession) => ReactNode);
}) {
  const [session, setSession] = useState<EmailSession | null | undefined>(undefined);

  useEffect(() => {
    setSession(readEmailSession());
    return subscribeEmailSession(setSession);
  }, []);

  if (session === undefined) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--mh-muted)]">
        Checking sign-in...
      </div>
    );
  }

  if (!session || session.role !== role) {
    return <EmailSignIn expected={role} current={session} />;
  }

  const content = typeof children === "function" ? children(session) : children;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mh-border)] bg-white px-4 py-3">
        <p className="text-sm text-[var(--mh-ink)]">
          Signed in as <span className="font-bold">{session.name}</span>
          <span className="text-[var(--mh-muted)]"> · {session.email}</span>
        </p>
        <button
          type="button"
          onClick={() => void signOutEmail()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mh-border)] px-3 py-2 text-sm font-bold"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
      {content}
    </div>
  );
}

function EmailSignIn({ expected, current }: { expected: AppRole; current: EmailSession | null }) {
  const [mode, setMode] = useState<"signin" | "create">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!email.includes("@") || password.length < 6) {
      setError("Use an email address and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "create") {
        if (name.trim().length < 2) {
          setError("Enter the name patients or colleagues should see.");
          setBusy(false);
          return;
        }
        const session = await createAccount({ email, password, name: name.trim(), role: expected });
        if (session.role !== expected) {
          setError("This account is already registered for the other side of myHealth.");
        }
        return;
      }
      const session = await signInAccount(email, password);
      if (!session) {
        setError("This email has a sign-in, but no myHealth role yet. Create the account on this page.");
        return;
      }
      if (session.role !== expected) {
        setError(
          session.role === "patient"
            ? "This email is a patient account. Open the patient companion."
            : "This email is a clinician account. Open the visit."
        );
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(
        code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")
          ? "That email or password did not match."
          : code.includes("email-already-in-use")
            ? "That email already has an account. Sign in instead."
            : code || "Email sign-in did not complete."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-[var(--mh-border)] bg-white p-6 shadow-2xs sm:p-8">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--mh-primary)]">{roleLabel(expected)}</p>
      <h1 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-[var(--mh-ink)]">
        {mode === "create" ? "Create your account" : "Sign in with email"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--mh-muted)]">
        {expected === "patient"
          ? "Your care plan stays on this account. Another patient cannot open it."
          : "Your clinic list stays on this account. Another clinician cannot open it."}
      </p>

      {current && current.role !== expected && (
        <p className="mt-4 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-950">
          You are signed in as {current.name}.{" "}
          <Link href={current.role === "patient" ? "/companion" : "/visit"} className="font-bold underline">
            Continue
          </Link>{" "}
          or sign out to use a different account.
        </p>
      )}

      <form
        className="mt-5 space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {mode === "create" && (
          <>
            <label className="block text-xs font-bold text-[var(--mh-ink)]" htmlFor={`${expected}-name`}>
              Your name
            </label>
            <input
              id={`${expected}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              className="w-full rounded-xl border border-[var(--mh-border)] px-3 py-2.5 text-sm"
            />
          </>
        )}
        <label className="block text-xs font-bold text-[var(--mh-ink)]" htmlFor={`${expected}-email`}>
          Email
        </label>
        <input
          id={`${expected}-email`}
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-full rounded-xl border border-[var(--mh-border)] px-3 py-2.5 text-sm"
        />
        <label className="block text-xs font-bold text-[var(--mh-ink)]" htmlFor={`${expected}-password`}>
          Password
        </label>
        <input
          id={`${expected}-password`}
          type="password"
          autoComplete={mode === "create" ? "new-password" : "current-password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-xl border border-[var(--mh-border)] px-3 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-2xl bg-[var(--mh-primary)] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? "Please wait..." : mode === "create" ? "Create account" : "Sign in"}
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}
      <button
        type="button"
        className="mt-4 text-sm font-bold text-[var(--mh-primary)]"
        onClick={() => {
          setMode((value) => (value === "signin" ? "create" : "signin"));
          setError(null);
        }}
      >
        {mode === "create" ? "I already have an account" : "Create an account"}
      </button>
    </div>
  );
}
