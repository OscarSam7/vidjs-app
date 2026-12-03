"use client";

import React, { useState, useMemo, useRef } from "react";
import {
  X,
  Sparkles,
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  CreditCard,
  AlertCircle,
  Loader2,
  Megaphone,
  Check,
  Music,
  Mic2,
  Flame,
  Utensils,
  Ticket,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Upload,
  Image as ImageIcon,
  Trash2,
  Link2,
  Navigation,
  ExternalLink,
} from "lucide-react";

interface PromoteEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultOrganizerName?: string;
  defaultOrganizerEmail?: string;
  defaultOrganizerPhone?: string;
  isClientLoggedIn?: boolean;
  onRegisterToEdit?: (prefill: {
    name: string;
    email: string;
    phone: string;
    trackingCode: string;
  }) => void;
}

const PROMO_PLANS = [
  {
    code: "STANDARD" as const,
    name: "Cartelera Estándar",
    priceLabel: "Gs. 150.000",
    badge: "7 días",
    desc: "Publicación en cartelera de eventos y búsquedas por categoría.",
  },
  {
    code: "CAROUSEL_7D" as const,
    name: "Carrusel Portada VIP",
    priceLabel: "Gs. 350.000",
    badge: "MÁS POPULAR • 7 días",
    popular: true,
    desc: "Aparece destacado en el Carrusel Principal de la Super App CYNKO.",
  },
  {
    code: "FULL_PROMO_15D" as const,
    name: "Full Promo Festival",
    priceLabel: "Gs. 650.000",
    badge: "15 días + Taquilla QR",
    desc: "Carrusel Principal prioritario 15 días + venta de entradas QR Cynko Pass.",
  },
];

const EVENT_CATEGORIES = [
  { id: "FIESTA", label: "Fiesta / Discoteca", icon: Flame, accent: "from-fuchsia-600 to-amber-500" },
  { id: "CONCIERTO", label: "Concierto / Show", icon: Music, accent: "from-purple-600 to-indigo-500" },
  { id: "FESTIVAL", label: "Festival", icon: Sparkles, accent: "from-amber-500 to-orange-500" },
  { id: "KARAOKE", label: "Karaoke / Concurso", icon: Mic2, accent: "from-pink-600 to-purple-600" },
  { id: "FERIA", label: "Feria / Gastronomía", icon: Utensils, accent: "from-emerald-600 to-teal-500" },
  { id: "OTRO", label: "Otro Evento", icon: Ticket, accent: "from-cyan-600 to-blue-600" },
];

