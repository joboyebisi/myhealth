"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";

export function firebaseConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "";
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "";
  return appId ? { apiKey, authDomain, projectId, appId } : { apiKey, authDomain, projectId };
}

export function googleSignInReady(): boolean {
  const cfg = firebaseConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);
}

function app(): FirebaseApp {
  const cfg = firebaseConfig();
  if (!googleSignInReady()) throw new Error("Google sign-in is not configured");
  return getApps()[0] ?? initializeApp(cfg);
}

export function watchPatient(onChange: (user: User | null) => void): () => void {
  if (!googleSignInReady()) {
    onChange(null);
    return () => {};
  }
  return onAuthStateChanged(getAuth(app()), onChange);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await signInWithPopup(getAuth(app()), provider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(getAuth(app()), email.trim(), password);
  return result.user;
}

export async function createEmailAccount(email: string, password: string): Promise<User> {
  const result = await createUserWithEmailAndPassword(getAuth(app()), email.trim(), password);
  return result.user;
}

export async function signOutPatient(): Promise<void> {
  if (!googleSignInReady()) return;
  await signOut(getAuth(app()));
}

export function patientIdToken(): Promise<string | null> {
  if (!googleSignInReady()) return Promise.resolve(null);
  const auth = getAuth(app());
  if (auth.currentUser) return auth.currentUser.getIdToken();
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      unsubscribe();
      resolve(auth.currentUser ? auth.currentUser.getIdToken() : null);
    }, 4000);
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      clearTimeout(timeout);
      unsubscribe();
      resolve(user.getIdToken());
    });
  });
}
