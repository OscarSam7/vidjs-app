"use client";

import React, { useRef, useState } from "react";
import {
  Mic2,
  Wine,
  Disc3,
  DoorOpen,
  Sparkles,
  Crown,
  Users,
  Check,
  Lock,
  Move,
  RotateCcw,
  Plus,
  Trash2,
} from "lucide-react";

export interface FloorPlanLandmark {
  id: string;
  type: "STAGE" | "BAR" | "DJ" | "ENTRANCE" | "DANCEFLOOR";
  label: string;
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
  w: number; // %
  h: number; // %
}

export interface FloorPlanTablePosition {
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
  kind?: "MESA" | "CAMAROTE";
}

export interface VenueFloorPlan {
  landmarks: FloorPlanLandmark[];
  tablePositions: Record<string, FloorPlanTablePosition>;
}

export interface FloorPlanTableItem {
  id: string;
  number: number;
  label: string;
  capacity: number;
  zone: string;
  tableStatus?: string;
  posX?: number;
  posY?: number;
  isAvailableForDate?: boolean;
  sector?: { id: string; name: string } | null;
}

export const DEFAULT_FLOOR_LANDMARKS: FloorPlanLandmark[] = [
  { id: "stage-main", type: "STAGE", label: "ESCENARIO", x: 50, y: 11, w: 46, h: 13 },
  { id: "bar-main", type: "BAR", label: "BARRA", x: 86, y: 54, w: 18, h: 42 },
];

export function inferTableKind(
  table: Pick<FloorPlanTableItem, "label" | "zone" | "capacity">,
  savedKind?: "MESA" | "CAMAROTE"
): "MESA" | "CAMAROTE" {
  if (savedKind === "MESA" || savedKind === "CAMAROTE") return savedKind;
  const lower = `${table.label} ${table.zone || ""}`.toLowerCase();
  if (
    lower.includes("camarote") ||
    lower.includes("vip") ||
    lower.includes("box") ||
    lower.includes("lounge") ||
    lower.includes("privado") ||
    table.capacity >= 8
  ) {
    return "CAMAROTE";
  }
  return "MESA";
}

export function buildAutoTablePositions(
  tables: FloorPlanTableItem[]
): Record<string, FloorPlanTablePosition> {
  const result: Record<string, FloorPlanTablePosition> = {};
  const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(tables.length || 1))));
  const rows = Math.max(1, Math.ceil(tables.length / cols));

  tables.forEach((t, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = Math.round(14 + (col / Math.max(1, cols - 1)) * 54); // keep clear of right bar
    const y = Math.round(30 + (row / Math.max(1, rows - 1 || 1)) * 56); // keep clear of top stage
    result[t.id] = {
      x: Number.isFinite(x) ? Math.min(72, Math.max(12, x)) : 40,
      y: Number.isFinite(y) ? Math.min(88, Math.max(28, y)) : 52,
      kind: inferTableKind(t),
    };
  });
  return result;
}

export function normalizeFloorPlan(
  raw: Partial<VenueFloorPlan> | null | undefined,
  tables: FloorPlanTableItem[]
): VenueFloorPlan {
  const autoPositions = buildAutoTablePositions(tables);
  const landmarks: FloorPlanLandmark[] =
    Array.isArray(raw?.landmarks) && raw!.landmarks.length > 0
      ? raw!.landmarks
      : DEFAULT_FLOOR_LANDMARKS;

  const tablePositions: Record<string, FloorPlanTablePosition> = {};
  for (const t of tables) {
    const saved = raw?.tablePositions?.[t.id];
    if (saved && typeof saved.x === "number" && typeof saved.y === "number") {
      tablePositions[t.id] = {
        x: Math.min(94, Math.max(6, saved.x)),
        y: Math.min(94, Math.max(6, saved.y)),
        kind: inferTableKind(t, saved.kind),
      };
    } else {
      tablePositions[t.id] = autoPositions[t.id] || {
        x: 42,
        y: 52,
        kind: inferTableKind(t),
      };
    }
  }

  return { landmarks, tablePositions };
}

interface VenueFloorPlanMapProps {
  mode: "editor" | "picker";
  tables: FloorPlanTableItem[];
  floorPlan: VenueFloorPlan;
  onChangeFloorPlan?: (next: VenueFloorPlan) => void;
  selectedTableId?: string | null;
  onSelectTable?: (tableId: string | null) => void;
  venueName?: string;
}