const QUICK_TIMES = ["18:00", "20:00", "21:00", "22:00", "23:00", "00:00"];
const WEEKDAYS_SHORT = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];
const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function toDateKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getNextWeekday(targetDay: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const diff = (targetDay - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d;
}

export function PromoteEventModal({
  isOpen,
  onClose,
  defaultOrganizerName = "",
  defaultOrganizerEmail = "",
  defaultOrganizerPhone = "",
  isClientLoggedIn = false,
  onRegisterToEdit,
}: PromoteEventModalProps) {
  const todayKey = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return toDateKey(t);
  }, []);

  const defaultDateKey = useMemo(() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    return toDateKey(t);
  }, []);

  const [planCode, setPlanCode] = useState<"STANDARD" | "CAROUSEL_7D" | "FULL_PROMO_15D">("CAROUSEL_7D");
  const [organizerName, setOrganizerName] = useState(defaultOrganizerName);
  const [organizerPhone, setOrganizerPhone] = useState(defaultOrganizerPhone);
  const [organizerEmail, setOrganizerEmail] = useState(defaultOrganizerEmail);
  const [eventName, setEventName] = useState("");
  const [eventType, setEventType] = useState("FIESTA");

  // Modern Date & Time Picker state
  const [selectedDateKey, setSelectedDateKey] = useState(defaultDateKey);
  const [selectedHour, setSelectedHour] = useState(22);
  const [selectedMinute, setSelectedMinute] = useState(0);
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [locationName, setLocationName] = useState("");
  const [city, setCity] = useState("Asunción");
  const [mapUrl, setMapUrl] = useState("");
  const [locatingGps, setLocatingGps] = useState(false);
  const [ticketPriceLabel, setTicketPriceLabel] = useState("");
  const [ticketTiers, setTicketTiers] = useState<
    Array<{ name: string; priceGs: string; quantity: string }>
  >([{ name: "General", priceGs: "", quantity: "" }]);
  const [enableQrTickets, setEnableQrTickets] = useState(false);
  const [ticketBillingMode, setTicketBillingMode] = useState<"FIXED" | "PER_TICKET_GS" | "PER_TICKET_PERCENT">("FIXED");
  const [ticketUnitPrice, setTicketUnitPrice] = useState<string>("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerFileName, setBannerFileName] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [bannerInputMode, setBannerInputMode] = useState<"file" | "url">("file");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"TRANSFER" | "QR_PAGOS" | "PIX">("TRANSFER");
  const [paymentReference, setPaymentReference] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInfo, setCreatedInfo] = useState<{
    id: string;
    eventName: string;
    planName: string;
    amountGs: number;
  } | null>(null);

  const quickDateOptions = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const nextFri = getNextWeekday(5);
    const nextSat = getNextWeekday(6);

    const list = [
      { label: "Hoy", key: toDateKey(today), sub: `${today.getDate()}/${today.getMonth() + 1}` },
      { label: "Mañana", key: toDateKey(tomorrow), sub: `${tomorrow.getDate()}/${tomorrow.getMonth() + 1}` },
      { label: "Viernes", key: toDateKey(nextFri), sub: `${nextFri.getDate()}/${nextFri.getMonth() + 1}` },
      { label: "Sábado", key: toDateKey(nextSat), sub: `${nextSat.getDate()}/${nextSat.getMonth() + 1}` },
    ];
    // Deduplicate by date key
    const seen = new Set<string>();
    return list.filter((item) => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    });
  }, []);

  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday = 0 ... Sunday = 6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ key: string; day: number; disabled: boolean } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const key = toDateKey(dateObj);
      cells.push({ key, day: d, disabled: key < todayKey });
    }
    return cells;
  }, [calendarMonth, todayKey]);

  const formattedEventDate = useMemo(() => {
    const [y, m, d] = selectedDateKey.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, selectedHour, selectedMinute);
    const datePart = dt.toLocaleDateString("es-PY", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const hh = String(selectedHour).padStart(2, "0");
    const mm = String(selectedMinute).padStart(2, "0");
    return `${datePart} · ${hh}:${mm} hs`;
  }, [selectedDateKey, selectedHour, selectedMinute]);

  if (!isOpen) return null;

  const selectedPlan = PROMO_PLANS.find((p) => p.code === planCode) || PROMO_PLANS[1];
  const composedIsoDate = `${selectedDateKey}T${String(selectedHour).padStart(2, "0")}:${String(selectedMinute).padStart(2, "0")}`;

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const adjustHour = (delta: number) => {
    setSelectedHour((prev) => (prev + delta + 24) % 24);
  };

  const adjustMinute = (delta: number) => {
    setSelectedMinute((prev) => (prev + delta + 60) % 60);
  };

  const handleFlyerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError("Selecciona un archivo de imagen válido (JPG, PNG o WebP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("El flyer no puede superar los 10 MB.");
      return;
    }

    setUploadingBanner(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("La imagen está dañada o no es compatible."));
          img.onload = () => {
            const maxW = 1200;
            const maxH = 1200;
            let { width, height } = img;
            if (width > maxW || height > maxH) {
              const ratio = Math.min(maxW / width, maxH / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              resolve(String(reader.result));
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", 0.82));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      setBannerUrl(dataUrl);
      setBannerFileName(file.name);
    } catch (err: any) {
      setError(err?.message || "No se pudo procesar el flyer.");
    } finally {
      setUploadingBanner(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveFlyer = () => {
    setBannerUrl("");
    setBannerFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDetectGps = () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Tu navegador no soporta ubicación GPS. Puedes pegar un enlace de Google Maps.");
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setMapUrl(`https://www.google.com/maps?q=${lat},${lng}`);
        setLocatingGps(false);
      },
      () => {
        setError("No pudimos obtener tu ubicación GPS. Verificá los permisos o pegá el enlace de Google Maps.");
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const parsedTiers = ticketTiers
        .map((t) => ({
          name: t.name.trim(),
          priceGs: Number(String(t.priceGs).replace(/[^0-9]/g, "")) || 0,
          quantity: Number(String(t.quantity).replace(/[^0-9]/g, "")) || undefined,
        }))
        .filter((t) => t.name.length > 0 && (t.priceGs > 0 || t.name.toLowerCase().includes("libre") || t.name.toLowerCase().includes("gratis")));

      const res = await fetch("/api/v1/client/promote-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizerName,
          organizerPhone,
          organizerEmail,
          eventName,
          eventType,
          eventDate: composedIsoDate,
          locationName,
          city,
          mapUrl,
          ticketPriceLabel,
          ticketTiers: parsedTiers,
          bannerUrl,
          description,
          planCode,
          paymentMethod,
          paymentReference,
          enableQrTickets,
          ticketBillingMode,
          ticketUnitPrice:
            Number(ticketUnitPrice.replace(/[^0-9]/g, "")) ||
            (parsedTiers.find((t) => t.priceGs > 0)?.priceGs ?? 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo registrar tu solicitud.");
        return;
      }
      setCreatedInfo(json.submission);
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-zinc-950 border border-amber-400/40 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-fuchsia-500 to-purple-600" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-fuchsia-600 flex items-center justify-center text-white shrink-0 shadow-lg">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white truncate">
                Lanza tu Evento en el Carrusel CYNKO
              </h3>
              <p className="text-[11px] text-zinc-400 truncate">
                Promociona tu fiesta, concierto o festival frente a miles de usuarios activos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 max-h-[82vh] overflow-y-auto">
          {createdInfo ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-black text-white">¡Solicitud de Publicación Recibida!</h4>
                <p className="text-xs text-zinc-300 max-w-md mx-auto">
                  Tu evento <strong className="text-amber-300">{createdInfo.eventName}</strong> con el plan{" "}
                  <strong>{createdInfo.planName}</strong> fue registrado correctamente. Verificaremos tu pago y lo activaremos en el Carrusel Principal a la brevedad.
                </p>
              </div>
              <div className="inline-block px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300">
                Código de seguimiento: <strong className="text-amber-300">{createdInfo.id.slice(-8).toUpperCase()}</strong>
              </div>
              {!isClientLoggedIn && onRegisterToEdit && (
                <div className="p-3.5 rounded-2xl bg-purple-950/35 border border-purple-500/40 max-w-md mx-auto space-y-2">
                  <p className="text-[11px] text-purple-200 leading-relaxed">
                    ¿Querés poder <strong>editar tu evento (1 vez)</strong>? Registrate con el mismo WhatsApp o correo que ingresaste.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const code = createdInfo.id.slice(-8).toUpperCase();
                      onRegisterToEdit({
                        name: organizerName.trim(),
                        email: organizerEmail.trim(),
                        phone: organizerPhone.trim(),
                        trackingCode: code,
                      });
                      onClose();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-xs font-black cursor-pointer shadow-md"
                  >
                    ✏️ Registrarme con estos datos para editar (1 vez)
                  </button>
                </div>
              )}
              <div>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black cursor-pointer"
                >
                  Entendido
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* 1. Selector de Plan Pago */}
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>1. Elige tu Plan de Publicación</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PROMO_PLANS.map((plan) => {
                    const active = planCode === plan.code;
                    return (
                      <button
                        key={plan.code}
                        type="button"
                        onClick={() => setPlanCode(plan.code)}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          active
                            ? "bg-purple-950/50 border-amber-400 ring-1 ring-amber-400/50 shadow-lg"
                            : "bg-zinc-900/70 border-zinc-800 hover:border-zinc-700"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                              {plan.badge}
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>
                          <div className="text-xs font-black text-white">{plan.name}</div>
                          <div className="text-sm font-black text-amber-300 font-mono">{plan.priceLabel}</div>
                        </div>
                        <p className="text-[10px] text-zinc-400 leading-snug">{plan.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Datos del Evento */}
              <div className="space-y-4 pt-3 border-t border-zinc-800">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1.5">Nombre del Evento *</label>
                  <input
                    type="text"
                    required
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="Ej: Sunset Rooftop Electronic Party"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                {/* Categoría Moderna en Tarjetas Interactivas (sin select nativo) */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-zinc-300">Categoría del Evento</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {EVENT_CATEGORIES.map((cat) => {
                      const Icon = cat.icon;
                      const active = eventType === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setEventType(cat.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                            active
                              ? "bg-purple-950/60 border-amber-400 ring-1 ring-amber-400/40 shadow-md"
                              : "bg-zinc-900/80 border-zinc-800 hover:border-zinc-700"
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              active
                                ? `bg-gradient-to-tr ${cat.accent} text-white shadow`
                                : "bg-zinc-800 text-zinc-400"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[11px] font-bold leading-tight ${active ? "text-white" : "text-zinc-300"}`}>
                            {cat.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selector Moderno de Fecha y Hora */}
                <div className="p-3.5 rounded-2xl bg-zinc-900/75 border border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      <span>Fecha y Hora *</span>
                    </label>
                    <span className="px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-[11px] font-black text-amber-300 capitalize">
                      {formattedEventDate}
                    </span>
                  </div>

                  {/* Accesos Rápidos de Fecha + Botón Calendario */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quickDateOptions.map((opt) => {
                      const active = selectedDateKey === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setSelectedDateKey(opt.key);
                            setShowCalendar(false);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            active
                              ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 border-purple-400 text-white shadow"
                              : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className={`text-[10px] font-mono ${active ? "text-white/80" : "text-zinc-500"}`}>
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setShowCalendar((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        showCalendar
                          ? "bg-amber-400/20 border-amber-400 text-amber-300"
                          : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-amber-400/50"
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{showCalendar ? "Ocultar calendario" : "Elegir otra fecha"}</span>
                    </button>
                  </div>

                  {/* Mini Calendario Mensual Interactivo */}
                  {showCalendar && (
                    <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => shiftMonth(-1)}
                          aria-label="Mes anterior"
                          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-black text-white">
                          {MONTHS_ES[calendarMonth.month]} {calendarMonth.year}
                        </span>
                        <button
                          type="button"
                          onClick={() => shiftMonth(1)}
                          aria-label="Mes siguiente"
                          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-7 gap-1 text-center">
                        {WEEKDAYS_SHORT.map((wd) => (
                          <div key={wd} className="text-[10px] font-bold text-zinc-500 py-1">
                            {wd}
                          </div>
                        ))}
                        {calendarDays.map((cell, i) =>
                          cell ? (
                            <button
                              key={cell.key}
                              type="button"
                              disabled={cell.disabled}
                              onClick={() => {
                                setSelectedDateKey(cell.key);
                                setShowCalendar(false);
                              }}
                              className={`h-8 rounded-lg text-xs font-bold transition-all ${
                                cell.disabled
                                  ? "text-zinc-700 cursor-not-allowed"
                                  : cell.key === selectedDateKey
                                  ? "bg-gradient-to-tr from-amber-500 to-fuchsia-600 text-white shadow cursor-pointer"
                                  : "text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                              }`}
                            >
                              {cell.day}
                            </button>
                          ) : (
                            <div key={`empty-${i}`} />
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {/* Selector de Hora Moderno: Píldoras + Ajuste Fino */}
                  <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-zinc-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-fuchsia-400" />
                        <span>Horario de inicio</span>
                      </span>
                      {/* Ajuste fino Hora : Minutos */}
                      <div className="flex items-center gap-1.5 bg-zinc-950 px-2 py-1 rounded-xl border border-zinc-800">
                        <button
                          type="button"
                          onClick={() => adjustHour(-1)}
                          aria-label="Restar hora"
                          className="w-6 h-6 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-black text-white">
                          {String(selectedHour).padStart(2, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustHour(1)}
                          aria-label="Sumar hora"
                          className="w-6 h-6 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>

                        <span className="text-xs font-black text-amber-400 px-0.5">:</span>

                        <button
                          type="button"
                          onClick={() => adjustMinute(-15)}
                          aria-label="Restar 15 minutos"
                          className="w-6 h-6 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-black text-white">
                          {String(selectedMinute).padStart(2, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustMinute(15)}
                          aria-label="Sumar 15 minutos"
                          className="w-6 h-6 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {QUICK_TIMES.map((t) => {
                        const [h, m] = t.split(":").map(Number);
                        const active = selectedHour === h && selectedMinute === m;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              setSelectedHour(h);
                              setSelectedMinute(m);
                            }}
                            className={`py-1.5 rounded-xl border text-[11px] font-mono font-black transition-all cursor-pointer ${
                              active
                                ? "bg-amber-400 text-black border-amber-300 shadow"
                                : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Ubicación y Detalles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-amber-400" />
                      Lugar / Local *
                    </label>
                    <input
                      type="text"
                      required
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      placeholder="Ej: Terraza Costanera"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">Ciudad</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Ej: Asunción"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-bold text-zinc-300 flex items-center gap-1">
                        <Navigation className="w-3 h-3 text-cyan-400" />
                        <span>Ubicación GPS / Google Maps (Opcional)</span>
                      </label>
                      <button
                        type="button"
                        disabled={locatingGps}
                        onClick={handleDetectGps}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 text-[10px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-all"
                      >
                        {locatingGps ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Navigation className="w-3 h-3" />
                        )}
                        <span>{locatingGps ? "Obteniendo GPS..." : "📍 Usar mi ubicación GPS"}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={mapUrl}
                        onChange={(e) => setMapUrl(e.target.value)}
                        placeholder="Pega enlace de Google Maps o usa tu GPS actual"
                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400"
                      />
                      {mapUrl.trim() && (
                        <a
                          href={
                            /^https?:\/\//i.test(mapUrl.trim())
                              ? mapUrl.trim()
                              : `https://www.google.com/maps?q=${encodeURIComponent(mapUrl.trim())}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold flex items-center gap-1 shrink-0"
                          title="Verificar ubicación en Google Maps"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Ver Mapa</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-zinc-900/75 border border-zinc-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        <span>Precios de Entradas / Sectores ({ticketTiers.length})</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setTicketTiers((prev) => [...prev, { name: "", priceGs: "", quantity: "" }])
                        }
                        className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Agregar opción</span>
                      </button>
                    </div>

                    {/* Atajos rápidos de sectores comunes */}
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { name: "Anticipada", priceGs: "30000" },
                        { name: "General", priceGs: "50000" },
                        { name: "VIP", priceGs: "100000" },
                        { name: "Camarote / Mesa VIP", priceGs: "500000" },
                        { name: "Sector Campo", priceGs: "40000" },
                        { name: "Entrada Libre", priceGs: "0" },
                      ].map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setTicketTiers((prev) => {
                              // Si solo existe la fila inicial vacía, reemplazarla; si no, agregar nueva opción
                              if (prev.length === 1 && !prev[0].priceGs && prev[0].name === "General") {
                                return [{ name: preset.name, priceGs: preset.priceGs, quantity: "" }];
                              }
                              if (prev.some((t) => t.name.toLowerCase() === preset.name.toLowerCase())) {
                                return prev;
                              }
                              return [...prev, { name: preset.name, priceGs: preset.priceGs, quantity: "" }];
                            });
                          }}
                          className="px-2 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-400/50 text-[10px] font-bold text-zinc-300 hover:text-amber-200 cursor-pointer transition-colors"
                        >
                          + {preset.name}
                        </button>
                      ))}
                    </div>

                    {/* Lista dinámica de opciones de entradas */}
                    <div className="space-y-2">
                      {ticketTiers.map((tier, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 gap-2 items-center bg-zinc-950/80 p-2 rounded-xl border border-zinc-800"
                        >
                          <input
                            type="text"
                            value={tier.name}
                            onChange={(e) =>
                              setTicketTiers((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                              )
                            }
                            placeholder="Ej: General, VIP, Camarote..."
                            className="col-span-5 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                          <input
                            type="number"
                            min={0}
                            step={5000}
                            value={tier.priceGs}
                            onChange={(e) =>
                              setTicketTiers((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, priceGs: e.target.value } : item))
                              )
                            }
                            placeholder="Precio Gs."
                            className="col-span-4 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                          />
                          <input
                            type="number"
                            min={1}
                            value={tier.quantity}
                            onChange={(e) =>
                              setTicketTiers((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, quantity: e.target.value } : item))
                              )
                            }
                            placeholder="Cupo"
                            className="col-span-2 px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setTicketTiers((prev) =>
                                prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ name: "", priceGs: "", quantity: "" }]
                              )
                            }
                            className="col-span-1 p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/60 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                            title="Quitar opción"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Subir Archivo del Flyer / Banner */}
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-zinc-900/75 border border-zinc-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                        <span>Flyer / Banner del Evento (Opcional)</span>
                      </label>
                      <div className="flex items-center gap-1 bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setBannerInputMode("file")}
                          className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            bannerInputMode === "file"
                              ? "bg-purple-600 text-white"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          <Upload className="w-3 h-3" />
                          <span>Subir archivo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBannerInputMode("url")}
                          className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            bannerInputMode === "url"
                              ? "bg-purple-600 text-white"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Pegar enlace</span>
                        </button>
                      </div>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleFlyerFileChange}
                      className="hidden"
                    />

                    {bannerInputMode === "file" ? (
                      bannerUrl ? (
                        <div className="relative rounded-xl overflow-hidden border border-amber-400/40 bg-zinc-950">
                          <img
                            src={bannerUrl}
                            alt="Vista previa del flyer"
                            className="w-full h-36 sm:h-44 object-cover"
                          />
                          <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-white truncate">
                              {bannerFileName || "Flyer cargado"}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="px-2.5 py-1 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-white/20 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Upload className="w-3 h-3 text-amber-400" />
                                <span>Cambiar</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleRemoveFlyer}
                                className="px-2.5 py-1 rounded-lg bg-red-600/90 hover:bg-red-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Quitar</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingBanner}
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-5 px-4 rounded-xl border-2 border-dashed border-zinc-700 hover:border-amber-400/70 bg-zinc-950/60 hover:bg-zinc-900/80 transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {uploadingBanner ? (
                            <>
                              <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                              <span className="text-xs font-bold text-amber-300">Optimizando flyer...</span>
                            </>
                          ) : (
                            <>
                              <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                                <Upload className="w-5 h-5" />
                              </div>
                              <span className="text-xs font-black text-white">
                                Toca para subir el flyer desde tu dispositivo
                              </span>
                              <span className="text-[10px] text-zinc-400">
                                JPG, PNG o WebP • Se optimiza automáticamente para el Carrusel
                              </span>
                            </>
                          )}
                        </button>
                      )
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="url"
                          value={bannerUrl.startsWith("data:") ? "" : bannerUrl}
                          onChange={(e) => {
                            setBannerUrl(e.target.value);
                            setBannerFileName("");
                          }}
                          placeholder="https://ejemplo.com/mi-flyer.jpg"
                          className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                        />
                        {bannerUrl && !bannerUrl.startsWith("data:") && (
                          <div className="relative rounded-xl overflow-hidden border border-zinc-800 h-28 bg-zinc-950">
                            <img src={bannerUrl} alt="Vista previa del flyer" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={handleRemoveFlyer}
                              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-red-300 hover:text-white cursor-pointer"
                              aria-label="Quitar flyer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">Descripción breve</label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Line-up, DJs invitados, promociones o detalles del evento..."
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400 resize-none"
                    />
                  </div>

                  {/* Opción de Venta de Entradas QR y Modalidad de Cobro */}
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-zinc-900/90 border border-purple-500/30 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-black text-white flex items-center gap-1.5">
                          <Ticket className="w-4 h-4 text-purple-400" />
                          <span>¿Deseás vender entradas con QR en CYNKO?</span>
                        </span>
                        <p className="text-[10px] text-zinc-400 mt-0.5">
                          El Super Administrador habilitará y confirmará esta opción al aprobar tu publicación.
                        </p>
                      </div>
                      <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setEnableQrTickets(false)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                            !enableQrTickets
                              ? "bg-zinc-700 text-white"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          Sin entradas
                        </button>
                        <button
                          type="button"
                          onClick={() => setEnableQrTickets(true)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                            enableQrTickets
                              ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          Sí, con QR
                        </button>
                      </div>
                    </div>

                    {enableQrTickets && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-800">
                        <div>
                          <label className="block text-[10px] font-bold text-purple-300 uppercase mb-1">
                            Precio de la entrada (Gs.)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={5000}
                            value={ticketUnitPrice}
                            onChange={(e) => {
                              setTicketUnitPrice(e.target.value);
                              const num = Number(e.target.value);
                              if (num > 0) {
                                setTicketPriceLabel(`Gs. ${num.toLocaleString("es-PY")}`);
                              }
                            }}
                            placeholder="Ej: 50000"
                            className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-purple-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-purple-300 uppercase mb-1">
                            Modalidad de cobro preferida
                          </label>
                          <select
                            value={ticketBillingMode}
                            onChange={(e) =>
                              setTicketBillingMode(
                                e.target.value as "FIXED" | "PER_TICKET_GS" | "PER_TICKET_PERCENT"
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-white focus:outline-none focus:border-purple-400 cursor-pointer"
                          >
                            <option value="FIXED">💵 Cobro Fijo único</option>
                            <option value="PER_TICKET_GS">🎟️ Por entrada QR generada (Gs.)</option>
                            <option value="PER_TICKET_PERCENT">📊 Por entrada QR generada (%)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Datos de Contacto y Pago */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-zinc-800">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1">Organizador / Productora *</label>
                  <input
                    type="text"
                    required
                    value={organizerName}
                    onChange={(e) => setOrganizerName(e.target.value)}
                    placeholder="Tu nombre o productora"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1">WhatsApp de contacto *</label>
                  <input
                    type="tel"
                    required
                    value={organizerPhone}
                    onChange={(e) => setOrganizerPhone(e.target.value)}
                    placeholder="+595 981 000 000"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1">Correo (Opcional)</label>
                  <input
                    type="email"
                    value={organizerEmail}
                    onChange={(e) => setOrganizerEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Caja de Pago */}
              <div className="p-3.5 rounded-2xl bg-zinc-900/90 border border-amber-500/30 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-amber-300 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4" />
                    <span>Pago de Publicación ({selectedPlan.priceLabel})</span>
                  </span>
                  <div className="flex gap-1">
                    {(["TRANSFER", "QR_PAGOS", "PIX"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMethod(m)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                          paymentMethod === m
                            ? "bg-purple-600 text-white border-purple-400"
                            : "bg-zinc-950 text-zinc-400 border-zinc-800"
                        }`}
                      >
                        {m === "TRANSFER" ? "Transferencia" : m === "QR_PAGOS" ? "QR SIPAP" : "PIX"}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Realiza el pago a <strong className="text-white font-mono">pagos@cynko.app</strong> (Alias SIPAP / PIX) por{" "}
                  <strong className="text-amber-300">{selectedPlan.priceLabel}</strong> e ingresa el número de comprobante abajo para activar tu evento en el Carrusel.
                </p>
                <input
                  type="text"
                  required
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="N° de comprobante / referencia de transferencia *"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{submitting ? "Enviando..." : `Solicitar Publicación (${selectedPlan.priceLabel})`}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
