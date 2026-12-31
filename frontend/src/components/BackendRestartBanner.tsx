import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { apiGet, apiPost } from "../lib/apiClient";
import { useI18n } from "../lib/i18n";

interface BackendStatus {
  restart_required: boolean;
  restart_supported: boolean;
}

export function BackendRestartBanner({ status }: { status: BackendStatus | null }) {
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    let sawRestart = false;
    let attempts = 0;
    let timer = 0;

    async function checkService() {
      try {
        await apiGet("/api/health");
        if (cancelled) return;
        if (sawRestart) {
          window.location.reload();
          return;
        }
      } catch {
        if (cancelled) return;
        sawRestart = true;
      }
      attempts += 1;
      if (attempts >= 40) {
        setPending(false);
        setError(true);
        return;
      }
      timer = window.setTimeout(() => void checkService(), 500);
    }

    timer = window.setTimeout(() => void checkService(), 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pending]);

  if (!status?.restart_required || !status.restart_supported) return null;

  async function requestRestart() {
    setError(false);
    try {
      await apiPost("/api/system/restart", {});
      setPending(true);
    } catch {
      setPending(false);
      setError(true);
    }
  }

  return (
    <div className="fixed bottom-40 left-4 right-4 z-50 mx-auto max-w-md lg:bottom-24 lg:left-auto lg:right-6">
      <div className="surface-card flex items-center justify-between gap-3 rounded-2xl border-[var(--accent-primary)] p-3.5 shadow-xl">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <RefreshCw className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{pending ? t("backend_restart_pending") : t("backend_restart_available")}</p>
            <p className="text-xs text-[var(--text-muted)]">{error ? t("backend_restart_failed") : pending ? t("backend_restart_waiting") : t("backend_restart_summary")}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void requestRestart()}
          disabled={pending}
          className="btn-accent shrink-0 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-60"
        >
          {pending ? t("backend_restart_pending") : t("backend_restart_action")}
        </button>
      </div>
    </div>
  );
}
