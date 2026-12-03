"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import QRCode from "qrcode";
import {
  X,
  BarChart3,
  Banknote,
  CreditCard,
  ScanLine,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  QrCode,
  Download,
  Share2,
  Search,
  Building2,
  Zap,
  Camera,
  CameraOff,
  Loader2,
  Upload,
  Check,
  Ticket,
  Users,
} from "lucide-react";

interface PromotedEventFinancePanelProps {
  submissionId: string;
  eventName: string;
  onClose: () => void;
}

interface TicketRow {
  id: string;
  qrCode: string;
  buyerName: string;
  buyerPhone: string | null;
  buyerDocument: string | null;
  tierName: string;
  unitPriceGs: number;
  quantity: number;
  totalGs: number;
  paymentMethod: "TRANSFER" | "QR" | "PIX" | "CASH" | string;
  paymentStatus: "PENDING_PAYMENT" | "PAID" | "CANCELLED" | string;
  source: string;
  paymentReference: string | null;
  checkedInAt: string | null;
  createdAt: string;
}

interface PanelPayload {
  event: {
    id: string;
    trackingCode: string;
    publicCode: string;
    eventName: string;
    eventType: string;
    eventDate: string;
    locationName: string;
    city: string | null;
    status: string;
    enableQrTickets: boolean;
    ticketBillingMode: string;
    ticketFeeAmount: number;
    ticketTiers: Array<{
      name: string;
      priceGs: number;
      quantity?: number;
      description?: string;
    }>;
  };
  payoutSettings: {
    bankName?: string;
    bankAccount?: string;
    bankHolder?: string;
    bankDocument?: string;
    bankAlias?: string;
    qrImageUrl?: string;
    qrAlias?: string;
    pixKey?: string;
    pixHolder?: string;
    allowCashManual?: boolean;
    paymentNotes?: string;
  };
  finance: {
    totalConfirmedGs: number;
    totalPendingGs: number;
    platformFeeGs: number;
    netOrganizerGs: number;
    totalTicketsPaid: number;
    totalTicketsPending: number;
    checkedInTickets: number;
    byMethod: Record<string, { count: number; totalGs: number }>;
    tierStats: Array<{
      name: string;
      priceGs: number;
      capacity: number | null;
      sold: number;
      remaining: number | null;
      revenueGs: number;
    }>;
  };
  tickets: TicketRow[];
}

