"use client";

import React, { useState, useRef } from "react";
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Upload,
  Trash2,
  Lock,
  Save,
  Calendar,
  MapPin,
  Navigation,
  Plus,
  Ticket,
} from "lucide-react";

export interface MyPromotedSubmission {
  id: string;
  organizerName: string;
  organizerPhone: string;
  organizerEmail: string | null;
  eventName: string;
  eventType: string;
  eventDate: string;
  locationName: string;
  city: string | null;
  mapUrl?: string | null;
  description: string | null;
  bannerUrl: string | null;
  ticketPriceLabel: string | null;
  ticketTiersJson?: string | null;
  planCode: string;
  status: string;
  enableQrTickets: boolean;
  editCount: number;
  maxEdits: number;
  createdAt: string;
}

interface EditPromotedEventModalProps {
  submission: MyPromotedSubmission | null;
  onClose: () => void;
  onSaved: (updated: MyPromotedSubmission) => void;
}

function toLocalDateTimeInput(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${day}T${hh}:${mm}`;
  } catch {
    return "";
  }
}

export function EditPromotedEventModal({
  submission,
  onClose,
  onSaved,
}: EditPromotedEventModalProps) {
  const [eventName, setEventName] = useState(submission?.eventName || "");
  const [eventType, setEventType] = useState(submission?.eventType || "FIESTA");
  const [eventDate, setEventDate] = useState(submission ? toLocalDateTimeInput(submission.eventDate) : "");
  const [locationName, setLocationName] = useState(submission?.locationName || "");
  const [city, setCity] = useState(submission?.city || "");
  const [mapUrl, setMapUrl] = useState(submission?.mapUrl || "");
  const [locatingGps, setLocatingGps] = useState(false);
  const [description, setDescription] = useState(submission?.description || "");
  const [ticketPriceLabel, setTicketPriceLabel] = useState(submission?.ticketPriceLabel || "");
  const [ticketTiers, setTicketTiers] = useState<
    Array<{ name: string; priceGs: string; quantity: string }>
  >(() => {
    if (submission?.ticketTiersJson) {
      try {
        const arr = JSON.parse(submission.ticketTiersJson);
        if (Array.isArray(arr) && arr.length > 0) {
          return arr.map((t: any) => ({
            name: String(t.name || ""),
            priceGs: t.priceGs !== undefined ? String(t.priceGs) : "",
            quantity: t.quantity !== undefined ? String(t.quantity) : "",
          }));
        }
      } catch {}
    }
    return [{ name: "General", priceGs: "", quantity: "" }];
  });
  const [bannerUrl, setBannerUrl] = useState(submission?.bannerUrl || "");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [confirmFinal, setConfirmFinal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!submission) return null;

  const remainingEdits = Math.max(0, (submission.maxEdits ?? 1) - (submission.editCount ?? 0));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Selecciona una imagen JPG, PNG o WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("La imagen no puede superar los 10 MB.");
      return;
    }
    setUploadingBanner(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Imagen no compatible."));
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
            if (!ctx) return reject(new Error("No se pudo optimizar la imagen."));
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          };
          img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
      });
      setBannerUrl(dataUrl);
    } catch (err: any) {
      setError(err?.message || "Error subiendo flyer.");
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remainingEdits <= 0) return;
    if (!confirmFinal) {
      setConfirmFinal(true);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const parsedTiers = ticketTiers
        .map((t) => ({
          name: t.name.trim(),
          priceGs: Number(String(t.priceGs).replace(/[^0-9]/g, "")) || 0,
          quantity: Number(String(t.quantity).replace(/[^0-9]/g, "")) || undefined,
        }))
        .filter((t) => t.name.length > 0 && (t.priceGs > 0 || t.name.toLowerCase().includes("libre") || t.name.toLowerCase().includes("gratis")));

      const res = await fetch("/api/v1/client/promote-event/my", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: submission.id,
          eventName,
          eventType,
          eventDate,
          locationName,
          city,
          mapUrl,
          description,
          bannerUrl,
          ticketPriceLabel,
          ticketTiers: parsedTiers.length > 0 ? parsedTiers : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "No se pudo guardar la edición.");
        setConfirmFinal(false);
        return;
      }
      onSaved(json.submission);
      onClose();
    } catch {
      setError("Error de conexión con el servidor.");
      setConfirmFinal(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-3xl bg-zinc-950 border border-amber-400/40 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-fuchsia-500 to-purple-600" />

        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-white">
              Editar Publicación · #{submission.id.slice(-8).toUpperCase()}
            </h3>
            <p className="text-[11px] text-amber-300 font-bold">
              Ediciones restantes: {remainingEdits} de {submission.maxEdits ?? 1}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="p-3 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-[11px] text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Edición única:</strong> Podés corregir los datos de tu evento solo{" "}
              <strong>{remainingEdits} vez</strong>. Al guardar, el formulario quedará bloqueado.
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-zinc-300 mb-1">Nombre del Evento *</label>
              <input
                type="text"
                required
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-300 mb-1">Categoría</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="FIESTA">Fiesta / Discoteca</option>
                <option value="CONCIERTO">Concierto / Show</option>
                <option value="FESTIVAL">Festival</option>
                <option value="KARAOKE">Karaoke / Concurso</option>
                <option value="FERIA">Feria / Gastronomía</option>
                <option value="OTRO">Otro Evento</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-300 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-amber-400" />
                <span>Fecha y Hora *</span>
              </label>
              <input
                type="datetime-local"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-300 mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-rose-400" />
                <span>Lugar / Sede *</span>
              </label>
              <input
                type="text"
                required
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-300 mb-1">Ciudad</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-bold text-zinc-300 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-cyan-400" />
                  <span>Ubicación GPS / Google Maps (Opcional)</span>
                </label>
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={() => {
                    if (typeof navigator === "undefined" || !navigator.geolocation) {
                      setError("Tu navegador no soporta GPS.");
                      return;
                    }
                    setLocatingGps(true);
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setMapUrl(
                          `https://www.google.com/maps?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`
                        );
                        setLocatingGps(false);
                      },
                      () => {
                        setError("No se pudo obtener tu GPS.");
                        setLocatingGps(false);
                      },
                      { enableHighAccuracy: true, timeout: 10000 }
                    );
                  }}
                  className="px-2 py-0.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 text-[10px] font-black cursor-pointer disabled:opacity-50"
                >
                  {locatingGps ? "Obteniendo..." : "📍 Usar mi GPS"}
                </button>
              </div>
              <input
                type="text"
                value={mapUrl}
                onChange={(e) => setMapUrl(e.target.value)}
                placeholder="Enlace de Google Maps o coordenadas GPS"
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="sm:col-span-2 p-3 rounded-2xl bg-zinc-900/75 border border-zinc-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-zinc-300 flex items-center gap-1">
                  <Ticket className="w-3.5 h-3.5 text-amber-400" />
                  <span>Precios de Entradas / Sectores</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setTicketTiers((prev) => [...prev, { name: "", priceGs: "", quantity: "" }])
                  }
                  className="px-2 py-0.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Agregar opción</span>
                </button>
              </div>
              <div className="space-y-1.5">
                {ticketTiers.map((tier, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={tier.name}
                      onChange={(e) =>
                        setTicketTiers((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                      placeholder="General, VIP..."
                      className="col-span-5 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400"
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
                      className="col-span-4 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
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
                      className="col-span-2 px-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setTicketTiers((prev) =>
                          prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ name: "", priceGs: "", quantity: "" }]
                        )
                      }
                      className="col-span-1 p-1.5 rounded-lg bg-zinc-950 hover:bg-rose-950/60 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-zinc-300 mb-1">Flyer del Evento</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              {bannerUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-zinc-800 h-32 bg-zinc-900">
                  <img src={bannerUrl} alt={eventName} className="w-full h-full object-cover" />
                  <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-white/20 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-amber-400" />
                      <span>Cambiar Flyer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBannerUrl("")}
                      className="p-1.5 rounded-lg bg-rose-600/90 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingBanner}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-4 rounded-xl border border-dashed border-zinc-700 hover:border-amber-400 text-xs text-zinc-300 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {uploadingBanner ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  ) : (
                    <Upload className="w-4 h-4 text-amber-400" />
                  )}
                  <span>{uploadingBanner ? "Optimizando..." : "Subir nuevo flyer"}</span>
                </button>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-zinc-300 mb-1">Descripción</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>
          </div>

          {confirmFinal ? (
            <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/40 space-y-2.5">
              <p className="text-xs font-bold text-rose-200 flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-400 shrink-0" />
                <span>¿Confirmás guardar estos cambios? Usarás tu única edición disponible.</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmFinal(false)}
                  className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
                >
                  Revisar de nuevo
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{saving ? "Guardando..." : "Sí, Guardar Definitivo"}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="submit"
              disabled={saving || remainingEdits <= 0}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>Guardar Cambios (Edición Única)</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
