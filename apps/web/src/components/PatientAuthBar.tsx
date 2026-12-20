"use client";

import { useEffect, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import {
  createEmailAccount,
  googleSignInReady,
  signInWithEmail,
  signInWithGoogle,
  signOutPatient,
  watchPatient,
} from "@/lib/firebaseClient";

export function PatientAuthBar() {
  const [name, setName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const configured = googleSignInReady();

  useEffect(() => {
    return watchPatient((user) => {
      setName(user?.displayName || user?.email || null);
      setReady(true);
    });
  }, []);

  if (!configured) return null;

  const useEmail = async (create: boolean) => {
    setError(null);
    if (!email.includes("@") || password.length < 6) {
      setError("Use an email address and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (create) await createEmailAccount(email, password);
      else await signInWithEmail(email, password);
      setPassword("");
      setEmailOpen(false);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(
        code.includes("invalid-credential") || code.includes("wrong-password")
          ? "That email or password did not match. Create an account if this is your first time."
          : code.includes("email-already-in-use")
            ? "That email already has an account. Sign in instead."
            : "Email sign-in did not complete."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--mh-border)] bg-white px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--mh-ink)]">
          {name ? (
            <>
              Signed in as <span className="font-bold">{name}</span>. Plans you share stay on this account.
            </>
          ) : (
            "Sign in to keep the care plan on your account."
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {name ? (
            <button
              type="button"
              onClick={() => void signOutPatient()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--mh-border)] px-3 py-2 text-sm font-bold"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!ready}
                onClick={() => {
                  setError(null);
                  void signInWithGoogle().catch(() =>
                    setError("Google did not finish. Use email below, or try again.")
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mh-ink)] px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google
              </button>
              <button
                type="button"
                onClick={() => setEmailOpen((open) => !open)}
                className="rounded-xl border border-[var(--mh-border)] px-3 py-2 text-sm font-bold"
              >
                Use email
              </button>
            </>
          )}
        </div>
      </div>
      {emailOpen && !name && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void useEmail(false);
          }}
        >
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            className="min-w-48 flex-1 rounded-xl border border-[var(--mh-border)] px-3 py-2 text-sm"
          />
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            className="w-40 rounded-xl border border-[var(--mh-border)] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[var(--mh-primary)] px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Sign in
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void useEmail(true)}
            className="rounded-xl border border-[var(--mh-border)] px-3 py-2 text-sm font-bold disabled:opacity-50"
          >
            Create account
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-xs text-rose-700">{error}</p>}
    </div>
  );
}
