import { FormEvent, useState } from "react";
import { Lock, Sparkles, ArrowRight } from "lucide-react";
import { apiPost, setToken } from "../lib/apiClient";
import type { SessionResponse } from "../types/api";

interface AuthGateProps {
  onSignedIn: () => void;
}

export function AuthGate({ onSignedIn }: AuthGateProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (!password.trim()) return;
    setError("");
    setSubmitting(true);
    try {
      const session = await apiPost<SessionResponse>("/api/auth/sign-in", { password });
      setToken(session.access_token);
      setPassword("");
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="surface-card w-full max-w-md overflow-hidden rounded-3xl p-8">
        <div className="mb-6 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-slate-900 to-amber-500 text-xl font-bold text-amber-100 shadow-lg">
            ಸ್ಮೃ
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">ಸ್ಮೃತಿ (Smruthi)</h1>
            <p className="text-sm text-[var(--text-muted)]">Personal Journal, Vault & Daily Rhythm</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Owner Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter owner password"
                autoComplete="current-password"
                autoFocus
                required
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] py-3 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-500">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-60"
          >
            <span>{submitting ? "Unlocking..." : "Unlock Smruthi"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          <span>Session stays unlocked on this installed device until you sign out.</span>
        </div>
      </div>
    </div>
  );
}
