"use client";

import { useEffect, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import {
  googleSignInReady,
  signInWithGoogle,
  signOutPatient,
  watchPatient,
} from "@/lib/firebaseClient";

export function PatientAuthBar() {
  const [name, setName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = googleSignInReady();

  useEffect(() => {
    return watchPatient((user) => {
      setName(user?.displayName || user?.email || null);
      setReady(true);
    });
  }, []);

  if (!configured) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mh-border)] bg-white px-4 py-3">
      <p className="text-sm text-[var(--mh-ink)]">
        {name ? (
          <>
            Signed in as <span className="font-bold">{name}</span>. Plans you share stay on this account.
          </>
        ) : (
          "Sign in with Google to keep the care plan on your account."
        )}
      </p>
      <div className="flex items-center gap-3">
        {error && <span className="text-xs text-rose-700">{error}</span>}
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
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              setError(null);
              void signInWithGoogle().catch((err: Error) => setError(err.message || "Google sign-in failed"));
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--mh-ink)] px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );
}
