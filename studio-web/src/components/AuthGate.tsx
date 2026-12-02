"use client";

import React, { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { getFirebaseClient, isFirebaseConfigured, signInWithGoogle, signOutUser } from "@/lib/firebase";

interface AuthGateProps {
  children: (ctx: {
    userEmail: string;
    userName: string;
    isGoogleAuth: boolean;
    onSignOut: () => Promise<void>;
  }) => React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children }) => {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!configured) return;
    const { auth } = getFirebaseClient();
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, [configured]);

  // Local dev convenience before Firebase keys are pasted in .env.local
  if (!configured) {
    return (
      <>
        {children({
          userEmail: process.env.NEXT_PUBLIC_ALLOWED_EMAIL || "nathanielmazaba@gmail.com",
          userName: "Nathaniel (Local studio)",
          isGoogleAuth: false,
          onSignOut: async () => {},
        })}
      </>
    );
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--bg)] text-[14px] text-[var(--muted)]">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-6">
        <div className="w-full max-w-[380px]">
          <div className="mb-8">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] text-[13px] font-semibold">
                S
              </div>
              <span className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">
                Studio
              </span>
            </div>
            <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ink)]">
              Sign in to your creative studio
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--muted)]">
              Private workspace for scripts, texture references, voiceovers, and local 3D renders.
            </p>
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={async () => {
              setError(null);
              setSigningIn(true);
              try {
                await signInWithGoogle();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Google sign-in failed.");
              } finally {
                setSigningIn(false);
              }
            }}
            className="studio-btn flex w-full items-center justify-center gap-3 rounded-[12px] bg-[var(--accent)] px-4 py-3 text-[14px] font-medium text-[var(--accent-ink)] hover:opacity-90 disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.92 2.29-1.96 2.99v2.48h3.17c1.86-1.71 2.7-4.23 2.7-7.17 0-.43-.04-.86-.1-1.28z"
              />
              <path
                fill="currentColor"
                d="M12.17 22c2.65 0 4.88-.88 6.5-2.38l-3.17-2.48c-.88.59-2 .94-3.33.94-2.56 0-4.73-1.73-5.51-4.05H3.38v2.55C4.99 19.78 8.32 22 12.17 22z"
              />
              <path
                fill="currentColor"
                d="M6.66 14.03a5.88 5.88 0 0 1 0-3.76V7.72H3.38a9.83 9.83 0 0 0 0 8.86l3.28-2.55z"
              />
              <path
                fill="currentColor"
                d="M12.17 6.22c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 3.28 14.82 2.3 12.17 2.3c-3.85 0-7.18 2.22-8.79 5.42l3.28 2.55c.78-2.32 2.95-4.05 5.51-4.05z"
              />
            </svg>
            {signingIn ? "Signing in..." : "Continue with Google"}
          </button>

          {error && (
            <p className="mt-3 text-[13px] text-[var(--danger)]" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {children({
        userEmail: user.email || "",
        userName: user.displayName || user.email || "Creator",
        isGoogleAuth: true,
        onSignOut: signOutUser,
      })}
    </>
  );
};
