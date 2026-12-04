"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Receipt,
  RefreshCw,
  CheckSquare,
  Square,
  CheckCircle2,
  Ban,
  Download,
  Settings2,
  Printer,
  Search,
  TrendingUp,
  Wallet,
  FileCheck2,
  Zap,
  Building2,
  X,
  Save,
  Loader2,
  Layers,
  AlertCircle,
} from "lucide-react";
import {
  formatGuaranies,
  PAYMENT_METHOD_LABELS,
} from "@/lib/gastronomy/format";
import { useRealtime } from "@/hooks/use-realtime";

interface BillingConfig {
  mode: "INTERNAL" | "ELECTRONIC";
  businessName: string;
  ruc: string;
  timbrado: string;
  timbradoValidFrom: string;
  establishmentCode: string;
  pointOfSaleCode: string;
  environment: "TEST" | "PRODUCTION";
  webhookUrl: string;
  defaultTaxRate: number;
}

interface SaleItemRow {
  id: string;
  saleNumber: string;
  orderNumber: string;
  saleDate: string;
  customerName?: string | null;
  customerTaxId?: string | null;
  subtotalCents: number;
  discountCents: number;
  serviceFeeCents: number;
  depositAppliedCents: number;
  totalCents: number;
  paymentMethod: string;
  paymentReference?: string | null;
  invoicingStatus: string;
  fiscalDocumentNumber?: string | null;
  externalInvoiceId?: string | null;
  itemsSnapshotJson?: string | null;
  voidReason?: string | null;
  order?: {
    orderNumber?: string;
    deliveryMode?: string;
    table?: { label: string } | null;
  } | null;
}

const DEFAULT_CONFIG: BillingConfig = {
  mode: "INTERNAL",
  businessName: "",
  ruc: "",
  timbrado: "",
  timbradoValidFrom: "",
  establishmentCode: "001",
  pointOfSaleCode: "001",
  environment: "PRODUCTION",
  webhookUrl: "",
  defaultTaxRate: 10,
};

