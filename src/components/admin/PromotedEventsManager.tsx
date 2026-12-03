"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Megaphone,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Search,
  RefreshCw,
  Ticket,
  Phone,
  MapPin,
  Calendar,
  ExternalLink,
  Save,
  QrCode,
  DollarSign,
  Percent,
  Sparkles,
  AlertTriangle,
} from "lucide-react";

export interface PromotedSubmission {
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
  amountCents: number;
  currency: string;
  paymentMethod: string;
  paymentReference: string | null;
  paymentStatus: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | string;
  featuredUntil: string | null;
  enableQrTickets: boolean;
  ticketBillingMode: "FIXED" | "PER_TICKET_GS" | "PER_TICKET_PERCENT" | string;
  ticketFeeAmount: number;
  ticketUnitPrice: number;
  ticketsGeneratedCount: number;
  claimedByClientId?: string | null;
  editCount?: number;
  maxEdits?: number;
  createdAt: string;
}

interface PromotedStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  withQrTickets: number;
  totalTicketsGenerated: number;
}

interface PromotedEventsManagerProps {
  onPendingCountChange?: (count: number) => void;
}

const PLAN_LABELS: Record<string, { label: string; defaultDays: number }> = {
  STANDARD: { label: "Cartelera Estándar (7d)", defaultDays: 7 },
  CAROUSEL_7D: { label: "Carrusel Portada VIP (7d)", defaultDays: 7 },
  FULL_PROMO_15D: { label: "Full Promo Festival (15d)", defaultDays: 15 },
};

