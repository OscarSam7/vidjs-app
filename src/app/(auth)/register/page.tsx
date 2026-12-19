"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Mail,
  Lock,
  User,
  Phone,
  ArrowRight,
  Sparkles,
  Headphones,
  CheckCircle2,
  Mic,
  Disc3,
  UtensilsCrossed,
  Clock,
  ShieldCheck,
  MessageCircle,
  LogIn,
  Eye,
  EyeOff
} from "lucide-react";
import { ZynkoLogo } from "@/components/ui/ZynkoLogo";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { ModularServicesPicker } from "@/components/billing/ModularServicesPicker";
import { ServiceModuleId } from "@/lib/billing/plan-modules";

export default function RegisterPage() {
  const [ownerName, setOwnerName] = useState("");
  const [venueName, setVenueName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [serviceType, setServiceType] = useState<"FULL_VENUE" | "AUDIO_CABINA_PRO" | "KARAOKE_BAR">("FULL_VENUE");
  const [selectedModules, setSelectedModules] = useState<ServiceModuleId[]>(["MUSIC"]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registeredData, setRegisteredData] = useState<{
    venueName: string;
    ownerName: string;
    email: string;
    phone?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName,
          venueName,
          email,
          password,
          phone,
          serviceType,
          enabledModules: selectedModules,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "No se pudo completar el registro.");
      }

      // Si está pendiente de aprobación por el Super Admin (Opción A)
      if (data.pendingApproval) {
        setRegisteredData({
          venueName,
          ownerName,
          email,
          phone,
        });
        return;
      }

      // Redirección si se activase automáticamente
      if (serviceType === "AUDIO_CABINA_PRO") {
        window.location.href = "/dashboard/dj";
      } else {
        window.location.href = "/dashboard";
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Ocurrió un error inesperado al registrar el establecimiento.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070709] bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,50,220,0.25),rgba(255,255,255,0))] flex flex-col justify-center items-center px-4 py-12 relative">
      {/* Selector de idioma global (ES / PT / EN) */}
      <div className="fixed top-4 right-4 z-30">
        <LanguageSwitcher variant="pills" />
      </div>

      {/* Glow decorativo de fondo */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-lg relative z-10">
        {/* Cabecera de Marca CYNKO */}
        <div className="text-center mb-8">
          <Link href="/login" className="inline-flex items-center justify-center mb-3 hover:opacity-90 transition-opacity">
            <ZynkoLogo size="xl" subtitle="VENUES & ENTERTAINMENT OS" />
          </Link>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-2">
            Registra tu Establecimiento
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            Configura tu local y comienza a operar con pedidos, cabina de audio o control de acceso.
          </p>
        </div>

        {/* Tarjeta de Registro o Confirmación de Espera */}
        <div className="bg-zinc-900/70 border border-zinc-800/80 backdrop-blur-xl rounded-3xl p-6 sm:p-8 shadow-2xl">
          {registeredData ? (
            /* Pantalla de Confirmación de Solicitud Recibida (Opción A) */
            <div className="text-center space-y-6 py-4 animate-fade-in">
              <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-amber-500/20 blur-xl animate-pulse" />
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-fuchsia-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-xl relative z-10">
                  <Clock className="w-8 h-8 animate-spin-slow" />
                </div>
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-950/80 border border-amber-500/40 text-[11px] font-mono font-black text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>SOLICITUD REGISTRADA CON ÉXITO</span>
                </div>
                <h2 className="text-2xl font-black text-white">
                  ¡Pendiente de Aprobación!
                </h2>
                <p className="text-sm text-zinc-300 max-w-sm mx-auto leading-relaxed">
                  Tu establecimiento <strong className="text-white font-bold">{registeredData.venueName}</strong> ha sido creado en el sistema.
                </p>
              </div>

              {/* Caja de Datos */}
              <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-left space-y-2 text-xs">
                <div className="flex justify-between items-center text-zinc-400">
                  <span>Dueño registrado:</span>
                  <span className="text-white font-bold">{registeredData.ownerName}</span>
                </div>
                <div className="flex justify-between items-center text-zinc-400">
                  <span>Correo:</span>
                  <span className="text-cyan-400 font-mono">{registeredData.email}</span>
                </div>
                {registeredData.phone && (
                  <div className="flex justify-between items-center text-zinc-400">
                    <span>Teléfono / WhatsApp:</span>
                    <span className="text-emerald-400 font-mono">{registeredData.phone}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-zinc-800 flex justify-between items-center">
                  <span className="text-zinc-400">Estado de cuenta:</span>
                  <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 text-[10px] font-black">
                    REVISIÓN SUPER ADMIN
                  </span>
                </div>
              </div>

              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm mx-auto">
                Para garantizar la seguridad de la plataforma, el Super Administrador activará tu acceso en breve. Una vez habilitado, podrás ingresar con tu contraseña o directamente con tu cuenta de <strong className="text-white">Google</strong> ({registeredData.email}).
              </p>

              {/* Botones de Acción */}
              <div className="pt-2 space-y-3">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `¡Hola! Acabo de registrar mi local "${registeredData.venueName}" en CYNKO OS con el correo ${registeredData.email} y solicito la activación de mi cuenta.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-black font-black text-xs rounded-xl shadow-lg shadow-emerald-950/60 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>Avisar al Administrador por WhatsApp</span>
                </a>

                <Link
                  href={`/login?email=${encodeURIComponent(registeredData.email)}`}
                  className="w-full py-2.5 px-4 bg-white hover:bg-zinc-100 text-zinc-900 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>Ingresar con Google / Iniciar Sesión</span>
                </Link>
              </div>
            </div>
          ) : (
            /* Formulario Normal de Registro */
            <>
              {error && (
                <div className="mb-6 p-4 bg-rose-950/40 border border-rose-800/60 rounded-2xl text-rose-300 text-xs flex items-start gap-2.5">
                  <span className="font-bold">Error:</span>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Selección Modular a Medida (Opción A: Checks Libres por Servicio) */}
                <div className="p-3.5 rounded-2xl bg-zinc-950/60 border border-purple-500/25">
                  <ModularServicesPicker
                    selectedModules={selectedModules}
                    onChange={(next) => {
                      setSelectedModules(next);
                      if (next.length === 1 && next[0] === "MUSIC") {
                        setServiceType("AUDIO_CABINA_PRO");
                      } else {
                        setServiceType("FULL_VENUE");
                      }
                    }}
                    compact={true}
                    showPricing={true}
                  />
                </div>

                {/* Nombre del Establecimiento */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Nombre del Establecimiento / Marca *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 absolute left-3.5 top-3 text-zinc-500" />
                    <input
                      type="text"
                      required
                      value={venueName}
                      onChange={(e) => setVenueName(e.target.value)}
                      placeholder="Ej. Sky Lounge Bar, Discoteca Olimpo..."
                      className="w-full pl-10 pr-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
                    />
                  </div>
                </div>

                {/* Nombre del Propietario */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Nombre Completo del Responsable *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3 text-zinc-500" />
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Ej. Carlos Mendoza"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
                    />
                  </div>
                </div>

                {/* Correo Electrónico */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                    Correo Electrónico (Tu usuario de acceso) *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-3 text-zinc-500" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@tulocal.com"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
                    />
                  </div>
                </div>

                {/* Contraseña y Teléfono */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                      Contraseña (Mín. 8 caracteres) *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3.5 top-3 text-zinc-500" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full pl-10 pr-11 py-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white transition-colors p-1 rounded-lg cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                      WhatsApp / Celular (Opcional)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 absolute left-3.5 top-3 text-zinc-500" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+595 9..."
                        className="w-full pl-10 pr-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Botón de Envío */}
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3.5 px-4 bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white font-bold text-sm rounded-xl transition-all shadow-lg shadow-fuchsia-600/30 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Enviando solicitud de registro...</span>
                      </>
                    ) : (
                      <>
                        <span>Solicitar Registro de Local</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Enlace a Iniciar Sesión */}
              <div className="mt-6 pt-5 border-t border-zinc-800/80 text-center">
                <p className="text-xs text-zinc-400">
                  ¿Ya tienes una cuenta registrada?{" "}
                  <Link href="/login" className="text-fuchsia-400 hover:text-fuchsia-300 font-bold underline transition-colors">
                    Inicia sesión aquí
                  </Link>
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
