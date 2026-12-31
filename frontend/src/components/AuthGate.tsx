import { FormEvent, useState } from "react";
import { Lock, Sparkles, ArrowRight } from "lucide-react";
import { apiPost, setToken } from "../lib/apiClient";
import { useI18n } from "../lib/i18n";
import type { SessionResponse } from "../types/api";

interface AuthGateProps {
  onSignedIn: () => void;
}

export function AuthGate({ onSignedIn }: AuthGateProps) {
  const { t } = useI18n();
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
      setError(err instanceof Error ? err.message : t("auth_signin_failed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="motion-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="motion-dialog surface-card w-full max-w-md overflow-hidden rounded-3xl p-8">
        <div className="mb-6 flex items-center gap-4">
          <img
            src="/icons/icon.svg"
            alt={t("brand_title")}
            className="h-14 w-14 rounded-2xl shadow-lg"
          />
          <div>
            <h1 className="text-xl font-bold tracking-tight">ಸ್ಮೃತಿ (Smruthi)</h1>
            <p className="text-sm text-[var(--text-muted)]">{t("auth_app_subtitle")}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t("auth_owner_password")}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("auth_password_placeholder")}
                autoComplete="current-password"
                autoFocus
                required
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--accent-soft)]"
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
            className="btn-accent flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-md disabled:opacity-60"
          >
            <span>{submitting ? t("auth_unlocking") : t("auth_unlock")}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          <span>{t("auth_session_note")}</span>
        </div>
      </div>
    </div>
  );
}
