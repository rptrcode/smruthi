import { RefreshCw, X } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useI18n } from "../lib/i18n";

export function PwaUpdateBanner() {
  const { t } = useI18n();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.warn("SW registration error", error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-3 right-3 z-50 mx-auto max-w-md sm:left-auto sm:right-5">
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[var(--accent-primary)] p-3.5 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <RefreshCw className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold">{t("pwa_update_available")}</p>
            <p className="text-xs text-[var(--text-muted)]">{t("pwa_update_summary")}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="btn-accent min-h-11 rounded-xl px-4 py-2 text-sm font-semibold"
          >
            {t("pwa_reload")}
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label={t("pwa_dismiss")}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
