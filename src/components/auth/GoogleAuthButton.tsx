"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, RefreshCw, ShieldCheck, X } from "lucide-react";

interface GoogleAuthButtonProps {
  label?: string;
  disabled?: boolean;
  initialEmail?: string;
  modalTitle?: string;
  modalSubtitle?: string;
  confirmButtonLabel?: string;
  onCredential: (credential: string) => Promise<void> | void;
  onRequestGmailPin: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onVerifyGmailPin: (email: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
}

function GoogleLogoSvg({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  label = "Continuar con Google",
  disabled = false,
  initialEmail = "",
  modalTitle = "Acceso Rápido con Gmail",
  modalSubtitle = "Ingresa sin contraseña verificando tu correo registrado",
  confirmButtonLabel = "Confirmar y Entrar",
  onCredential,
  onRequestGmailPin,
  onVerifyGmailPin,
}: GoogleAuthButtonProps) {
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const gisContainerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;

  const [gisReady, setGisReady] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [gmailAddress, setGmailAddress] = useState(initialEmail);
  const [gmailPin, setGmailPin] = useState("");
  const [gmailStep, setGmailStep] = useState<"EMAIL" | "PIN">("EMAIL");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail && !gmailAddress) {
      setGmailAddress(initialEmail);
    }
  }, [initialEmail, gmailAddress]);

  useEffect(() => {
    if (!googleClientId || typeof window === "undefined") return;

    let cancelled = false;

    const initGisButton = () => {
      if (cancelled) return;
      const gsi = (window as any).google?.accounts?.id;
      if (!gsi) return;

      gsi.initialize({
        client_id: googleClientId,
        ux_mode: "popup",
        callback: (response: { credential?: string }) => {
          if (response?.credential) {
            onCredentialRef.current(response.credential);
          }
        },
      });

      if (gisContainerRef.current) {
        gisContainerRef.current.innerHTML = "";
        const width = Math.min(360, Math.max(240, gisContainerRef.current.offsetWidth || 320));
        gsi.renderButton(gisContainerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          locale: "es",
          width,
        });
        setGisReady(true);
      }
    };

    if ((window as any).google?.accounts?.id) {
      initGisButton();
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", initGisButton);
      return () => {
        cancelled = true;
        existingScript.removeEventListener("load", initGisButton);
      };
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGisButton;
    document.body.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [googleClientId]);

  const openGmailFallback = () => {
    setIsModalOpen(true);
    setGmailStep("EMAIL");
    setGmailPin("");
    setGmailError(null);
    if (initialEmail) setGmailAddress(initialEmail);
  };

  const handleRequestPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gmailAddress.trim()) return;
    setIsSubmitting(true);
    setGmailError(null);
    try {
      const res = await onRequestGmailPin(gmailAddress.trim());
      if (!res.ok) {
        setGmailError(res.error || "No se pudo enviar el código.");
        return;
      }
      setGmailStep("PIN");
    } catch {
      setGmailError("Error al conectar con el servidor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gmailPin.trim()) return;
    setIsSubmitting(true);
    setGmailError(null);
    try {
      const res = await onVerifyGmailPin(gmailAddress.trim(), gmailPin.trim());
      if (!res.ok) {
        setGmailError(res.error || "Código inválido o expirado.");
        return;
      }
      setIsModalOpen(false);
    } catch {
      setGmailError("Error al verificar el código.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        {googleClientId && (
          <div className="w-full flex flex-col items-center">
            <div
              ref={gisContainerRef}
              className={`w-full flex justify-center min-h-[42px] ${
                disabled ? "pointer-events-none opacity-60" : ""
              }`}
            />
          </div>
        )}

        {(!googleClientId || !gisReady) && (
          <button
            type="button"
            onClick={openGmailFallback}
            disabled={disabled}
            className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-zinc-100 text-zinc-800 font-bold text-xs flex items-center justify-center gap-3 shadow-md hover:shadow-lg transition-all border border-zinc-200 cursor-pointer active:scale-[0.98] disabled:opacity-60"
          >
            <GoogleLogoSvg className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        )}

        {googleClientId && gisReady && (
          <div className="text-center">
            <button
              type="button"
              onClick={openGmailFallback}
              disabled={disabled}
              className="text-[11px] text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              O ingresar con código de verificación a tu Gmail
            </button>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-zinc-950 border border-zinc-800 shadow-2xl p-6 text-white space-y-5"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shadow-lg shrink-0">
                  <GoogleLogoSvg className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{modalTitle}</h3>
                  <p className="text-[11px] text-zinc-400">{modalSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Cerrar"
                className="p-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {gmailError && (
              <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/60 text-red-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{gmailError}</span>
              </div>
            )}

            {gmailStep === "EMAIL" ? (
              <form onSubmit={handleRequestPin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Tu dirección de correo Gmail:
                  </label>
                  <input
                    type="email"
                    required
                    value={gmailAddress}
                    onChange={(e) => setGmailAddress(e.target.value)}
                    placeholder="ejemplo@gmail.com"
                    className="w-full px-3.5 py-2.5 bg-zinc-900 border border-zinc-700 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400"
                  />
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Te enviaremos un código de seguridad de 6 dígitos para acceder al instante.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !gmailAddress.trim()}
                  className="w-full py-3 rounded-xl bg-white hover:bg-zinc-100 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verificando Gmail...</span>
                    </>
                  ) : (
                    <span>Enviar Código a mi Gmail</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyPin} className="space-y-4">
                <div className="p-3 bg-zinc-900 rounded-xl text-xs text-zinc-300 space-y-1">
                  <p>
                    Código enviado a: <strong className="text-white">{gmailAddress}</strong>
                  </p>
                  <p className="text-[11px] text-zinc-400">Revisa tu bandeja de entrada o spam.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Código de 6 dígitos recibido:
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={gmailPin}
                    onChange={(e) => setGmailPin(e.target.value)}
                    placeholder="123456"
                    className="w-full px-4 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-center text-2xl font-mono font-bold tracking-widest text-cyan-300 placeholder-zinc-600 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || gmailPin.length < 6}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Accediendo...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>{confirmButtonLabel}</span>
                    </>
                  )}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setGmailStep("EMAIL")}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cambiar de correo
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