export function PromotedEventFinancePanel({
  submissionId,
  eventName,
  onClose,
}: PromotedEventFinancePanelProps) {
  const [activeTab, setActiveTab] = useState<"finance" | "cash" | "payout" | "scanner">("finance");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PanelPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filtros tabla ventas
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PAID" | "PENDING_PAYMENT" | "CANCELLED">("ALL");
  const [actionTicketId, setActionTicketId] = useState<string | null>(null);

  // Modal ver QR de una entrada
  const [qrModalTicket, setQrModalTicket] = useState<TicketRow | null>(null);
  const [qrModalDataUrl, setQrModalDataUrl] = useState<string | null>(null);

  // Form Emitir en Efectivo (Manual)
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerDocument, setBuyerDocument] = useState("");
  const [selectedTierName, setSelectedTierName] = useState("");
  const [unitPriceGs, setUnitPriceGs] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [manualMethod, setManualMethod] = useState<"CASH" | "TRANSFER" | "QR" | "PIX">("CASH");
  const [manualRef, setManualRef] = useState("");
  const [issuingTicket, setIssuingTicket] = useState(false);

  // Form Datos de Cobro
  const [payoutForm, setPayoutForm] = useState({
    bankName: "",
    bankAccount: "",
    bankHolder: "",
    bankDocument: "",
    bankAlias: "",
    qrImageUrl: "",
    qrAlias: "",
    pixKey: "",
    pixHolder: "",
    allowCashManual: true,
    paymentNotes: "",
  });
  const [savingPayout, setSavingPayout] = useState(false);

  // Escáner QR de Puerta
  const [cameraActive, setCameraActive] = useState(false);
  const [manualScanCode, setManualScanCode] = useState("");
  const [scanningBusy, setScanningBusy] = useState(false);
  const [scanOutcome, setScanOutcome] = useState<{
    kind: "VALID" | "ALREADY_USED" | "ERROR";
    title: string;
    detail: string;
    ticket?: TicketRow;
  } | null>(null);
  const scannerRef = useRef<any>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const formatGs = (v: number) => `Gs. ${(v || 0).toLocaleString("es-PY")}`;

  const loadPanel = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/v1/client/promote-event/${submissionId}/panel`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo cargar el panel del evento.");
      }
      setData(json.data);
      setPayoutForm({
        bankName: json.data.payoutSettings?.bankName || "",
        bankAccount: json.data.payoutSettings?.bankAccount || "",
        bankHolder: json.data.payoutSettings?.bankHolder || "",
        bankDocument: json.data.payoutSettings?.bankDocument || "",
        bankAlias: json.data.payoutSettings?.bankAlias || "",
        qrImageUrl: json.data.payoutSettings?.qrImageUrl || "",
        qrAlias: json.data.payoutSettings?.qrAlias || "",
        pixKey: json.data.payoutSettings?.pixKey || "",
        pixHolder: json.data.payoutSettings?.pixHolder || "",
        allowCashManual: json.data.payoutSettings?.allowCashManual !== false,
        paymentNotes: json.data.payoutSettings?.paymentNotes || "",
      });

      const firstTier = json.data.event?.ticketTiers?.[0];
      if (firstTier && !selectedTierName) {
        setSelectedTierName(firstTier.name);
        setUnitPriceGs(firstTier.priceGs || 0);
      }
    } catch (err: any) {
      setError(err?.message || "Error de conexión.");
    } finally {
      setLoading(false);
    }
  }, [submissionId, selectedTierName]);

  useEffect(() => {
    loadPanel();
  }, [loadPanel]);

  const openQrPreview = async (ticket: TicketRow) => {
    setQrModalTicket(ticket);
    try {
      const url = await QRCode.toDataURL(ticket.qrCode, {
        width: 320,
        margin: 2,
        color: { dark: "#09090b", light: "#ffffff" },
      });
      setQrModalDataUrl(url);
    } catch {
      setQrModalDataUrl(null);
    }
  };

  const handleTicketAction = async (ticketId: string, action: "APPROVE" | "CANCEL" | "CHECKIN") => {
    setActionTicketId(ticketId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/client/promote-event/${submissionId}/tickets`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId, action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo actualizar la entrada.");
      }
      setFeedback({ type: "success", text: json.message || "Actualizado." });
      await loadPanel();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Error al procesar." });
    } finally {
      setActionTicketId(null);
    }
  };

  const handleIssueManualTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim()) return;
    setIssuingTicket(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/client/promote-event/${submissionId}/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          buyerDocument: buyerDocument.trim(),
          tierName: selectedTierName || "Entrada General",
          unitPriceGs: Number(unitPriceGs) || 0,
          quantity: Number(quantity) || 1,
          paymentMethod: manualMethod,
          paymentReference: manualRef.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Error generando entrada.");
      }
      setBuyerName("");
      setBuyerPhone("");
      setBuyerDocument("");
      setQuantity(1);
      setManualRef("");
      setFeedback({ type: "success", text: "Entrada QR emitida y sumada a caja." });
      await loadPanel();
      if (json.ticket) {
        await openQrPreview(json.ticket);
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Error emitiendo entrada." });
    } finally {
      setIssuingTicket(false);
    }
  };

  const handleSavePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayout(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/client/promote-event/${submissionId}/panel`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payoutForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo guardar.");
      }
      setFeedback({ type: "success", text: json.message || "Datos de cobro guardados." });
      await loadPanel();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Error guardando datos de cobro." });
    } finally {
      setSavingPayout(false);
    }
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPayoutForm((prev) => ({ ...prev, qrImageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const verifyDoorQrCode = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim().toUpperCase();
      if (!clean || scanningBusy) return;
      const now = Date.now();
      if (lastScannedRef.current.code === clean && now - lastScannedRef.current.at < 2500) {
        return;
      }
      lastScannedRef.current = { code: clean, at: now };

      setScanningBusy(true);
      try {
        const res = await fetch(`/api/v1/client/promote-event/${submissionId}/tickets`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ qrCode: clean, action: "CHECKIN" }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          setScanOutcome({
            kind: "VALID",
            title: "✅ ACCESO PERMITIDO",
            detail: json.message || "Entrada válida registrada.",
            ticket: json.ticket,
          });
          setManualScanCode("");
          await loadPanel();
        } else if (json.scanResult === "ALREADY_USED") {
          setScanOutcome({
            kind: "ALREADY_USED",
            title: "⚠️ YA INGRESÓ ANTERIORMENTE",
            detail: json.error || "Este QR ya fue escaneado.",
            ticket: json.ticket,
          });
        } else {
          setScanOutcome({
            kind: "ERROR",
            title: "❌ ACCESO DENEGADO",
            detail: json.error || "QR inválido o pago pendiente.",
            ticket: json.ticket,
          });
        }
      } catch {
        setScanOutcome({
          kind: "ERROR",
          title: "❌ ERROR DE CONEXIÓN",
          detail: "No se pudo verificar el código QR.",
        });
      } finally {
        setScanningBusy(false);
      }
    },
    [submissionId, scanningBusy, loadPanel]
  );

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {}
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = async () => {
    setScanOutcome(null);
    setCameraActive(true);
    setTimeout(async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        const qr = new Html5Qrcode("organizer-door-qr-reader");
        scannerRef.current = qr;
        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText: string) => {
            verifyDoorQrCode(decodedText);
          },
          () => {}
        );
      } catch {
        setCameraActive(false);
        setScanOutcome({
          kind: "ERROR",
          title: "Cámara no disponible",
          detail: "Permite el acceso a la cámara o ingresa el código QR manualmente abajo.",
        });
      }
    }, 150);
  };

  useEffect(() => {
    if (activeTab !== "scanner") {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab, stopCamera]);

  const filteredTickets = (data?.tickets || []).filter((t) => {
    if (statusFilter !== "ALL" && t.paymentStatus !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.buyerName.toLowerCase().includes(q) ||
      t.qrCode.toLowerCase().includes(q) ||
      t.tierName.toLowerCase().includes(q) ||
      (t.buyerPhone || "").toLowerCase().includes(q)
    );
  });

  const methodLabel = (m: string) =>
    m === "CASH" ? "💵 Efectivo" : m === "QR" ? "📱 QR" : m === "PIX" ? "⚡ PIX" : "🏦 Transf.";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-[#090912] border border-purple-500/35 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-purple-950/60 via-[#0d0d1a] to-amber-950/40 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
              Panel Financiero &amp; Taquilla del Organizador
            </span>
            <h2 className="text-base sm:text-lg font-black text-white truncate">
              {data?.event?.eventName || eventName}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadPanel}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
              title="Actualizar datos"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4 Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-white/10 flex gap-1.5 overflow-x-auto shrink-0 bg-[#0b0b16]">
          {[
            { id: "finance" as const, label: "Finanzas & Ventas", icon: BarChart3 },
            { id: "cash" as const, label: "Emitir Efectivo", icon: Banknote },
            { id: "payout" as const, label: "Datos de Cobro", icon: CreditCard },
            { id: "scanner" as const, label: "Escáner Puerta", icon: ScanLine },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                  active
                    ? "bg-purple-600 text-white shadow-md shadow-purple-600/30"
                    : "bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 border border-white/5"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-4 mt-3 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border ${
              feedback.type === "success"
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
                : "bg-rose-500/15 border-rose-500/40 text-rose-200"
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {loading && !data ? (
            <div className="py-16 text-center text-zinc-400 text-xs flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
              <span>Cargando control financiero y entradas...</span>
            </div>
          ) : error ? (
            <div className="p-6 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-center text-xs text-rose-200">
              {error}
            </div>
          ) : data ? (
            <>
              {/* TAB 1: FINANZAS & VENTAS */}
              {activeTab === "finance" && (
                <div className="space-y-5">
                  {/* KPIs Financieros */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/30">
                      <span className="text-[10px] font-bold uppercase text-emerald-300">Recaudado Confirmado</span>
                      <div className="text-lg sm:text-xl font-black text-white mt-1">
                        {formatGs(data.finance.totalConfirmedGs)}
                      </div>
                      <span className="text-[10px] text-emerald-300/80">
                        {data.finance.totalTicketsPaid} entradas pagadas
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/30">
                      <span className="text-[10px] font-bold uppercase text-amber-300">Pendiente de Aprobar</span>
                      <div className="text-lg sm:text-xl font-black text-white mt-1">
                        {formatGs(data.finance.totalPendingGs)}
                      </div>
                      <span className="text-[10px] text-amber-300/80">
                        {data.finance.totalTicketsPending} entradas por revisar
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-purple-950/30 border border-purple-500/30">
                      <span className="text-[10px] font-bold uppercase text-purple-300">Neto Organizador</span>
                      <div className="text-lg sm:text-xl font-black text-white mt-1">
                        {formatGs(data.finance.netOrganizerGs)}
                      </div>
                      <span className="text-[10px] text-purple-300/80">
                        Tarifa CYNKO: {formatGs(data.finance.platformFeeGs)}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/30">
                      <span className="text-[10px] font-bold uppercase text-cyan-300">Ingresados en Puerta</span>
                      <div className="text-lg sm:text-xl font-black text-white mt-1">
                        {data.finance.checkedInTickets} / {data.finance.totalTicketsPaid}
                      </div>
                      <span className="text-[10px] text-cyan-300/80">Check-in QR validado</span>
                    </div>
                  </div>

                  {/* Desglose por Medio de Pago */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { key: "TRANSFER", label: "Transferencia", icon: "🏦" },
                      { key: "QR", label: "Cobro QR", icon: "📱" },
                      { key: "PIX", label: "PIX", icon: "⚡" },
                      { key: "CASH", label: "Efectivo", icon: "💵" },
                    ].map((m) => {
                      const stat = data.finance.byMethod[m.key] || { count: 0, totalGs: 0 };
                      return (
                        <div
                          key={m.key}
                          className="p-3 rounded-xl bg-white/[0.03] border border-white/10"
                        >
                          <div className="text-[11px] font-bold text-zinc-400">
                            {m.icon} {m.label}
                          </div>
                          <div className="text-sm font-black text-white mt-0.5">
                            {formatGs(stat.totalGs)}
                          </div>
                          <div className="text-[10px] text-zinc-500">{stat.count} entradas</div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Conteo por Sector / Opción de Entrada */}
                  {data.finance.tierStats.length > 0 && (
                    <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2.5">
                      <h3 className="text-xs font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                        <Ticket className="w-3.5 h-3.5 text-amber-400" />
                        Conteo por Sector / Tipo de Entrada
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {data.finance.tierStats.map((ts) => (
                          <div
                            key={ts.name}
                            className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white truncate">{ts.name}</div>
                              <div className="text-[10px] text-zinc-400">
                                {formatGs(ts.priceGs)} · Recaudado: {formatGs(ts.revenueGs)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-xs font-black text-emerald-300">
                                {ts.sold} vend.
                              </span>
                              {ts.capacity && (
                                <div className="text-[10px] text-zinc-500">
                                  Quedan {ts.remaining}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Lista de Entradas & Compradores */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Buscar comprador, WhatsApp o código QR..."
                          className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                        />
                      </div>
                      <div className="flex gap-1">
                        {(
                          [
                            { id: "ALL", label: "Todas" },
                            { id: "PENDING_PAYMENT", label: "Pendientes" },
                            { id: "PAID", label: "Pagadas" },
                            { id: "CANCELLED", label: "Anuladas" },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setStatusFilter(f.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                              statusFilter === f.id
                                ? "bg-purple-600 text-white"
                                : "bg-white/5 text-zinc-400 hover:text-white"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredTickets.length === 0 ? (
                      <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/10 text-center text-xs text-zinc-500">
                        Todavía no hay entradas registradas con este filtro. Puedes emitir una en{" "}
                        <button
                          type="button"
                          onClick={() => setActiveTab("cash")}
                          className="text-amber-300 underline font-bold cursor-pointer"
                        >
                          Emitir Efectivo
                        </button>
                        .
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredTickets.map((t) => (
                          <div
                            key={t.id}
                            className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-black text-white">{t.buyerName}</span>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-zinc-300">
                                  {t.qrCode}
                                </span>
                                <span
                                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                    t.paymentStatus === "PAID"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : t.paymentStatus === "PENDING_PAYMENT"
                                      ? "bg-amber-500/20 text-amber-300"
                                      : "bg-rose-500/20 text-rose-300"
                                  }`}
                                >
                                  {t.paymentStatus === "PAID"
                                    ? "PAGADA"
                                    : t.paymentStatus === "PENDING_PAYMENT"
                                    ? "PENDIENTE"
                                    : "ANULADA"}
                                </span>
                                {t.checkedInAt && (
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300">
                                    ✓ INGRESÓ
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-400 flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>
                                  {t.quantity}x <strong className="text-zinc-200">{t.tierName}</strong>
                                </span>
                                <span className="font-bold text-amber-300">{formatGs(t.totalGs)}</span>
                                <span>{methodLabel(t.paymentMethod)}</span>
                                {t.buyerPhone && <span>📱 {t.buyerPhone}</span>}
                                {t.paymentReference && <span>Ref: {t.paymentReference}</span>}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {t.paymentStatus === "PENDING_PAYMENT" && (
                                <button
                                  type="button"
                                  disabled={actionTicketId === t.id}
                                  onClick={() => handleTicketAction(t.id, "APPROVE")}
                                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" /> Confirmar Pago
                                </button>
                              )}
                              {t.paymentStatus === "PAID" && (
                                <button
                                  type="button"
                                  onClick={() => openQrPreview(t)}
                                  className="px-2.5 py-1.5 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <QrCode className="w-3.5 h-3.5" /> Ver QR
                                </button>
                              )}
                              {t.paymentStatus !== "CANCELLED" && (
                                <button
                                  type="button"
                                  disabled={actionTicketId === t.id}
                                  onClick={() => {
                                    if (confirm(`¿Anular la entrada de ${t.buyerName}?`)) {
                                      handleTicketAction(t.id, "CANCEL");
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Anular
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: EMITIR ENTRADA MANUAL EN EFECTIVO */}
              {activeTab === "cash" && (
                <form onSubmit={handleIssueManualTicket} className="space-y-4 max-w-2xl mx-auto">
                  <div className="p-4 rounded-2xl bg-amber-950/25 border border-amber-500/35 text-xs text-amber-100">
                    <strong className="font-black block mb-0.5">
                      💵 Emisión Manual de Entradas QR (Taquilla / Efectivo)
                    </strong>
                    Genera al instante un pase con código QR único, lo suma automáticamente a tu caja y te permite enviarlo por WhatsApp o descargarlo.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        Sector / Tipo de Entrada
                      </label>
                      <select
                        value={selectedTierName}
                        onChange={(e) => {
                          const name = e.target.value;
                          setSelectedTierName(name);
                          const found = data.event.ticketTiers.find((t) => t.name === name);
                          if (found) setUnitPriceGs(found.priceGs || 0);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      >
                        {data.event.ticketTiers.map((tier) => (
                          <option key={tier.name} value={tier.name} className="bg-zinc-900">
                            {tier.name} — {formatGs(tier.priceGs)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        Medio de Cobro
                      </label>
                      <select
                        value={manualMethod}
                        onChange={(e) => setManualMethod(e.target.value as any)}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      >
                        <option value="CASH" className="bg-zinc-900">💵 Efectivo (Taquilla)</option>
                        <option value="TRANSFER" className="bg-zinc-900">🏦 Transferencia directa</option>
                        <option value="QR" className="bg-zinc-900">📱 Pago QR directo</option>
                        <option value="PIX" className="bg-zinc-900">⚡ PIX directo</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        Precio Unitario (Gs.)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={unitPriceGs}
                        onChange={(e) => setUnitPriceGs(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        Cantidad de Entradas
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        Nombre Completo del Comprador *
                      </label>
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Ej: Carlos González"
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        WhatsApp del Comprador (opcional)
                      </label>
                      <input
                        type="text"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="Ej: 0981 123 456"
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 uppercase mb-1">
                        CI / Documento (opcional)
                      </label>
                      <input
                        type="text"
                        value={buyerDocument}
                        onChange={(e) => setBuyerDocument(e.target.value)}
                        placeholder="Ej: 4.521.900"
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-purple-400"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-purple-950/30 border border-purple-500/35 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-purple-300 block">
                        Total a Cobrar
                      </span>
                      <span className="text-xl font-black text-white">
                        {formatGs((Number(unitPriceGs) || 0) * (Number(quantity) || 1))}
                      </span>
                    </div>
                    <button
                      type="submit"
                      disabled={issuingTicket || !buyerName.trim()}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white font-black text-xs flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                    >
                      {issuingTicket ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <QrCode className="w-4 h-4" />
                      )}
                      <span>Generar Entrada QR Ahora</span>
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 3: DATOS DE COBRO (TRANSFERENCIA, QR, PIX, EFECTIVO) */}
              {activeTab === "payout" && (
                <form onSubmit={handleSavePayout} className="space-y-5 max-w-3xl mx-auto">
                  {/* Transferencia Bancaria */}
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4" /> 1. Transferencia Bancaria / SIPAP
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={payoutForm.bankName}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, bankName: e.target.value }))}
                        placeholder="Banco / Financiera (Ej: Itaú, Ueno, Familiar)"
                        className="px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={payoutForm.bankAccount}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, bankAccount: e.target.value }))}
                        placeholder="N° de Cuenta"
                        className="px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={payoutForm.bankHolder}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, bankHolder: e.target.value }))}
                        placeholder="Nombre del Titular"
                        className="px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={payoutForm.bankDocument}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, bankDocument: e.target.value }))}
                        placeholder="CI / RUC del Titular"
                        className="px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={payoutForm.bankAlias}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, bankAlias: e.target.value }))}
                        placeholder="Alias SIPAP (Ej: celular, CI o correo)"
                        className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Cobro por QR */}
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4" /> 2. Cobro con QR (Bancard / Billeteras)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={payoutForm.qrAlias}
                          onChange={(e) => setPayoutForm((p) => ({ ...p, qrAlias: e.target.value }))}
                          placeholder="Alias o instrucción de tu QR"
                          className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                        />
                        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-bold cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Subir Imagen de mi QR</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleUploadQrImage}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {payoutForm.qrImageUrl && (
                        <div className="flex items-center gap-3">
                          <img
                            src={payoutForm.qrImageUrl}
                            alt="QR Cobro"
                            className="w-24 h-24 rounded-xl bg-white p-1 object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => setPayoutForm((p) => ({ ...p, qrImageUrl: "" }))}
                            className="text-xs text-rose-400 hover:underline cursor-pointer"
                          >
                            Quitar QR
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* PIX */}
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <Zap className="w-4 h-4" /> 3. PIX (Brasil / Frontera)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={payoutForm.pixKey}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, pixKey: e.target.value }))}
                        placeholder="Chave PIX (CPF, CNPJ, Email, Teléfono o Aleatoria)"
                        className="px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={payoutForm.pixHolder}
                        onChange={(e) => setPayoutForm((p) => ({ ...p, pixHolder: e.target.value }))}
                        placeholder="Titular de la cuenta PIX"
                        className="px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Efectivo & Notas */}
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={payoutForm.allowCashManual}
                        onChange={(e) =>
                          setPayoutForm((p) => ({ ...p, allowCashManual: e.target.checked }))
                        }
                        className="w-4 h-4 accent-amber-500"
                      />
                      <span className="text-xs font-bold text-white">
                        💵 Habilitar emisión manual en Efectivo (Taquilla)
                      </span>
                    </label>
                    <textarea
                      rows={2}
                      value={payoutForm.paymentNotes}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, paymentNotes: e.target.value }))}
                      placeholder="Instrucciones adicionales para tus compradores (ej: enviar comprobante al WhatsApp para aprobación inmediata)"
                      className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingPayout}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-black font-black text-xs flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                    >
                      {savingPayout ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>Guardar Datos de Cobro</span>
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 4: ESCÁNER QR DE PUERTA (CHECK-IN) */}
              {activeTab === "scanner" && (
                <div className="space-y-4 max-w-xl mx-auto">
                  <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/35 text-xs text-cyan-100 flex items-center justify-between gap-3">
                    <div>
                      <strong className="font-black block">📷 Escáner QR de Puerta</strong>
                      <span>Valida el ingreso de cada invitado y bloquea automáticamente el reuso de códigos QR.</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-lg font-black text-white flex items-center gap-1">
                        <Users className="w-4 h-4 text-cyan-400" />
                        {data.finance.checkedInTickets}/{data.finance.totalTicketsPaid}
                      </span>
                      <span className="text-[10px] text-cyan-300">en sala</span>
                    </div>
                  </div>

                  {/* Controles cámara */}
                  <div className="flex justify-center">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={startCamera}
                        className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-black text-xs flex items-center gap-2 cursor-pointer shadow-lg"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Activar Cámara Escáner QR</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-2 cursor-pointer"
                      >
                        <CameraOff className="w-4 h-4" />
                        <span>Detener Cámara</span>
                      </button>
                    )}
                  </div>

                  {cameraActive && (
                    <div className="rounded-2xl overflow-hidden border-2 border-cyan-500/50 bg-black p-2">
                      <div id="organizer-door-qr-reader" className="w-full" />
                    </div>
                  )}

                  {/* Ingreso manual de código QR */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      verifyDoorQrCode(manualScanCode);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={manualScanCode}
                      onChange={(e) => setManualScanCode(e.target.value)}
                      placeholder="O escribe el código manual (Ej: CYNKO-EV-XXXX-YYYY)"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs font-mono text-white uppercase focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={scanningBusy || !manualScanCode.trim()}
                      className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                    >
                      Validar
                    </button>
                  </form>

                  {/* Resultado del Escaneo */}
                  {scanOutcome && (
                    <div
                      className={`p-4 rounded-2xl border-2 space-y-1.5 ${
                        scanOutcome.kind === "VALID"
                          ? "bg-emerald-950/60 border-emerald-400 text-emerald-100"
                          : scanOutcome.kind === "ALREADY_USED"
                          ? "bg-amber-950/60 border-amber-400 text-amber-100"
                          : "bg-rose-950/60 border-rose-500 text-rose-100"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-black text-sm">
                        {scanOutcome.kind === "VALID" ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        ) : scanOutcome.kind === "ALREADY_USED" ? (
                          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                        )}
                        <span>{scanOutcome.title}</span>
                      </div>
                      <p className="text-xs opacity-90">{scanOutcome.detail}</p>
                      {scanOutcome.ticket && (
                        <div className="text-[11px] pt-1 border-t border-white/15 font-mono">
                          {scanOutcome.ticket.buyerName} · {scanOutcome.ticket.quantity}x{" "}
                          {scanOutcome.ticket.tierName} · {scanOutcome.ticket.qrCode}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Modal QR Generado / Compartir */}
      {qrModalTicket && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModalTicket(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0f1020] border border-purple-500/50 p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                Pase QR Oficial CYNKO
              </span>
              <button
                type="button"
                onClick={() => setQrModalTicket(null)}
                className="p-1.5 rounded-lg bg-white/5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-base font-black text-white">{data?.event?.eventName || eventName}</h3>
              <p className="text-xs text-purple-300 font-bold mt-0.5">
                {qrModalTicket.quantity}x {qrModalTicket.tierName} · {formatGs(qrModalTicket.totalGs)}
              </p>
              <p className="text-xs text-zinc-300 mt-0.5">{qrModalTicket.buyerName}</p>
            </div>

            {qrModalDataUrl && (
              <div className="bg-white p-3 rounded-2xl inline-block shadow-lg">
                <img src={qrModalDataUrl} alt={qrModalTicket.qrCode} className="w-52 h-52" />
              </div>
            )}

            <div className="font-mono text-xs font-black text-amber-300 bg-black/50 py-2 px-3 rounded-xl border border-white/10">
              {qrModalTicket.qrCode}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {qrModalDataUrl && (
                <a
                  href={qrModalDataUrl}
                  download={`entrada-${qrModalTicket.qrCode}.png`}
                  className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Descargar
                </a>
              )}
              <a
                href={`https://wa.me/${(qrModalTicket.buyerPhone || "").replace(/[^\d]/g, "")}?text=${encodeURIComponent(
                  `🎟️ ¡Hola ${qrModalTicket.buyerName}! Aquí está tu entrada oficial para "${
                    data?.event?.eventName || eventName
                  }".\nSector: ${qrModalTicket.quantity}x ${qrModalTicket.tierName}\nCódigo QR de ingreso: *${
                    qrModalTicket.qrCode
                  }*\nPresenta este código en puerta.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