export default function GastronomyCompletedSalesPage() {
  const [sales, setSales] = useState<SaleItemRow[]>([]);
  const [tenantName, setTenantName] = useState("Establecimiento");
  const [billingConfig, setBillingConfig] = useState<BillingConfig>(DEFAULT_CONFIG);
  const [configDraft, setConfigDraft] = useState<BillingConfig>(DEFAULT_CONFIG);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState<"TODAY" | "7D" | "MONTH" | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UNISSUED" | "INVOICED" | "VOIDED">("ALL");
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");

  // Emisión rápida
  const [groupedMode, setGroupedMode] = useState(false);
  const [customerRuc, setCustomerRuc] = useState("44444401-7");
  const [customerName, setCustomerName] = useState("Consumidor Final");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Vista previa / impresión de comprobante
  const [receiptSale, setReceiptSale] = useState<SaleItemRow | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/gastronomy/invoicing", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setSales(Array.isArray(json.sales) ? json.sales : []);
        if (json.tenantName) setTenantName(json.tenantName);
        if (json.billingConfig) {
          setBillingConfig(json.billingConfig);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime({
    eventId: "global",
    onEvent: (type) => {
      if (type.startsWith("GASTRO_")) loadData();
    },
  });

  const isElectronicMode = billingConfig.mode === "ELECTRONIC";

  const filteredSales = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return sales.filter((s) => {
      const ts = new Date(s.saleDate).getTime();
      if (periodFilter === "TODAY" && ts < startOfToday) return false;
      if (periodFilter === "7D" && ts < sevenDaysAgo) return false;
      if (periodFilter === "MONTH" && ts < startOfMonth) return false;

      if (statusFilter === "UNISSUED") {
        if (s.invoicingStatus === "INVOICED" || s.invoicingStatus === "VOIDED") return false;
      } else if (statusFilter === "INVOICED") {
        if (s.invoicingStatus !== "INVOICED") return false;
      } else if (statusFilter === "VOIDED") {
        if (s.invoicingStatus !== "VOIDED") return false;
      }

      if (paymentFilter !== "ALL" && s.paymentMethod !== paymentFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${s.saleNumber} ${s.orderNumber} ${s.customerName || ""} ${
          s.customerTaxId || ""
        } ${s.fiscalDocumentNumber || ""} ${s.order?.table?.label || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sales, periodFilter, statusFilter, paymentFilter, searchQuery]);

  // Métricas comerciales Senior
  const kpis = useMemo(() => {
    const valid = filteredSales.filter((s) => s.invoicingStatus !== "VOIDED");
    const totalGross = valid.reduce((acc, s) => acc + (s.totalCents || 0), 0);
    const avgTicket = valid.length > 0 ? Math.round(totalGross / valid.length) : 0;
    const invoicedCount = valid.filter((s) => s.invoicingStatus === "INVOICED").length;
    const unissuedCount = valid.length - invoicedCount;
    const taxRate = billingConfig.defaultTaxRate || 10;
    const estimatedIva = Math.round(totalGross / (100 / taxRate + 1));

    const byPayment: Record<string, number> = {};
    for (const s of valid) {
      byPayment[s.paymentMethod] = (byPayment[s.paymentMethod] || 0) + (s.totalCents || 0);
    }

    return {
      totalCount: valid.length,
      totalGross,
      avgTicket,
      invoicedCount,
      unissuedCount,
      estimatedIva,
      byPayment,
    };
  }, [filteredSales, billingConfig.defaultTaxRate]);

  const selectableSales = filteredSales.filter(
    (s) => s.invoicingStatus !== "INVOICED" && s.invoicingStatus !== "VOIDED"
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === selectableSales.length && selectableSales.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableSales.map((s) => s.id));
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/gastronomy/invoicing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(configDraft),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setBillingConfig(json.billingConfig);
        setConfigDraft(json.billingConfig);
        setShowConfigModal(false);
        setFeedback({ type: "ok", msg: json.message });
      } else {
        setConfigError(
          json.error?.message || json.error || "No se pudo guardar la configuración fiscal."
        );
      }
    } catch {
      setConfigError("Error de conexión al guardar la configuración.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleEmitReceipts = async (overrideIds?: string[]) => {
    const ids = overrideIds || selectedIds;
    if (ids.length === 0) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/gastronomy/invoicing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "INVOICE_SALES",
          saleIds: ids,
          groupedMode: overrideIds ? false : groupedMode,
          customerTaxId: customerRuc,
          customerName,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setFeedback({
          type: "ok",
          msg: isElectronicMode
            ? `Factura(s) electrónica(s) emitida(s) correctamente para ${ids.length} venta(s).`
            : `Comprobante(s) interno(s) comercial(es) emitido(s) para ${ids.length} venta(s).`,
        });
        setSelectedIds([]);
        await loadData();
      } else {
        setFeedback({
          type: "err",
          msg: json.error?.message || "Error al emitir comprobante.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidSale = async (saleId: string) => {
    const reason = window.prompt("Motivo de anulación comercial / fiscal:");
    if (!reason) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/gastronomy/invoicing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VOID_SALE",
          saleIds: [saleId],
          voidReason: reason,
        }),
      });
      if (res.ok) {
        setFeedback({ type: "ok", msg: "Venta anulada con registro auditable." });
        await loadData();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Fecha",
      "Nro Venta",
      "Pedido",
      "Mesa",
      "Regimen",
      "Nro Comprobante",
      "Cliente",
      "RUC/CI",
      "Medio Pago",
      "Subtotal Gs",
      "Descuento Gs",
      "Total Gs",
      "IVA Estimado Gs",
      "Estado",
    ];
    const taxRate = billingConfig.defaultTaxRate || 10;
    const rows = filteredSales.map((s) => {
      const iva =
        s.invoicingStatus === "VOIDED"
          ? 0
          : Math.round((s.totalCents || 0) / (100 / taxRate + 1));
      const isElecDoc = s.fiscalDocumentNumber && !s.fiscalDocumentNumber.startsWith("INT-");
      return [
        new Date(s.saleDate).toLocaleString("es-PY"),
        s.saleNumber,
        s.orderNumber,
        s.order?.table?.label || "Mostrador",
        s.invoicingStatus === "INVOICED"
          ? isElecDoc
            ? "ELECTRONICA"
            : "INTERNA"
          : "SIN_COMPROBANTE",
        s.fiscalDocumentNumber || "-",
        (s.customerName || "Consumidor Final").replace(/,/g, " "),
        s.customerTaxId || "-",
        PAYMENT_METHOD_LABELS[s.paymentMethod] || s.paymentMethod,
        s.subtotalCents || 0,
        s.discountCents || 0,
        s.totalCents || 0,
        iva,
        s.invoicingStatus === "INVOICED"
          ? "EMITIDO"
          : s.invoicingStatus === "VOIDED"
          ? "ANULADO"
          : "CULMINADA",
      ].join(",");
    });

    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ventas-culminadas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseItems = (jsonStr?: string | null) => {
    if (!jsonStr) return [];
    try {
      const arr = JSON.parse(jsonStr);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER COMERCIAL */}
      <div className="rounded-3xl bg-[#0F1E36] border border-[#263858] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border inline-flex items-center gap-1.5 ${
                isElectronicMode
                  ? "bg-purple-500/20 text-purple-200 border-purple-400/40"
                  : "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
              }`}
            >
              {isElectronicMode ? <Zap className="w-3 h-3" /> : <Receipt className="w-3 h-3" />}
              {isElectronicMode
                ? `Facturación Electrónica (SIFEN · ${billingConfig.establishmentCode}-${billingConfig.pointOfSaleCode})`
                : "Facturación Interna (Comprobante Comercial)"}
            </span>
            {isElectronicMode && billingConfig.timbrado && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[10px] font-mono font-bold">
                Timbrado: {billingConfig.timbrado}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            Ventas Realizadas &amp; Gestión Comercial
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">
            Registro consolidado de todas las ventas culminadas del establecimiento, control de caja, exportación contable y emisión de comprobantes internos o factura electrónica según tu régimen fiscal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setConfigError(null);
              setConfigDraft(billingConfig);
              setShowConfigModal(true);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Settings2 className="w-4 h-4" />
            <span>Régimen Fiscal ({isElectronicMode ? "Electrónica" : "Interna"})</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Libro CSV</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            title="Actualizar ventas"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* FEEDBACK */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
              : "bg-rose-500/15 border-rose-500/40 text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {feedback.msg}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 KPIS COMERCIALES GASTRONÓMICOS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#0F1E36] border border-emerald-500/30 shadow-sm">
          <div className="flex items-center justify-between text-xs text-emerald-300 font-bold">
            <span>Ventas Culminadas</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-white mt-1.5">
            {formatGuaranies(kpis.totalGross)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {kpis.totalCount} venta(s) cerradas en el período
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0F1E36] border border-cyan-500/30 shadow-sm">
          <div className="flex items-center justify-between text-xs text-cyan-300 font-bold">
            <span>Ticket Promedio</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-white mt-1.5">
            {formatGuaranies(kpis.avgTicket)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Consumo promedio por mesa / pedido
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0F1E36] border border-purple-500/30 shadow-sm">
          <div className="flex items-center justify-between text-xs text-purple-300 font-bold">
            <span>Comprobantes &amp; IVA ({billingConfig.defaultTaxRate}%)</span>
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-white mt-1.5">
            {kpis.invoicedCount} / {kpis.totalCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            IVA estimado: <strong className="text-purple-300">{formatGuaranies(kpis.estimatedIva)}</strong>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0F1E36] border border-amber-500/30 shadow-sm">
          <div className="flex items-center justify-between text-xs text-amber-300 font-bold">
            <span>Mix de Medios de Pago</span>
            <Layers className="w-4 h-4" />
          </div>
          <div className="mt-1.5 space-y-1 text-[11px]">
            {Object.keys(kpis.byPayment).length === 0 ? (
              <span className="text-slate-500">Sin cobros en este período</span>
            ) : (
              Object.entries(kpis.byPayment)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([method, amount]) => (
                  <div key={method} className="flex items-center justify-between">
                    <span className="text-slate-300 truncate">
                      {PAYMENT_METHOD_LABELS[method] || method}
                    </span>
                    <span className="font-bold text-white font-mono">
                      {formatGuaranies(amount)}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>

      {/* BARRA DE FILTROS COMERCIALES */}
      <div className="p-4 rounded-2xl bg-[#0F1E36] border border-[#263858] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por N° venta, pedido, cliente, RUC/CI, comprobante o mesa..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0A1322] border border-[#263858] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-purple-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Período */}
          <div className="flex bg-[#0A1322] p-1 rounded-xl border border-[#263858]">
            {(
              [
                { id: "TODAY", label: "Hoy" },
                { id: "7D", label: "7 días" },
                { id: "MONTH", label: "Mes" },
                { id: "ALL", label: "Todo" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodFilter(p.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  periodFilter === p.id
                    ? "bg-purple-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Estado */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-[#0A1322] border border-[#263858] text-xs text-white focus:outline-none focus:border-purple-400"
          >
            <option value="ALL">Todos los estados</option>
            <option value="UNISSUED">Culminadas (sin comprobante)</option>
            <option value="INVOICED">Comprobante emitido</option>
            <option value="VOIDED">Anuladas</option>
          </select>

          {/* Medio de Pago */}
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0A1322] border border-[#263858] text-xs text-white focus:outline-none focus:border-purple-400"
          >
            <option value="ALL">Todos los pagos</option>
            <option value="CASH">Efectivo</option>
            <option value="QR_PAYMENT">QR / Billetera</option>
            <option value="TRANSFER">Transferencia</option>
            <option value="CARD">Tarjeta</option>
            <option value="PIX">PIX</option>
          </select>
        </div>
      </div>

      {/* BARRA DE EMISIÓN MASIVA / INDIVIDUAL CUANDO HAY SELECCIÓN */}
      {selectedIds.length > 0 && (
        <div className="p-4 rounded-2xl bg-purple-950/35 border border-purple-500/45 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-lg">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-purple-600 text-white text-xs font-black">
              {selectedIds.length} seleccionada(s)
            </span>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Razón Social / Cliente"
              className="px-3 py-1.5 rounded-xl bg-[#0A1322] border border-purple-500/35 text-xs text-white w-48"
            />
            <input
              type="text"
              value={customerRuc}
              onChange={(e) => setCustomerRuc(e.target.value)}
              placeholder="RUC / CI"
              className="px-3 py-1.5 rounded-xl bg-[#0A1322] border border-purple-500/35 text-xs font-mono text-white w-36"
            />
            <label className="flex items-center gap-1.5 text-xs text-purple-200 cursor-pointer">
              <input
                type="checkbox"
                checked={groupedMode}
                onChange={(e) => setGroupedMode(e.target.checked)}
                className="accent-purple-500"
              />
              <span>Agrupar en 1 comprobante</span>
            </label>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleEmitReceipts()}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isElectronicMode ? (
              <Zap className="w-4 h-4" />
            ) : (
              <Receipt className="w-4 h-4" />
            )}
            <span>
              {isElectronicMode
                ? "Emitir Factura Electrónica"
                : "Emitir Comprobante Interno"}
            </span>
          </button>
        </div>
      )}

      {/* TABLA DE VENTAS REALIZADAS Y CULMINADAS */}
      <div className="rounded-2xl bg-[#0F1E36] border border-[#263858] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#263858] bg-[#0A1322] text-[10px] font-black uppercase tracking-wider text-slate-400">
                <th className="p-3 w-10">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    title="Seleccionar todas las ventas sin comprobante"
                  >
                    {selectableSales.length > 0 && selectedIds.length === selectableSales.length ? (
                      <CheckSquare className="w-4 h-4 text-purple-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="p-3">Venta / Fecha</th>
                <th className="p-3">Mesa / Cliente</th>
                <th className="p-3">Medio de Pago</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3">Comprobante</th>
                <th className="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E3150] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-400" />
                    Cargando historial comercial de ventas...
                  </td>
                </tr>
              ) : filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    No hay ventas culminadas que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredSales.map((s) => {
                  const isInvoiced = s.invoicingStatus === "INVOICED";
                  const isVoided = s.invoicingStatus === "VOIDED";
                  const isSelected = selectedIds.includes(s.id);
                  const isElecDoc =
                    s.fiscalDocumentNumber && !s.fiscalDocumentNumber.startsWith("INT-");

                  return (
                    <tr
                      key={s.id}
                      className={`transition-colors ${
                        isVoided
                          ? "opacity-55 bg-rose-950/10"
                          : isSelected
                          ? "bg-purple-950/25"
                          : "hover:bg-white/[0.02]"
                      }`}
                    >
                      <td className="p-3">
                        {!isInvoiced && !isVoided && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(s.id)}
                            className="cursor-pointer text-slate-400 hover:text-white"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-purple-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-black text-white font-mono">{s.saleNumber}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(s.saleDate).toLocaleString("es-PY", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          · Ped. {s.orderNumber}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-white">
                          {s.customerName || "Consumidor Final"}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {s.order?.table?.label || "Mostrador"}
                          {s.customerTaxId ? ` · RUC/CI: ${s.customerTaxId}` : ""}
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] font-bold text-slate-200">
                          {PAYMENT_METHOD_LABELS[s.paymentMethod] || s.paymentMethod}
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono font-black text-white">
                        {formatGuaranies(s.totalCents)}
                        {s.discountCents > 0 && (
                          <div className="text-[10px] text-emerald-400 font-normal">
                            Desc: -{formatGuaranies(s.discountCents)}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        {isVoided ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40">
                            ANULADA
                          </span>
                        ) : isInvoiced ? (
                          <div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                isElecDoc
                                  ? "bg-purple-500/20 text-purple-200 border-purple-400/40"
                                  : "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
                              }`}
                            >
                              {isElecDoc ? "⚡ ELECTRÓNICA" : "🧾 INTERNO"}
                            </span>
                            <div className="text-[10px] font-mono text-slate-300 mt-0.5">
                              {s.fiscalDocumentNumber}
                            </div>
                          </div>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                            Culminada (sin emitir)
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isInvoiced && !isVoided && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleEmitReceipts([s.id])}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold cursor-pointer"
                            >
                              {isElectronicMode ? "Facturar" : "Emitir"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceiptSale(s)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 cursor-pointer"
                            title="Ver / Imprimir comprobante"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {!isVoided && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleVoidSale(s.id)}
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer"
                              title="Anular venta"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: CONFIGURACIÓN DE RÉGIMEN FISCAL (INTERNA VS ELECTRÓNICA SIFEN) */}
      {showConfigModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowConfigModal(false)}
        >
          <form
            onSubmit={handleSaveConfig}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl bg-[#0F1E36] border border-purple-500/40 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-white">
                  Configuración de Régimen Comercial / Fiscal
                </h3>
                <p className="text-xs text-slate-400">
                  Elige cómo opera tu establecimiento hoy. Puedes cambiarlo cuando pases a Facturación Electrónica.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selector Dual */}
            {configError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-bold text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{configError}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfigDraft((c) => ({ ...c, mode: "INTERNAL" }))}
                className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                  configDraft.mode === "INTERNAL"
                    ? "bg-emerald-950/40 border-emerald-400 ring-2 ring-emerald-500/25"
                    : "bg-[#0A1322] border-[#263858] hover:border-slate-500"
                }`}
              >
                <Receipt className="w-5 h-5 text-emerald-400 mb-2" />
                <div className="text-sm font-black text-white">Facturación Interna</div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Para locales que aún no están obligados a facturar electrónicamente. Emite comprobantes internos profesionales y libro de ventas.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setConfigDraft((c) => ({ ...c, mode: "ELECTRONIC" }))}
                className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                  configDraft.mode === "ELECTRONIC"
                    ? "bg-purple-950/40 border-purple-400 ring-2 ring-purple-500/25"
                    : "bg-[#0A1322] border-[#263858] hover:border-slate-500"
                }`}
              >
                <Zap className="w-5 h-5 text-purple-400 mb-2" />
                <div className="text-sm font-black text-white">Facturación Electrónica</div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Para locales obligados (SIFEN / e-Kuatia / ERP). Configura Timbrado, Establecimiento, Punto de Expedición y conector fiscal.
                </p>
              </button>
            </div>

            {/* Campos comunes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                  Razón Social / Nombre Comercial
                </label>
                <input
                  type="text"
                  value={configDraft.businessName}
                  onChange={(e) => setConfigDraft((c) => ({ ...c, businessName: e.target.value }))}
                  placeholder="Ej: Rumba Stage S.A."
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-[#263858] text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                  RUC del Establecimiento
                </label>
                <input
                  type="text"
                  value={configDraft.ruc}
                  onChange={(e) => setConfigDraft((c) => ({ ...c, ruc: e.target.value }))}
                  placeholder="Ej: 80012345-6"
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-[#263858] text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                  Tasa IVA Referencial (%)
                </label>
                <select
                  value={configDraft.defaultTaxRate}
                  onChange={(e) =>
                    setConfigDraft((c) => ({ ...c, defaultTaxRate: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-[#263858] text-xs text-white"
                >
                  <option value={10}>10% (General Gastronomía)</option>
                  <option value={5}>5%</option>
                  <option value={0}>Exenta (0%)</option>
                </select>
              </div>
            </div>

            {/* Campos específicos Facturación Electrónica */}
            {configDraft.mode === "ELECTRONIC" && (
              <div className="p-4 rounded-2xl bg-purple-950/25 border border-purple-500/35 space-y-3">
                <div className="text-xs font-black text-purple-200 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" /> Datos Fiscales Electrónicos (SIFEN / DNIT)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      N° de Timbrado
                    </label>
                    <input
                      type="text"
                      value={configDraft.timbrado}
                      onChange={(e) => setConfigDraft((c) => ({ ...c, timbrado: e.target.value }))}
                      placeholder="Ej: 16849201"
                      className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-purple-500/30 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Inicio Vigencia Timbrado
                    </label>
                    <input
                      type="date"
                      value={configDraft.timbradoValidFrom}
                      onChange={(e) =>
                        setConfigDraft((c) => ({ ...c, timbradoValidFrom: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-purple-500/30 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Establecimiento (3 dígitos)
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={configDraft.establishmentCode}
                      onChange={(e) =>
                        setConfigDraft((c) => ({ ...c, establishmentCode: e.target.value }))
                      }
                      placeholder="001"
                      className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-purple-500/30 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Punto de Expedición (3 dígitos)
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={configDraft.pointOfSaleCode}
                      onChange={(e) =>
                        setConfigDraft((c) => ({ ...c, pointOfSaleCode: e.target.value }))
                      }
                      placeholder="001"
                      className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-purple-500/30 text-xs font-mono text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      URL Conector SIFEN / ERP (opcional)
                    </label>
                    <input
                      type="url"
                      value={configDraft.webhookUrl}
                      onChange={(e) => setConfigDraft((c) => ({ ...c, webhookUrl: e.target.value }))}
                      placeholder="https://api.tu-facturador.com/sifen/emitir"
                      className="w-full px-3 py-2 rounded-xl bg-[#0A1322] border border-purple-500/30 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2.5 rounded-xl bg-white/5 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingConfig}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-black font-black text-xs flex items-center gap-2 cursor-pointer"
              >
                {savingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Guardar Configuración</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: VISTA PREVIA E IMPRESIÓN DE COMPROBANTE COMERCIAL / ELECTRÓNICO */}
      {receiptSale && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setReceiptSale(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white text-slate-900 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {billingConfig.businessName || tenantName}
                </h3>
                {billingConfig.ruc && (
                  <p className="text-xs font-mono text-slate-600">RUC: {billingConfig.ruc}</p>
                )}
                {isElectronicMode && billingConfig.timbrado ? (
                  <p className="text-[11px] font-bold text-purple-700 mt-0.5">
                    FACTURA ELECTRÓNICA · Timbrado N° {billingConfig.timbrado}
                  </p>
                ) : (
                  <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                    COMPROBANTE INTERNO DE VENTA (No válido como crédito fiscal)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="p-1 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer print:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">N° Comprobante:</span>
                <strong className="font-mono">{receiptSale.fiscalDocumentNumber || receiptSale.saleNumber}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fecha:</span>
                <span>{new Date(receiptSale.saleDate).toLocaleString("es-PY")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cliente:</span>
                <strong>{receiptSale.customerName || "Consumidor Final"}</strong>
              </div>
              {receiptSale.customerTaxId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">RUC / CI:</span>
                  <span className="font-mono">{receiptSale.customerTaxId}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Pago:</span>
                <span>{PAYMENT_METHOD_LABELS[receiptSale.paymentMethod] || receiptSale.paymentMethod}</span>
              </div>
            </div>

            {/* Detalle de Productos */}
            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-slate-500 uppercase text-[10px] border-b border-slate-200 pb-1">
                Detalle de Consumo
              </div>
              {parseItems(receiptSale.itemsSnapshotJson).length === 0 ? (
                <div className="text-slate-500 italic">Consumo consolidado · Pedido {receiptSale.orderNumber}</div>
              ) : (
                parseItems(receiptSale.itemsSnapshotJson).map((it: any, idx: number) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate">
                      {it.quantity || 1}x {it.name || it.productName || "Ítem"}
                    </span>
                    <span className="font-mono font-semibold shrink-0">
                      {formatGuaranies(it.totalCents ?? (it.unitPriceCents || 0) * (it.quantity || 1))}
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* Totales & IVA */}
            <div className="border-t border-slate-200 pt-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono">{formatGuaranies(receiptSale.subtotalCents)}</span>
              </div>
              {receiptSale.discountCents > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Descuento</span>
                  <span className="font-mono">-{formatGuaranies(receiptSale.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-black text-slate-900 pt-1">
                <span>TOTAL</span>
                <span className="font-mono">{formatGuaranies(receiptSale.totalCents)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Liquidación IVA ({billingConfig.defaultTaxRate}%)</span>
                <span className="font-mono">
                  {formatGuaranies(
                    Math.round(
                      (receiptSale.totalCents || 0) /
                        (100 / (billingConfig.defaultTaxRate || 10) + 1)
                    )
                  )}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir / Guardar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
