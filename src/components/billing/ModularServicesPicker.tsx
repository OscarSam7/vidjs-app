"use client";

import React from "react";
import { Check, Sparkles, Tag, CheckCheck, Loader2, RotateCcw } from "lucide-react";
import {
  ALL_SERVICE_MODULE_IDS,
  calculateModularPricing,
  SERVICE_MODULES,
  ServiceModuleId,
} from "@/lib/billing/plan-modules";

interface ModularServicesPickerProps {
  selectedModules: ServiceModuleId[];
  onChange: (next: ServiceModuleId[]) => void;
  compact?: boolean;
  showPricing?: boolean;
  onSave?: () => void;
  saving?: boolean;
  saveLabel?: string;
  onResetStandard?: () => void;
  isModularMode?: boolean;
}

export function ModularServicesPicker({
  selectedModules,
  onChange,
  compact = false,
  showPricing = true,
  onSave,
  saving = false,
  saveLabel = "Guardar y Activar Servicios Seleccionados",
  onResetStandard,
  isModularMode = false,
}: ModularServicesPickerProps) {
  const pricing = calculateModularPricing(selectedModules);

  const toggleModule = (id: ServiceModuleId) => {
    const exists = selectedModules.includes(id);
    if (exists) {
      // Mantener al menos 1 módulo seleccionado
      if (selectedModules.length <= 1) return;
      onChange(selectedModules.filter((m) => m !== id));
    } else {
      onChange([...selectedModules, id]);
    }
  };

  const selectAll = () => onChange([...ALL_SERVICE_MODULE_IDS]);

  return (
    <div className="space-y-4">
      {/* Encabezado & Acciones rápidas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Arma tu CYNKO a Medida (Por Servicios)</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Marca con ✓ únicamente los productos o servicios que necesitas. Cada check incluye todos sus componentes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Todos (-30%)</span>
          </button>
          {onResetStandard && isModularMode && (
            <button
              type="button"
              onClick={onResetStandard}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Plan estándar</span>
            </button>
          )}
        </div>
      </div>

      {/* Grilla de Checkboxes (7 Productos / Servicios) */}
      <div
        className={`grid gap-3 ${
          compact
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
        }`}
      >
        {SERVICE_MODULES.map((mod) => {
          const checked = selectedModules.includes(mod.id);
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => toggleModule(mod.id)}
              className={`group text-left rounded-2xl border p-4 transition-all flex flex-col justify-between gap-3 cursor-pointer active:scale-[0.99] ${
                checked
                  ? "bg-purple-950/35 border-purple-400 ring-2 ring-purple-500/25 shadow-lg shadow-purple-900/20"
                  : "bg-[#0F1E36]/80 border-[#263858] hover:border-slate-500"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-lg shrink-0">
                      {mod.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white leading-snug">
                        {mod.name}
                      </div>
                      {showPricing && (
                        <div className="text-[11px] font-bold text-amber-300 mt-0.5">
                          Gs. {mod.monthlyPriceGs.toLocaleString("es-PY")}/mes
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Checkbox visual */}
                  <div
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all ${
                      checked
                        ? "bg-purple-600 border-purple-400 text-white shadow-sm shadow-purple-500/50"
                        : "bg-black/30 border-slate-600 text-transparent group-hover:border-slate-400"
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </div>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {mod.tagline}
                </p>

                {!compact && (
                  <ul className="space-y-1 pt-1 border-t border-white/10">
                    {mod.includes.map((inc) => (
                      <li
                        key={inc}
                        className="text-[11px] text-slate-300 flex items-start gap-1.5"
                      >
                        <span className="text-emerald-400 font-bold leading-tight">•</span>
                        <span className="leading-tight">{inc}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span
                  className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    checked
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      : "bg-slate-800/80 text-slate-400 border-slate-700"
                  }`}
                >
                  {checked ? "✓ Incluido" : "Opcional"}
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {mod.includes.length} componentes
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Barra de Resumen & Calculadora de Descuento en Vivo */}
      {showPricing && (
        <div className="rounded-2xl bg-[#0A1322] border border-purple-500/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-purple-300">
                {pricing.count} {pricing.count === 1 ? "servicio seleccionado" : "servicios seleccionados"}
              </span>
              {pricing.discountPercent > 0 ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-black">
                  <Tag className="w-3 h-3" />
                  -{pricing.discountPercent}% Descuento Combo
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  (2 servicios = -10% · 3+ = -20% · 6+ = -30%)
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl font-black text-white">
                Gs. {pricing.totalGs.toLocaleString("es-PY")}
              </span>
              <span className="text-xs text-slate-400 font-medium">/ mes</span>
              {pricing.discountGs > 0 && (
                <span className="text-xs text-slate-500 line-through">
                  Gs. {pricing.subtotalGs.toLocaleString("es-PY")}
                </span>
              )}
            </div>
          </div>

          {onSave && (
            <button
              type="button"
              disabled={saving || selectedModules.length === 0}
              onClick={onSave}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-amber-500 hover:from-purple-500 hover:via-fuchsia-500 hover:to-amber-400 text-white font-black text-xs sm:text-sm shadow-lg shadow-purple-900/40 flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{saving ? "Guardando..." : saveLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