export function VenueFloorPlanMap({
  mode,
  tables,
  floorPlan,
  onChangeFloorPlan,
  selectedTableId,
  onSelectTable,
  venueName,
}: VenueFloorPlanMapProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<
    | { kind: "LANDMARK"; id: string }
    | { kind: "TABLE"; id: string }
    | null
  >(null);
  const [selectedEditorItem, setSelectedEditorItem] = useState<
    | { kind: "LANDMARK"; id: string }
    | { kind: "TABLE"; id: string }
    | null
  >(null);
  const [filterKind, setFilterKind] = useState<"ALL" | "MESA" | "CAMAROTE">("ALL");

  const getRelativePercent = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 50, y: 50 };
    const x = Math.round(((clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((clientY - rect.top) / rect.height) * 100);
    return {
      x: Math.min(94, Math.max(6, x)),
      y: Math.min(94, Math.max(6, y)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== "editor" || !dragging || !onChangeFloorPlan) return;
    e.preventDefault();
    const { x, y } = getRelativePercent(e.clientX, e.clientY);

    if (dragging.kind === "LANDMARK") {
      onChangeFloorPlan({
        ...floorPlan,
        landmarks: floorPlan.landmarks.map((lm) =>
          lm.id === dragging.id ? { ...lm, x, y } : lm
        ),
      });
    } else {
      const prev = floorPlan.tablePositions[dragging.id];
      onChangeFloorPlan({
        ...floorPlan,
        tablePositions: {
          ...floorPlan.tablePositions,
          [dragging.id]: {
            x,
            y,
            kind: prev?.kind || "MESA",
          },
        },
      });
    }
  };

  const handlePointerUp = () => {
    if (dragging) setDragging(null);
  };

  const toggleTableKind = (tableId: string) => {
    if (mode !== "editor" || !onChangeFloorPlan) return;
    const prev = floorPlan.tablePositions[tableId] || { x: 50, y: 50, kind: "MESA" };
    onChangeFloorPlan({
      ...floorPlan,
      tablePositions: {
        ...floorPlan.tablePositions,
        [tableId]: {
          ...prev,
          kind: prev.kind === "CAMAROTE" ? "MESA" : "CAMAROTE",
        },
      },
    });
  };

  const addOptionalLandmark = (
    type: FloorPlanLandmark["type"],
    label: string,
    w: number,
    h: number
  ) => {
    if (mode !== "editor" || !onChangeFloorPlan) return;
    const newId = `${type.toLowerCase()}-${Date.now()}`;
    onChangeFloorPlan({
      ...floorPlan,
      landmarks: [
        ...floorPlan.landmarks,
        { id: newId, type, label, x: 50, y: 50, w, h },
      ],
    });
    setSelectedEditorItem({ kind: "LANDMARK", id: newId });
  };

  const removeLandmark = (id: string) => {
    if (mode !== "editor" || !onChangeFloorPlan) return;
    onChangeFloorPlan({
      ...floorPlan,
      landmarks: floorPlan.landmarks.filter((l) => l.id !== id),
    });
    setSelectedEditorItem(null);
  };

  const rotateLandmarkOrientation = (id: string) => {
    if (mode !== "editor" || !onChangeFloorPlan) return;
    onChangeFloorPlan({
      ...floorPlan,
      landmarks: floorPlan.landmarks.map((l) =>
        l.id === id ? { ...l, w: l.h, h: l.w } : l
      ),
    });
  };

  const getLandmarkStyle = (type: FloorPlanLandmark["type"]) => {
    switch (type) {
      case "STAGE":
        return {
          bg: "from-fuchsia-600/35 via-purple-600/30 to-indigo-600/30 border-fuchsia-400/60 text-fuchsia-100",
          Icon: Mic2,
        };
      case "BAR":
        return {
          bg: "from-amber-600/35 via-orange-600/25 to-amber-900/30 border-amber-400/60 text-amber-100",
          Icon: Wine,
        };
      case "DJ":
        return {
          bg: "from-cyan-600/35 to-blue-700/30 border-cyan-400/60 text-cyan-100",
          Icon: Disc3,
        };
      case "DANCEFLOOR":
        return {
          bg: "from-violet-600/20 to-fuchsia-600/20 border-violet-400/40 border-dashed text-violet-200",
          Icon: Sparkles,
        };
      case "ENTRANCE":
      default:
        return {
          bg: "from-emerald-600/30 to-teal-700/25 border-emerald-400/50 text-emerald-100",
          Icon: DoorOpen,
        };
    }
  };

  const availableTablesCount = tables.filter(
    (t) => t.isAvailableForDate !== false && t.tableStatus !== "BLOCKED"
  ).length;
  const camarotesCount = tables.filter(
    (t) => inferTableKind(t, floorPlan.tablePositions[t.id]?.kind) === "CAMAROTE"
  ).length;
  const mesasCount = tables.length - camarotesCount;

  const filteredTablesForList = tables.filter((t) => {
    if (filterKind === "ALL") return true;
    return inferTableKind(t, floorPlan.tablePositions[t.id]?.kind) === filterKind;
  });

  const selectedEditorTable =
    mode === "editor" && selectedEditorItem?.kind === "TABLE"
      ? tables.find((t) => t.id === selectedEditorItem.id) || null
      : null;

  const selectedEditorLandmark =
    mode === "editor" && selectedEditorItem?.kind === "LANDMARK"
      ? floorPlan.landmarks.find((l) => l.id === selectedEditorItem.id) || null
      : null;

  return (
    <div className="space-y-4">
      {/* Header / Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>
              {mode === "editor"
                ? "Mini Mapa Interactivo del Local"
                : `Mapa del Local${venueName ? ` · ${venueName}` : ""}`}
            </span>
          </h4>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {mode === "editor"
              ? "Arrastra el Escenario, la Barra y cada Mesa o Camarote para ubicarlos según tu local real."
              : "Toca una mesa o camarote disponible en el mapa para reservar tu ubicación exacta."}
          </p>
        </div>

        {mode === "editor" && onChangeFloorPlan && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => addOptionalLandmark("STAGE", "ESCENARIO", 42, 12)}
              className="px-2.5 py-1.5 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-500/35 text-[11px] font-bold text-fuchsia-200 flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" /> Escenario
            </button>
            <button
              type="button"
              onClick={() => addOptionalLandmark("BAR", "BARRA", 18, 36)}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[11px] font-bold text-amber-200 flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" /> Barra
            </button>
            <button
              type="button"
              onClick={() => addOptionalLandmark("DJ", "CABINA DJ", 22, 11)}
              className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-[11px] font-bold text-cyan-200 flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" /> Cabina DJ
            </button>
            <button
              type="button"
              onClick={() => addOptionalLandmark("DANCEFLOOR", "PISTA", 30, 22)}
              className="px-2.5 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/35 text-[11px] font-bold text-violet-200 flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" /> Pista
            </button>
            <button
              type="button"
              onClick={() => addOptionalLandmark("ENTRANCE", "ACCESO", 20, 9)}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-200 flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" /> Acceso
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeFloorPlan({
                  landmarks: DEFAULT_FLOOR_LANDMARKS,
                  tablePositions: buildAutoTablePositions(tables),
                })
              }
              className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-zinc-200 flex items-center gap-1 cursor-pointer transition"
            >
              <RotateCcw className="w-3 h-3" /> Auto-ordenar
            </button>
          </div>
        )}
      </div>

      {/* Interactive Architectural Canvas */}
      <div
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-3xl overflow-hidden border border-white/15 bg-[#090912] shadow-2xl select-none ${
          mode === "editor" ? "touch-none" : ""
        }`}
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 0%, rgba(168,85,247,0.16), transparent 55%), radial-gradient(circle at 90% 60%, rgba(245,158,11,0.12), transparent 50%), linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 100% 100%, 28px 28px, 28px 28px",
        }}
      >
        {/* Landmarks (Escenario, Barra, Cabina DJ, Pista, Acceso) */}
        {floorPlan.landmarks.map((lm) => {
          const { bg, Icon } = getLandmarkStyle(lm.type);
          const isSelected =
            mode === "editor" &&
            selectedEditorItem?.kind === "LANDMARK" &&
            selectedEditorItem.id === lm.id;

          return (
            <div
              key={lm.id}
              onPointerDown={(e) => {
                if (mode !== "editor") return;
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                setDragging({ kind: "LANDMARK", id: lm.id });
                setSelectedEditorItem({ kind: "LANDMARK", id: lm.id });
              }}
              style={{
                left: `${lm.x}%`,
                top: `${lm.y}%`,
                width: `${lm.w}%`,
                height: `${lm.h}%`,
                transform: "translate(-50%, -50%)",
              }}
              className={`absolute rounded-2xl bg-gradient-to-br border backdrop-blur-md flex flex-col items-center justify-center px-2 text-center shadow-lg transition-shadow ${bg} ${
                mode === "editor" ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"
              } ${isSelected ? "ring-2 ring-white shadow-fuchsia-500/30 z-20" : "z-10"}`}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-90 shrink-0" />
              <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest mt-0.5 leading-tight truncate max-w-full">
                {lm.label}
              </span>
            </div>
          );
        })}

        {/* Tables & Camarotes */}
        {tables.map((t) => {
          const pos = floorPlan.tablePositions[t.id] || { x: 45, y: 55, kind: inferTableKind(t) };
          const kind = inferTableKind(t, pos.kind);
          const isCamarote = kind === "CAMAROTE";
          const isReserved =
            mode === "picker" &&
            (t.isAvailableForDate === false ||
              t.tableStatus === "BLOCKED" ||
              t.tableStatus === "RESERVED" ||
              t.tableStatus === "OCCUPIED");
          const isSelected =
            mode === "picker"
              ? selectedTableId === t.id
              : selectedEditorItem?.kind === "TABLE" && selectedEditorItem.id === t.id;

          return (
            <button
              key={t.id}
              type="button"
              disabled={mode === "picker" && isReserved}
              onPointerDown={(e) => {
                if (mode !== "editor") return;
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                setDragging({ kind: "TABLE", id: t.id });
                setSelectedEditorItem({ kind: "TABLE", id: t.id });
              }}
              onClick={() => {
                if (mode === "picker" && onSelectTable && !isReserved) {
                  onSelectTable(selectedTableId === t.id ? null : t.id);
                }
              }}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                transform: "translate(-50%, -50%)",
              }}
              title={`${t.label} (${isCamarote ? "Camarote VIP" : "Mesa"} · ${t.capacity} pers.)${
                isReserved ? " — No disponible" : ""
              }`}
              className={`absolute z-20 flex flex-col items-center justify-center transition-all ${
                isCamarote
                  ? "min-w-[56px] sm:min-w-[68px] px-2 py-1.5 rounded-2xl"
                  : "min-w-[44px] sm:min-w-[52px] px-1.5 py-1.5 rounded-xl"
              } border text-center shadow-lg ${
                mode === "editor"
                  ? "cursor-grab active:cursor-grabbing"
                  : isReserved
                  ? "cursor-not-allowed opacity-45"
                  : "cursor-pointer hover:scale-110 active:scale-95"
              } ${
                isReserved
                  ? "bg-zinc-900/90 border-red-500/40 text-zinc-400"
                  : isSelected
                  ? "bg-gradient-to-br from-purple-500 via-fuchsia-500 to-amber-400 border-white text-white ring-2 ring-white/80 shadow-fuchsia-500/50 scale-110 z-30"
                  : isCamarote
                  ? "bg-gradient-to-br from-amber-500/30 to-yellow-600/20 border-amber-400/75 text-amber-100 hover:border-amber-300 shadow-amber-500/15"
                  : "bg-gradient-to-br from-emerald-500/25 to-cyan-600/20 border-emerald-400/65 text-emerald-100 hover:border-emerald-300 shadow-emerald-500/15"
              }`}
            >
              <div className="flex items-center gap-0.5">
                {isReserved ? (
                  <Lock className="w-2.5 h-2.5 text-red-400 shrink-0" />
                ) : isSelected ? (
                  <Check className="w-2.5 h-2.5 text-white shrink-0" />
                ) : isCamarote ? (
                  <Crown className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                ) : null}
                <span className="text-[9px] sm:text-[10px] font-black leading-none truncate max-w-[60px]">
                  {t.label.replace(/^Mesa\s+/i, "M").replace(/^Camarote\s+/i, "VIP ")}
                </span>
              </div>
              <span className="text-[8px] opacity-80 leading-none mt-0.5 flex items-center gap-0.5">
                <Users className="w-2 h-2" />
                {t.capacity}
              </span>
            </button>
          );
        })}

        {tables.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center z-10">
            <p className="text-xs text-zinc-400 bg-zinc-950/80 border border-white/10 px-4 py-2.5 rounded-2xl">
              Aún no hay mesas ni camarotes registrados en este establecimiento.
            </p>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 px-1">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-400" />
            Mesa ({mesasCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-500/40 border border-amber-400" />
            Camarote VIP ({camarotesCount})
          </span>
          {mode === "picker" && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-gradient-to-r from-purple-500 to-amber-400 border border-white" />
                Elegida
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-zinc-800 border border-red-500/50 opacity-60" />
                Ocupada
              </span>
            </>
          )}
        </div>
        {mode === "picker" && (
          <span className="text-emerald-300 font-bold">
            {availableTablesCount} de {tables.length} disponibles
          </span>
        )}
      </div>

      {/* Editor Inspector Bar */}
      {mode === "editor" && (selectedEditorTable || selectedEditorLandmark) && (
        <div className="p-3.5 rounded-2xl bg-zinc-900/90 border border-white/10 flex flex-wrap items-center justify-between gap-3">
          {selectedEditorTable && (
            <>
              <div className="flex items-center gap-2.5">
                <Move className="w-4 h-4 text-purple-400" />
                <div>
                  <p className="text-xs font-black text-white">
                    {selectedEditorTable.label} · {selectedEditorTable.capacity} personas
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Tipo actual:{" "}
                    <strong className="text-amber-300">
                      {inferTableKind(
                        selectedEditorTable,
                        floorPlan.tablePositions[selectedEditorTable.id]?.kind
                      ) === "CAMAROTE"
                        ? "Camarote VIP"
                        : "Mesa"}
                    </strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleTableKind(selectedEditorTable.id)}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Crown className="w-3.5 h-3.5" />
                Cambiar a{" "}
                {inferTableKind(
                  selectedEditorTable,
                  floorPlan.tablePositions[selectedEditorTable.id]?.kind
                ) === "CAMAROTE"
                  ? "Mesa"
                  : "Camarote VIP"}
              </button>
            </>
          )}

          {selectedEditorLandmark && (
            <>
              <div className="flex items-center gap-2.5">
                <Move className="w-4 h-4 text-fuchsia-400" />
                <div>
                  <p className="text-xs font-black text-white">
                    Sector: {selectedEditorLandmark.label}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Puedes arrastrarlo, rotar su orientación (vertical/horizontal) o quitarlo.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => rotateLandmarkOrientation(selectedEditorLandmark.id)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Rotar
                </button>
                <button
                  type="button"
                  onClick={() => removeLandmark(selectedEditorLandmark.id)}
                  className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Quitar
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Picker Quick-Select Cards (Mesas & Camarotes Disponibles) */}
      {mode === "picker" && tables.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-zinc-300">
              O selecciona directo de la lista:
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "ALL", label: "Todos" },
                  { id: "MESA", label: "Mesas" },
                  { id: "CAMAROTE", label: "Camarotes" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    filterKind === tab.id
                      ? "bg-purple-600 text-white"
                      : "bg-zinc-900 text-zinc-400 hover:text-white border border-white/10"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-0.5">
            {filteredTablesForList.map((t) => {
              const kind = inferTableKind(t, floorPlan.tablePositions[t.id]?.kind);
              const isCamarote = kind === "CAMAROTE";
              const isReserved =
                t.isAvailableForDate === false ||
                t.tableStatus === "BLOCKED" ||
                t.tableStatus === "RESERVED" ||
                t.tableStatus === "OCCUPIED";
              const isSelected = selectedTableId === t.id;

              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={isReserved}
                  onClick={() => onSelectTable?.(isSelected ? null : t.id)}
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between gap-1 ${
                    isReserved
                      ? "bg-zinc-900/40 border-zinc-800 text-zinc-500 opacity-50 cursor-not-allowed"
                      : isSelected
                      ? "bg-purple-600/25 border-purple-400 text-white shadow-md shadow-purple-500/20 cursor-pointer"
                      : isCamarote
                      ? "bg-amber-950/20 border-amber-500/30 hover:border-amber-400 text-amber-100 cursor-pointer"
                      : "bg-zinc-900/70 border-white/10 hover:border-emerald-400/60 text-white cursor-pointer"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black truncate">{t.label}</span>
                    {isCamarote && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-400 flex items-center gap-1">
                      <Users className="w-3 h-3" /> {t.capacity} pers.
                    </span>
                    <span
                      className={`font-bold ${
                        isReserved
                          ? "text-red-400"
                          : isSelected
                          ? "text-purple-300"
                          : "text-emerald-400"
                      }`}
                    >
                      {isReserved ? "Ocupada" : isSelected ? "Elegida" : "Libre"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