export function PromotedEventsManager({ onPendingCountChange }: PromotedEventsManagerProps) {
  const [submissions, setSubmissions] = useState<PromotedSubmission[]>([]);
  const [stats, setStats] = useState<PromotedStats>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    withQrTickets: 0,
    totalTicketsGenerated: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Estado local editable por tarjeta (habilitar/deshabilitar QR, modalidad de cobro, tarifa y precio)
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        enableQrTickets: boolean;
        ticketBillingMode: "FIXED" | "PER_TICKET_GS" | "PER_TICKET_PERCENT";
        ticketFeeAmount: number;
        ticketUnitPrice: number;
        featuredDays: number;
      }
    >
  >({});

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/admin/promoted-events?status=${encodeURIComponent(statusFilter)}&search=${encodeURIComponent(search)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.success) {
        const list: PromotedSubmission[] = data.submissions || [];
        setSubmissions(list);
        if (data.stats) {
          setStats(data.stats);
          onPendingCountChange?.(data.stats.pending || 0);
        }
        setDrafts((prev) => {
          const next = { ...prev };
          for (const s of list) {
            if (!next[s.id]) {
              next[s.id] = {
                enableQrTickets: Boolean(s.enableQrTickets),
                ticketBillingMode:
                  s.ticketBillingMode === "PER_TICKET_GS" || s.ticketBillingMode === "PER_TICKET_PERCENT"
                    ? s.ticketBillingMode
                    : "FIXED",
                ticketFeeAmount: s.ticketFeeAmount || s.amountCents || 0,
                ticketUnitPrice: s.ticketUnitPrice || 0,
                featuredDays: PLAN_LABELS[s.planCode]?.defaultDays || 7,
              };
            }
          }
          return next;
        });
      }
    } catch {
      setFeedback({ type: "error", text: "Error cargando solicitudes de carrusel" });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, onPendingCountChange]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const updateDraft = (
    id: string,
    patch: Partial<{
      enableQrTickets: boolean;
      ticketBillingMode: "FIXED" | "PER_TICKET_GS" | "PER_TICKET_PERCENT";
      ticketFeeAmount: number;
      ticketUnitPrice: number;
      featuredDays: number;
    }>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {
          enableQrTickets: false,
          ticketBillingMode: "FIXED",
          ticketFeeAmount: 0,
          ticketUnitPrice: 0,
          featuredDays: 7,
        }),
        ...patch,
      },
    }));
  };

  const handlePatch = async (
    s: PromotedSubmission,
    overrideStatus?: "PENDING" | "APPROVED" | "REJECTED"
  ) => {
    const draft = drafts[s.id];
    setBusyId(s.id);
    setFeedback(null);
    try {
      const payload: any = {
        enableQrTickets: draft ? draft.enableQrTickets : s.enableQrTickets,
        ticketBillingMode: draft ? draft.ticketBillingMode : s.ticketBillingMode,
        ticketFeeAmount: draft ? Number(draft.ticketFeeAmount) || 0 : s.ticketFeeAmount,
        ticketUnitPrice: draft ? Number(draft.ticketUnitPrice) || 0 : s.ticketUnitPrice,
        featuredDays: draft ? Number(draft.featuredDays) || 7 : 7,
      };
      if (overrideStatus) {
        payload.status = overrideStatus;
      }

      const res = await fetch(`/api/v1/admin/promoted-events/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "No se pudo actualizar la publicación" });
        return;
      }

      const statusLabel =
        overrideStatus === "APPROVED"
          ? `✅ "${s.eventName}" APROBADO y lanzado al Carrusel Principal`
          : overrideStatus === "REJECTED"
          ? `❌ "${s.eventName}" marcado como rechazado`
          : `💾 Configuración guardada para "${s.eventName}"`;
      setFeedback({ type: "success", text: statusLabel });
      await fetchSubmissions();
    } catch {
      setFeedback({ type: "error", text: "Error de conexión con el servidor" });
    } finally {
      setBusyId(null);
    }
  };

  const handleGrantExtraEdit = async (s: PromotedSubmission) => {
    setBusyId(s.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/promoted-events/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grantExtraEdit: true }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({
          type: "success",
          text: `🔓 Se habilitó +1 edición adicional para "${s.eventName}".`,
        });
        await fetchSubmissions();
      } else {
        setFeedback({ type: "error", text: data.error || "No se pudo habilitar edición adicional" });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de conexión" });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (s: PromotedSubmission) => {
    if (!window.confirm(`¿Eliminar permanentemente la solicitud "${s.eventName}"?`)) return;
    setBusyId(s.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/promoted-events/${s.id}`, { method: "DELETE" });
      if (res.ok) {
        setFeedback({ type: "success", text: `🗑️ Solicitud "${s.eventName}" eliminada.` });
        await fetchSubmissions();
      } else {
        setFeedback({ type: "error", text: "No se pudo eliminar la solicitud" });
      }
    } catch {
      setFeedback({ type: "error", text: "Error de conexión" });
    } finally {
      setBusyId(null);
    }
  };

  const calcSettlementGs = (
    count: number,
    mode: string,
    fee: number,
    unitPrice: number
  ): number => {
    if (mode === "FIXED") return fee;
    if (mode === "PER_TICKET_GS") return count * fee;
    if (mode === "PER_TICKET_PERCENT") return Math.round(count * unitPrice * (fee / 100));
    return 0;
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedback.type === "success"
              ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
              : "bg-rose-950/50 border-rose-500/40 text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Cerrar
          </button>
        </div>
      )}

      {/* Métricas de Publicaciones */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800">
          <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold">Total Solicitudes</span>
          <div className="text-2xl font-black text-white mt-0.5">{stats.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900/60 border border-amber-500/30">
          <span className="text-[10px] font-mono uppercase text-amber-400 font-bold">Pendientes Visto Bueno</span>
          <div className="text-2xl font-black text-amber-300 mt-0.5">{stats.pending}</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900/60 border border-emerald-500/30">
          <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Activos en Carrusel</span>
          <div className="text-2xl font-black text-emerald-300 mt-0.5">{stats.approved}</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900/60 border border-purple-500/30">
          <span className="text-[10px] font-mono uppercase text-purple-400 font-bold">Con Venta QR</span>
          <div className="text-2xl font-black text-purple-300 mt-0.5">{stats.withQrTickets}</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900/60 border border-cyan-500/30">
          <span className="text-[10px] font-mono uppercase text-cyan-400 font-bold">Entradas QR Emitidas</span>
          <div className="text-2xl font-black text-cyan-300 mt-0.5">{stats.totalTicketsGenerated}</div>
        </div>
      </div>

      {/* Filtros y Buscador */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-zinc-900/40 p-3.5 rounded-2xl border border-zinc-800">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-zinc-500" />
          <input
            type="text"
            placeholder="Buscar evento, código (Z900J0TG), organizador..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchSubmissions()}
            className="w-full pl-10 pr-4 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
          {[
            { id: "ALL", label: `Todas (${stats.total})` },
            { id: "PENDING", label: `Pendientes (${stats.pending})` },
            { id: "APPROVED", label: `Aprobadas (${stats.approved})` },
            { id: "REJECTED", label: `Rechazadas (${stats.rejected})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                statusFilter === tab.id
                  ? "bg-amber-500 text-zinc-950 shadow"
                  : "bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fetchSubmissions}
            className="p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
            title="Actualizar lista"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Listado de Solicitudes */}
      {loading && submissions.length === 0 ? (
        <div className="p-12 text-center text-zinc-400 text-sm">Cargando solicitudes del carrusel...</div>
      ) : submissions.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800 text-zinc-400 space-y-2">
          <Megaphone className="w-8 h-8 mx-auto text-zinc-600" />
          <p className="text-sm font-bold text-zinc-300">No hay solicitudes en esta categoría</p>
          <p className="text-xs text-zinc-500">
            Cuando un organizador envíe un evento desde &quot;Lanza tu Evento en el Carrusel&quot;, aparecerá aquí para tu visto bueno.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((s) => {
            const trackingCode = s.id.slice(-8).toUpperCase();
            const draft = drafts[s.id] || {
              enableQrTickets: s.enableQrTickets,
              ticketBillingMode: (s.ticketBillingMode as any) || "FIXED",
              ticketFeeAmount: s.ticketFeeAmount || s.amountCents || 0,
              ticketUnitPrice: s.ticketUnitPrice || 0,
              featuredDays: PLAN_LABELS[s.planCode]?.defaultDays || 7,
            };
            const isBusy = busyId === s.id;
            const settlementGs = calcSettlementGs(
              s.ticketsGeneratedCount || 0,
              draft.ticketBillingMode,
              Number(draft.ticketFeeAmount) || 0,
              Number(draft.ticketUnitPrice) || 0
            );
            const cleanPhone = (s.organizerPhone || "").replace(/[^0-9]/g, "");

            return (
              <div
                key={s.id}
                className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-all ${
                  s.status === "PENDING"
                    ? "bg-amber-950/15 border-amber-500/40"
                    : s.status === "APPROVED"
                    ? "bg-emerald-950/10 border-emerald-500/35"
                    : "bg-zinc-900/50 border-zinc-800 opacity-75"
                }`}
              >
                {/* Fila superior: Flyer + Info del Evento + Estado */}
                <div className="flex flex-col md:flex-row gap-4">
                  {/* Flyer preview */}
                  <div className="w-full md:w-44 h-36 rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 shrink-0 relative">
                    {s.bannerUrl ? (
                      <img src={s.bannerUrl} alt={s.eventName} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-xs gap-1">
                        <Megaphone className="w-6 h-6" />
                        <span>Sin Flyer</span>
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-amber-300 font-mono text-[10px] font-black border border-amber-400/40">
                      #{trackingCode}
                    </span>
                  </div>

                  {/* Detalles principales */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-black text-white">{s.eventName}</h3>
                        <span className="px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-700/60 text-[10px] font-bold">
                          {s.eventType}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            s.status === "APPROVED"
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                              : s.status === "REJECTED"
                              ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                              : "bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse"
                          }`}
                        >
                          {s.status === "APPROVED"
                            ? "Activo en Carrusel"
                            : s.status === "REJECTED"
                            ? "Rechazado"
                            : "Pendiente Visto Bueno"}
                        </span>
                      </div>

                      <div className="text-xs font-mono text-zinc-400">
                        {PLAN_LABELS[s.planCode]?.label || s.planCode} ·{" "}
                        <strong className="text-amber-300">
                          Gs. {(s.amountCents || 0).toLocaleString("es-PY")}
                        </strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-zinc-300">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          {new Date(s.eventDate).toLocaleDateString("es-PY", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">
                          {s.locationName}
                          {s.city ? `, ${s.city}` : ""}
                        </span>
                        {s.mapUrl && (
                          <a
                            href={s.mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] font-bold text-cyan-300 hover:text-cyan-200 underline shrink-0"
                          >
                            📍 GPS
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">
                          {s.organizerName} ·{" "}
                          {cleanPhone ? (
                            <a
                              href={`https://wa.me/${cleanPhone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-300 underline hover:text-emerald-200"
                            >
                              {s.organizerPhone}
                            </a>
                          ) : (
                            s.organizerPhone
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 bg-zinc-950/70 px-3 py-2 rounded-xl border border-zinc-800/80">
                      <span>
                        Pago: <strong className="text-white">{s.paymentMethod}</strong>
                      </span>
                      <span>
                        Ref / Comprobante:{" "}
                        <strong className="text-amber-300 font-mono">{s.paymentReference || "—"}</strong>
                      </span>
                      {s.featuredUntil && s.status === "APPROVED" && (
                        <span>
                          Vigente hasta:{" "}
                          <strong className="text-emerald-300">
                            {new Date(s.featuredUntil).toLocaleDateString("es-PY")}
                          </strong>
                        </span>
                      )}
                      <span>
                        Ediciones organizador:{" "}
                        <strong
                          className={
                            (s.editCount ?? 0) >= (s.maxEdits ?? 1)
                              ? "text-rose-300"
                              : "text-emerald-300"
                          }
                        >
                          {s.editCount ?? 0}/{s.maxEdits ?? 1}
                        </strong>
                        {s.claimedByClientId ? " · Vinculado" : " · Sin reclamar"}
                      </span>
                      {(s.editCount ?? 0) >= (s.maxEdits ?? 1) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleGrantExtraEdit(s)}
                          className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold cursor-pointer disabled:opacity-50"
                        >
                          🔓 Dar +1 edición
                        </button>
                      )}
                      {s.status === "APPROVED" && draft.enableQrTickets && (
                        <a
                          href={`/eventos/PROMO-${s.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-bold underline"
                        >
                          <span>Ver Taquilla QR</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {(() => {
                      if (!s.ticketTiersJson) return null;
                      try {
                        const tiers = JSON.parse(s.ticketTiersJson);
                        if (!Array.isArray(tiers) || tiers.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {tiers.map((t: any, idx: number) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-lg bg-purple-950/50 border border-purple-500/30 text-[10px] font-bold text-purple-200"
                              >
                                🎟️ {t.name}:{" "}
                                {Number(t.priceGs) > 0
                                  ? `Gs. ${Number(t.priceGs).toLocaleString("es-PY")}`
                                  : "Gratis"}
                                {t.quantity ? ` (${t.quantity}u)` : ""}
                              </span>
                            ))}
                          </div>
                        );
                      } catch {
                        return null;
                      }
                    })()}
                  </div>
                </div>

                {/* Panel Configurable por el Super Admin: Habilitar/Deshabilitar Venta QR + Modalidad de Cobro */}
                <div className="p-3.5 sm:p-4 rounded-xl bg-zinc-950/90 border border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-purple-400" />
                      <span className="text-xs font-black text-white uppercase tracking-wide">
                        Configuración de Entradas QR &amp; Cobro
                      </span>
                    </div>

                    {/* Switch Habilitar / Deshabilitar Venta de Entradas QR */}
                    <div className="flex items-center gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                      <button
                        type="button"
                        onClick={() => updateDraft(s.id, { enableQrTickets: false })}
                        className={`px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                          !draft.enableQrTickets
                            ? "bg-zinc-700 text-white shadow"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        📢 Sin Venta de Entradas
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDraft(s.id, { enableQrTickets: true })}
                        className={`px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all flex items-center gap-1 ${
                          draft.enableQrTickets
                            ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        <Ticket className="w-3 h-3" />
                        <span>Con Venta QR Habilitada</span>
                      </button>
                    </div>
                  </div>

                  {draft.enableQrTickets && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-zinc-800/80">
                      {/* Modalidad de cobro */}
                      <div>
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                          Modalidad de Cobro CYNKO
                        </label>
                        <select
                          value={draft.ticketBillingMode}
                          onChange={(e) => {
                            const mode = e.target.value as "FIXED" | "PER_TICKET_GS" | "PER_TICKET_PERCENT";
                            updateDraft(s.id, {
                              ticketBillingMode: mode,
                              ticketFeeAmount:
                                mode === "PER_TICKET_GS"
                                  ? 3000
                                  : mode === "PER_TICKET_PERCENT"
                                  ? 8
                                  : s.amountCents || 350000,
                            });
                          }}
                          className="w-full px-2.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold text-white focus:outline-none focus:border-purple-400 cursor-pointer"
                        >
                          <option value="FIXED">💵 Cobro Fijo (Monto Único)</option>
                          <option value="PER_TICKET_GS">🎟️ Por Entrada QR (Gs. c/u)</option>
                          <option value="PER_TICKET_PERCENT">📊 Por Entrada QR (% c/u)</option>
                        </select>
                      </div>

                      {/* Tarifa / Monto */}
                      <div>
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                          {draft.ticketBillingMode === "FIXED"
                            ? "Monto Fijo Acordado (Gs.)"
                            : draft.ticketBillingMode === "PER_TICKET_GS"
                            ? "Comisión por QR (Gs.)"
                            : "Comisión por QR (%)"}
                        </label>
                        <div className="relative">
                          {draft.ticketBillingMode === "PER_TICKET_PERCENT" ? (
                            <Percent className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-2.5" />
                          ) : (
                            <DollarSign className="w-3.5 h-3.5 text-emerald-400 absolute left-2.5 top-2.5" />
                          )}
                          <input
                            type="number"
                            min={0}
                            value={draft.ticketFeeAmount}
                            onChange={(e) =>
                              updateDraft(s.id, { ticketFeeAmount: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-full pl-8 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono font-bold text-white focus:outline-none focus:border-purple-400"
                          />
                        </div>
                      </div>

                      {/* Precio al público */}
                      <div>
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                          Precio Entrada al Público (Gs.)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={draft.ticketUnitPrice}
                          onChange={(e) =>
                            updateDraft(s.id, { ticketUnitPrice: Math.max(0, Number(e.target.value) || 0) })
                          }
                          placeholder="Ej: 50000"
                          className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono font-bold text-white focus:outline-none focus:border-purple-400"
                        />
                      </div>

                      {/* Resumen en vivo de entradas generadas y liquidación */}
                      <div className="p-2.5 rounded-xl bg-purple-950/30 border border-purple-500/30 flex flex-col justify-center">
                        <span className="text-[10px] font-bold text-purple-300 uppercase">
                          Entradas QR Generadas: <strong className="text-white">{s.ticketsGeneratedCount || 0}</strong>
                        </span>
                        <span className="text-xs font-black text-emerald-300 font-mono mt-0.5">
                          Liquidación: Gs. {settlementGs.toLocaleString("es-PY")}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Botones de Acción del Super Admin */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>Días en Carrusel:</span>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={draft.featuredDays}
                      onChange={(e) =>
                        updateDraft(s.id, { featuredDays: Math.max(1, Number(e.target.value) || 7) })
                      }
                      className="w-16 px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-mono text-xs text-center"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handlePatch(s)}
                      className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Guardar Config</span>
                    </button>

                    {s.status !== "APPROVED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePatch(s, "APPROVED")}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/40 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>✅ Aprobar y Lanzar al Carrusel</span>
                      </button>
                    )}

                    {s.status !== "REJECTED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePatch(s, "REJECTED")}
                        className="px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{s.status === "APPROVED" ? "Pausar / Quitar" : "Rechazar"}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(s)}
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-rose-950/60 border border-zinc-800 hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 cursor-pointer disabled:opacity-50"
                      title="Eliminar solicitud"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
