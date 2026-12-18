"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";
import OfflineIndicator from "./OfflineIndicator";

const VERSION_CHECK_INTERVAL_MS = 5 * 60 * 1000; // cada 5 min
const VISIBILITY_THROTTLE_MS = 30 * 1000; // mínimo 30s entre chequeos al volver a la app

export default function PwaRegistrar() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const initialVersionRef = useRef<string | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);

  const checkServerVersion = useCallback(async (force = false) => {
    if (typeof window === "undefined" || !navigator.onLine) return;

    const now = Date.now();
    if (!force && now - lastCheckAtRef.current < VISIBILITY_THROTTLE_MS) {
      return;
    }
    lastCheckAtRef.current = now;

    try {
      // Buscar actualización del Service Worker si ya está registrado
      registrationRef.current?.update().catch(() => {});

      const res = await fetch(`/api/v1/version?t=${now}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return;

      const data = await res.json();
      const serverVersion = typeof data?.version === "string" ? data.version : null;
      if (!serverVersion || serverVersion === "dev") return;

      if (!initialVersionRef.current) {
        initialVersionRef.current = serverVersion;
        return;
      }

      if (serverVersion !== initialVersionRef.current) {
        setUpdateAvailable(true);
        setDismissed(false);
      }
    } catch {
      // Silencioso si hay micro-corte de red
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Registrar Service Worker y detectar nuevas versiones del worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          registrationRef.current = reg;

          if (reg.waiting) {
            waitingWorkerRef.current = reg.waiting;
            setUpdateAvailable(true);
          }

          reg.onupdatefound = () => {
            const installingWorker = reg.installing;
            if (!installingWorker) return;

            installingWorker.onstatechange = () => {
              if (
                installingWorker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                waitingWorkerRef.current = installingWorker;
                setUpdateAvailable(true);
                setDismissed(false);
              }
            };
          };
        })
        .catch((err) => {
          console.warn("[Vidjs PWA] Error registrando Service Worker:", err);
        });
    }

    // 2. Chequeo inicial de versión de build + chequeo al volver de segundo plano / reconectar
    checkServerVersion(true);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkServerVersion(false);
      }
    };

    const handleOnline = () => {
      checkServerVersion(true);
    };

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        checkServerVersion(false);
      }
    }, VERSION_CHECK_INTERVAL_MS);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, [checkServerVersion]);

  const handleApplyUpdate = async () => {
    setIsApplying(true);
    try {
      if (waitingWorkerRef.current) {
        waitingWorkerRef.current.postMessage({ type: "SKIP_WAITING" });
      }
      if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHES" });
      }
      if ("caches" in window) {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      }
    } catch {
      // Continuar con recarga aunque falle limpieza de cache
    }
    window.location.reload();
  };

  return (
    <>
      <OfflineIndicator />

      {updateAvailable && !dismissed && (
        <aside
          role="status"
          aria-live="polite"
          aria-label="Actualización disponible"
          className="fixed bottom-20 sm:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[9998] pointer-events-auto animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <div className="p-3 rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-amber-400/50 shadow-[0_12px_36px_rgba(0,0,0,0.75)] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500/25 to-fuchsia-600/25 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-black text-white truncate">
                  Nueva actualización lista
                </p>
                <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                  Toca para cargar las últimas mejoras
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleApplyUpdate}
                disabled={isApplying}
                className="h-8 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-500 hover:from-amber-300 hover:to-fuchsia-400 text-zinc-950 text-[11px] font-black flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all disabled:opacity-60 shadow-md"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isApplying ? "animate-spin" : ""}`} />
                <span>{isApplying ? "Cargando..." : "Actualizar"}</span>
              </button>

              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Cerrar aviso de actualización"
                className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
