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
  Minus,
  Armchair,
  Wand2,
  Sun,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from "lucide-react";

import {
  DEFAULT_FLOOR_LANDMARKS,
  inferTableKind,
  buildAutoTablePositions,
  findFreeSlotPosition,
  normalizeFloorPlan,
  type FloorPlanLandmark,
  type FloorPlanTablePosition,
  type VenueFloorPlan,
  type FloorPlanTableItem,
} from "@/lib/reservations/floorplan";

export {
  DEFAULT_FLOOR_LANDMARKS,
  inferTableKind,
  buildAutoTablePositions,
  normalizeFloorPlan,
  type FloorPlanLandmark,
  type FloorPlanTablePosition,
  type VenueFloorPlan,
  type FloorPlanTableItem,
};

const SECTOR_ZONE_OPTIONS = [
  { value: "MAIN", label: "Salón Principal" },
  { value: "VIP", label: "Zona VIP / Camarotes" },
  { value: "STAGE", label: "Frente al Escenario" },
  { value: "DJ", label: "Cerca Cabina DJ" },
  { value: "BAR", label: "Zona Barra" },
  { value: "TERRACE", label: "Terraza / Aire Libre" },
];

interface VenueFloorPlanMapProps {
  mode: "editor" | "picker";
  tables: FloorPlanTableItem[];
  floorPlan: VenueFloorPlan;
  onChangeFloorPlan?: (next: VenueFloorPlan) => void;
  onChangeTables?: (nextTables: FloorPlanTableItem[], deletedId?: string) => void;
  selectedTableId?: string | null;
  onSelectTable?: (tableId: string | null) => void;
  venueName?: string;
}

export function VenueFloorPlanMap({
  mode,
  tables,
  floorPlan,
  onChangeFloorPlan,
  onChangeTables,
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
  const [canvasZoom, setCanvasZoom] = useState<number>(100);
  const [sizeMode, setSizeMode] = useState<"auto" | "compact" | "expanded">("auto");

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
    const nextKind: "MESA" | "CAMAROTE" = prev.kind === "CAMAROTE" ? "MESA" : "CAMAROTE";
    onChangeFloorPlan({
      ...floorPlan,
      tablePositions: {
        ...floorPlan.tablePositions,
        [tableId]: {
          ...prev,
          kind: nextKind,
        },
      },
    });
    if (onChangeTables) {
      onChangeTables(
        tables.map((t) =>
          t.id === tableId
            ? {
                ...t,
                zone: nextKind === "CAMAROTE" ? "VIP" : t.zone === "VIP" ? "MAIN" : t.zone,
              }
            : t
        )
      );
    }
  };

  const updateTableFields = (
    tableId: string,
    patch: Partial<Pick<FloorPlanTableItem, "label" | "capacity" | "zone">>
  ) => {
    if (mode !== "editor" || !onChangeTables) return;
    onChangeTables(
      tables.map((t) => (t.id === tableId ? { ...t, ...patch } : t))
    );
  };

  const addNewTableOrCamarote = (kind: "MESA" | "CAMAROTE") => {
    if (mode !== "editor" || !onChangeFloorPlan || !onChangeTables) return;
    if (tables.length >= 89) return;

    const existingNums = new Set(tables.map((t) => t.number));
    let nextNum = 1;
    while (existingNums.has(nextNum) && nextNum < 89) nextNum++;

    const countOfKind = tables.filter(
      (t) => inferTableKind(t, floorPlan.tablePositions[t.id]?.kind) === kind
    ).length;

    const id = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultLabel =
      kind === "CAMAROTE" ? `Camarote VIP ${countOfKind + 1}` : `Mesa ${countOfKind + 1}`;
    const defaultCapacity = kind === "CAMAROTE" ? 8 : 4;

    const newItem: FloorPlanTableItem = {
      id,
      number: nextNum,
      label: defaultLabel,
      capacity: defaultCapacity,
      zone: kind === "CAMAROTE" ? "VIP" : "MAIN",
      tableStatus: "AVAILABLE",
    };

    // Elegir el primer slot libre sin encimar sobre sectores ni mesas existentes
    const slot = findFreeSlotPosition(floorPlan.tablePositions, floorPlan.landmarks);

    const nextTables = [...tables, newItem];
    onChangeTables(nextTables);
    onChangeFloorPlan({
      ...floorPlan,
      tablePositions: {
        ...floorPlan.tablePositions,
        [id]: {
          x: slot.x,
          y: slot.y,
          kind,
        },
      },
    });
    setSelectedEditorItem({ kind: "TABLE", id });
  };

  const removeTableOrCamarote = (tableId: string) => {
    if (mode !== "editor" || !onChangeTables || !onChangeFloorPlan) return;
    const nextPositions = { ...floorPlan.tablePositions };
    delete nextPositions[tableId];
    onChangeTables(
      tables.filter((t) => t.id !== tableId),
      tableId
    );
    onChangeFloorPlan({
      ...floorPlan,
      tablePositions: nextPositions,
    });
    if (selectedEditorItem?.kind === "TABLE" && selectedEditorItem.id === tableId) {
      setSelectedEditorItem(null);
    }
  };

  const generateStarterLayout = () => {
    if (mode !== "editor" || !onChangeFloorPlan || !onChangeTables) return;
    const starterLandmarks: FloorPlanLandmark[] = [
      { id: "stage-main", type: "STAGE", label: "ESCENARIO", x: 50, y: 11, w: 46, h: 13 },
      { id: "dance-main", type: "DANCEFLOOR", label: "PISTA CENTRAL", x: 46, y: 36, w: 34, h: 18 },
      { id: "bar-main", type: "BAR", label: "BARRA", x: 87, y: 52, w: 16, h: 46 },
      { id: "dj-main", type: "DJ", label: "CABINA DJ", x: 16, y: 13, w: 18, h: 10 },
      { id: "entry-main", type: "ENTRANCE", label: "ACCESO", x: 50, y: 94, w: 22, h: 8 },
    ];

    if (tables.length > 0) {
      onChangeFloorPlan({
        ...floorPlan,
        landmarks: starterLandmarks,
        tablePositions: buildAutoTablePositions(
          tables,
          floorPlan.tablePositions,
          starterLandmarks
        ),
      });
      return;
    }

    const now = Date.now();
    const starterItems: Array<{ item: FloorPlanTableItem; x: number; y: number; kind: "MESA" | "CAMAROTE" }> = [
      {
        item: { id: `tmp_${now}_c1`, number: 1, label: "Camarote VIP 1", capacity: 10, zone: "VIP" },
        x: 16,
        y: 34,
        kind: "CAMAROTE",
      },
      {
        item: { id: `tmp_${now}_c2`, number: 2, label: "Camarote VIP 2", capacity: 10, zone: "VIP" },
        x: 16,
        y: 54,
        kind: "CAMAROTE",
      },
      {
        item: { id: `tmp_${now}_c3`, number: 3, label: "Camarote VIP 3", capacity: 8, zone: "VIP" },
        x: 16,
        y: 74,
        kind: "CAMAROTE",
      },
      {
        item: { id: `tmp_${now}_m1`, number: 4, label: "Mesa 1", capacity: 4, zone: "MAIN" },
        x: 36,
        y: 58,
        kind: "MESA",
      },
      {
        item: { id: `tmp_${now}_m2`, number: 5, label: "Mesa 2", capacity: 4, zone: "MAIN" },
        x: 54,
        y: 58,
        kind: "MESA",
      },
      {
        item: { id: `tmp_${now}_m3`, number: 6, label: "Mesa 3", capacity: 6, zone: "MAIN" },
        x: 70,
        y: 58,
        kind: "MESA",
      },
      {
        item: { id: `tmp_${now}_m4`, number: 7, label: "Mesa 4", capacity: 4, zone: "MAIN" },
        x: 36,
        y: 76,
        kind: "MESA",
      },
      {
        item: { id: `tmp_${now}_m5`, number: 8, label: "Mesa 5", capacity: 4, zone: "MAIN" },
        x: 54,
        y: 76,
        kind: "MESA",
      },
      {
        item: { id: `tmp_${now}_m6`, number: 9, label: "Mesa 6", capacity: 6, zone: "MAIN" },
        x: 70,
        y: 76,
        kind: "MESA",
      },
    ];

    const positions: Record<string, FloorPlanTablePosition> = {};
    for (const s of starterItems) {
      positions[s.item.id] = { x: s.x, y: s.y, kind: s.kind };
    }

    onChangeTables(starterItems.map((s) => s.item));
    onChangeFloorPlan({
      ...floorPlan,
      landmarks: starterLandmarks,
      tablePositions: positions,
    });
    setSelectedEditorItem({ kind: "TABLE", id: starterItems[0].item.id });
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

  const updateLandmark = (id: string, patch: Partial<FloorPlanLandmark>) => {
    if (mode !== "editor" || !onChangeFloorPlan) return;
    onChangeFloorPlan({
      ...floorPlan,
      landmarks: floorPlan.landmarks.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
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
          bg: "from-fuchsia-600/40 via-purple-600/35 to-indigo-600/35 border-fuchsia-400/70 text-fuchsia-100",
          Icon: Mic2,
        };
      case "BAR":
        return {
          bg: "from-amber-600/40 via-orange-600/30 to-amber-900/35 border-amber-400/70 text-amber-100",
          Icon: Wine,
        };
      case "DJ":
        return {
          bg: "from-cyan-600/40 to-blue-700/35 border-cyan-400/70 text-cyan-100",
          Icon: Disc3,
        };
      case "DANCEFLOOR":
        return {
          bg: "from-violet-600/25 to-fuchsia-600/25 border-violet-400/50 border-dashed text-violet-200",
          Icon: Sparkles,
        };
      case "VIP_ZONE":
        return {
          bg: "from-yellow-500/30 via-amber-500/25 to-yellow-800/30 border-yellow-400/65 text-yellow-100",
          Icon: Crown,
        };
      case "TERRACE":
        return {
          bg: "from-sky-500/30 to-teal-600/25 border-sky-400/60 text-sky-100",
          Icon: Sun,
        };
      case "ENTRANCE":
      default:
        return {
          bg: "from-emerald-600/35 to-teal-700/30 border-emerald-400/60 text-emerald-100",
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
  const totalSeats = tables.reduce((acc, t) => acc + (Number(t.capacity) || 0), 0);
  const isDenseCanvas = tables.length >= 16;

  // Contracción o expansión dinámica según cantidad de mesas/camarotes
  const autoHeightPx =
    tables.length <= 6
      ? 350
      : tables.length <= 14
      ? 440
      : tables.length <= 24
      ? 540
      : tables.length <= 36
      ? 650
      : tables.length <= 52
      ? 760
      : 880;
  const adjustedHeightPx =
    sizeMode === "compact"
      ? Math.max(300, autoHeightPx - 120)
      : sizeMode === "expanded"
      ? autoHeightPx + 180
      : autoHeightPx;
  const canvasHeightPx = Math.round(adjustedHeightPx * (canvasZoom / 100));
  const minCanvasWidthPx =
    canvasZoom > 100 || isDenseCanvas
      ? Math.round((isDenseCanvas ? 660 : 560) * (canvasZoom / 100))
      : undefined;

  const formatNodeLabel = (raw: string) => {
    const cleaned = raw
      .replace(/^Mesa\s+/i, "M")
      .replace(/^Camarote\s+(VIP\s+)?/i, "VIP ");
    if (!isDenseCanvas) return cleaned;
    const withoutParen = cleaned.replace(/\s*\([^)]*\)\s*/g, "").trim();
    return withoutParen || cleaned;
  };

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
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>
                {mode === "editor"
                  ? "Diseñador del Mini Mapa del Local"
                  : `Mapa del Local${venueName ? ` · ${venueName}` : ""}`}
              </span>
            </h4>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {mode === "editor"
                ? "Diseña desde cero los sectores, agrega Mesas o Camarotes VIP, edita las sillas de cada ubicación y publica para tus clientes."
                : "Toca una mesa o camarote disponible en el mapa para reservar tu ubicación exacta."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            {mode === "editor" && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-800/70 border border-slate-700 text-slate-200">
                {mesasCount} Mesas · {camarotesCount} Camarotes · {totalSeats} lugares
              </span>
            )}
            <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-900/75 border border-white/10 text-slate-200">
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => Math.max(85, z - 15))}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                title="Alejar / contraer mapa"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom(100)}
                className="px-1.5 text-[10px] font-black text-slate-200 hover:text-white cursor-pointer"
                title="Restablecer escala 100%"
              >
                {canvasZoom}%
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => Math.min(175, z + 20))}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                title="Acercar / expandir mapa"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-3.5 bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() =>
                  setSizeMode((prev) =>
                    prev === "auto" ? "expanded" : prev === "expanded" ? "compact" : "auto"
                  )
                }
                className="px-2.5 py-0.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer shadow-sm"
                title="Alternar tamaño del plano (Auto / Expandido / Compacto)"
              >
                {sizeMode === "expanded" ? (
                  <>
                    <Minimize2 className="w-3 h-3" />
                    <span>Contraer</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3" />
                    <span>{sizeMode === "compact" ? "Auto" : "Expandir"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {mode === "editor" && onChangeFloorPlan && (
          <div className="flex flex-col gap-2 p-3 rounded-2xl bg-slate-900/70 border border-white/10">
            {/* Fila 1: Sectores arquitectónicos */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
                Sectores:
              </span>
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
                onClick={() => addOptionalLandmark("VIP_ZONE", "SECTOR VIP", 26, 26)}
                className="px-2.5 py-1.5 rounded-xl bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-500/35 text-[11px] font-bold text-yellow-200 flex items-center gap-1 cursor-pointer transition"
              >
                <Plus className="w-3 h-3" /> Sector VIP
              </button>
              <button
                type="button"
                onClick={() => addOptionalLandmark("TERRACE", "TERRAZA", 26, 18)}
                className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-[11px] font-bold text-sky-200 flex items-center gap-1 cursor-pointer transition"
              >
                <Plus className="w-3 h-3" /> Terraza
              </button>
              <button
                type="button"
                onClick={() => addOptionalLandmark("ENTRANCE", "ACCESO", 20, 9)}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-200 flex items-center gap-1 cursor-pointer transition"
              >
                <Plus className="w-3 h-3" /> Acceso
              </button>
            </div>

            {/* Fila 2: Agregar Mesas / Camarotes + Plantilla */}
            {onChangeTables && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
                    Ubicaciones:
                  </span>
                  <button
                    type="button"
                    onClick={() => addNewTableOrCamarote("MESA")}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-sm transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <Armchair className="w-3.5 h-3.5" />
                    Agregar Mesa
                  </button>
                  <button
                    type="button"
                    onClick={() => addNewTableOrCamarote("CAMAROTE")}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-sm transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <Crown className="w-3.5 h-3.5" />
                    Agregar Camarote VIP
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (tables.length === 0) {
                        generateStarterLayout();
                      } else {
                        onChangeFloorPlan({
                          ...floorPlan,
                          tablePositions: buildAutoTablePositions(
                            tables,
                            floorPlan.tablePositions,
                            floorPlan.landmarks
                          ),
                        });
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-purple-600/25 hover:bg-purple-600/35 border border-purple-400/50 text-[11px] font-bold text-purple-200 flex items-center gap-1.5 cursor-pointer transition"
                    title={
                      tables.length === 0
                        ? "Crea un diseño base con Escenario, Barra, Pista, 6 Mesas y 3 Camarotes VIP"
                        : "Reorganiza automáticamente todas las ubicaciones sin encimarlas"
                    }
                  >
                    <Wand2 className="w-3 h-3" />
                    {tables.length === 0 ? "Diseño Inicial Rápido" : "Auto-ordenar sin encimar"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFloorPlan({
                        ...floorPlan,
                        landmarks: DEFAULT_FLOOR_LANDMARKS,
                        tablePositions: buildAutoTablePositions(
                          tables,
                          floorPlan.tablePositions,
                          DEFAULT_FLOOR_LANDMARKS
                        ),
                      })
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-zinc-200 flex items-center gap-1 cursor-pointer transition"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Sectores
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Architectural Canvas (expands/contracts by table count & supports zoom) */}
      <div className="w-full overflow-x-auto rounded-3xl border border-white/15 shadow-2xl">
        <div
          ref={canvasRef}
          data-surface="dark"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onClick={() => {
            if (mode === "editor") setSelectedEditorItem(null);
          }}
          className={`floorplan-dark-canvas relative w-full bg-[#090912] select-none transition-[height] duration-300 ${
            mode === "editor" ? "touch-none" : ""
          }`}
          style={{
            height: `${canvasHeightPx}px`,
            minWidth: minCanvasWidthPx ? `${minCanvasWidthPx}px` : undefined,
            backgroundImage:
              "radial-gradient(circle at 50% 0%, rgba(168,85,247,0.18), transparent 55%), radial-gradient(circle at 90% 60%, rgba(245,158,11,0.14), transparent 50%), linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 100% 100%, 28px 28px, 28px 28px",
          }}
        >
        {/* Landmarks (Escenario, Barra, Cabina DJ, Pista, Sector VIP, Terraza, Acceso) */}
        {floorPlan.landmarks.map((lm) => {
          const { bg, Icon } = getLandmarkStyle(lm.type);
          const isSelected =
            mode === "editor" &&
            selectedEditorItem?.kind === "LANDMARK" &&
            selectedEditorItem.id === lm.id;

          return (
            <div
              key={lm.id}
              onClick={(e) => e.stopPropagation()}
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
              className={`floorplan-landmark absolute rounded-2xl bg-gradient-to-br border backdrop-blur-md flex flex-col items-center justify-center px-2 text-center shadow-lg transition-shadow ${bg} ${
                mode === "editor" ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"
              } ${isSelected ? "ring-2 ring-white shadow-fuchsia-500/40 z-20" : "z-10"}`}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-95 shrink-0" />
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
              onClick={(e) => {
                e.stopPropagation();
                if (mode === "picker" && onSelectTable && !isReserved) {
                  onSelectTable(selectedTableId === t.id ? null : t.id);
                } else if (mode === "editor") {
                  setSelectedEditorItem({ kind: "TABLE", id: t.id });
                }
              }}
              onPointerDown={(e) => {
                if (mode !== "editor") return;
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                setDragging({ kind: "TABLE", id: t.id });
                setSelectedEditorItem({ kind: "TABLE", id: t.id });
              }}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                transform: "translate(-50%, -50%)",
              }}
              title={`${t.label} (${isCamarote ? "Camarote VIP" : "Mesa"} · ${t.capacity} pers.)${
                isReserved ? " — No disponible" : ""
              }`}
              className={`floorplan-table-node absolute z-20 flex flex-col items-center justify-center transition-all ${
                isDenseCanvas
                  ? isCamarote
                    ? "min-w-[50px] sm:min-w-[60px] px-1.5 py-1 rounded-xl"
                    : "min-w-[40px] sm:min-w-[46px] px-1.5 py-1 rounded-xl"
                  : isCamarote
                  ? "min-w-[60px] sm:min-w-[74px] px-2 py-1.5 rounded-2xl"
                  : "min-w-[46px] sm:min-w-[56px] px-1.5 py-1.5 rounded-xl"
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
                  ? "bg-gradient-to-br from-amber-500/35 to-yellow-600/25 border-amber-400/80 text-amber-100 hover:border-amber-300 shadow-amber-500/15"
                  : "bg-gradient-to-br from-emerald-500/30 to-cyan-600/25 border-emerald-400/75 text-emerald-100 hover:border-emerald-300 shadow-emerald-500/15"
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
                <span className="text-[9px] sm:text-[10px] font-black leading-none truncate max-w-[64px]">
                  {formatNodeLabel(t.label)}
                </span>
              </div>
              <span className="text-[8px] opacity-90 leading-none mt-0.5 flex items-center gap-0.5">
                <Users className="w-2 h-2" />
                {t.capacity}
              </span>
            </button>
          );
        })}

        {tables.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center z-10 pointer-events-none">
            <div className="floorplan-empty-pill max-w-sm bg-zinc-950/90 border border-white/15 px-5 py-3.5 rounded-2xl shadow-xl space-y-1">
              <p className="text-xs font-bold text-white">
                {mode === "editor"
                  ? "Empieza a diseñar tu mapa de mesas y camarotes"
                  : "Aún no hay mesas ni camarotes disponibles en el mapa."}
              </p>
              {mode === "editor" && (
                <p className="text-[11px] text-zinc-300">
                  Usa <strong className="text-emerald-300">+ Agregar Mesa</strong>,{" "}
                  <strong className="text-amber-300">+ Agregar Camarote VIP</strong> o{" "}
                  <strong className="text-purple-300">Diseño Inicial Rápido</strong> arriba.
                </p>
              )}
            </div>
          </div>
        )}
        </div>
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

      {/* Editor Inspector Bar: Mesa/Camarote OR Sector */}
      {mode === "editor" && (selectedEditorTable || selectedEditorLandmark) && (
        <div className="p-4 rounded-2xl bg-slate-900/95 border border-purple-500/35 space-y-3 shadow-lg">
          {selectedEditorTable && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <Move className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-black text-white">
                    Editando ubicación seleccionada
                  </span>
                </div>
                <div className="flex items-center gap-2">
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
                  {onChangeTables && (
                    <button
                      type="button"
                      onClick={() => removeTableOrCamarote(selectedEditorTable.id)}
                      className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Eliminar
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Etiqueta / Nombre */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Nombre / Etiqueta
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={selectedEditorTable.label}
                    onChange={(e) =>
                      updateTableFields(selectedEditorTable.id, { label: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold focus:outline-none focus:border-purple-400"
                    placeholder="Ej: Mesa 1 o Camarote Oro"
                  />
                </div>

                {/* Sillas / Capacidad */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    {inferTableKind(
                      selectedEditorTable,
                      floorPlan.tablePositions[selectedEditorTable.id]?.kind
                    ) === "CAMAROTE"
                      ? "Capacidad del Camarote (pers.)"
                      : "Cantidad de Sillas (pers.)"}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateTableFields(selectedEditorTable.id, {
                          capacity: Math.max(1, (selectedEditorTable.capacity || 1) - 1),
                        })
                      }
                      className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={selectedEditorTable.capacity}
                      onChange={(e) => {
                        const parsed = Math.min(50, Math.max(1, Number(e.target.value) || 1));
                        updateTableFields(selectedEditorTable.id, { capacity: parsed });
                      }}
                      className="w-full px-2 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-center text-xs font-black focus:outline-none focus:border-purple-400"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateTableFields(selectedEditorTable.id, {
                          capacity: Math.min(50, (selectedEditorTable.capacity || 1) + 1),
                        })
                      }
                      className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Sector / Zona */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Sector / Zona del Local
                  </label>
                  <select
                    value={selectedEditorTable.zone || "MAIN"}
                    onChange={(e) =>
                      updateTableFields(selectedEditorTable.id, { zone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-purple-400"
                  >
                    {SECTOR_ZONE_OPTIONS.map((z) => (
                      <option key={z.value} value={z.value}>
                        {z.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {selectedEditorLandmark && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <Move className="w-4 h-4 text-fuchsia-400" />
                  <span className="text-xs font-black text-white">
                    Editando Sector: {selectedEditorLandmark.label}
                  </span>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Nombre del Sector
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={selectedEditorLandmark.label}
                    onChange={(e) =>
                      updateLandmark(selectedEditorLandmark.id, { label: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold uppercase focus:outline-none focus:border-fuchsia-400"
                    placeholder="Ej: ESCENARIO VIP"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Ancho ({selectedEditorLandmark.w}%)
                  </label>
                  <input
                    type="range"
                    min={8}
                    max={90}
                    value={selectedEditorLandmark.w}
                    onChange={(e) =>
                      updateLandmark(selectedEditorLandmark.id, { w: Number(e.target.value) })
                    }
                    className="w-full accent-fuchsia-500 mt-2"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Alto ({selectedEditorLandmark.h}%)
                  </label>
                  <input
                    type="range"
                    min={6}
                    max={80}
                    value={selectedEditorLandmark.h}
                    onChange={(e) =>
                      updateLandmark(selectedEditorLandmark.id, { h: Number(e.target.value) })
                    }
                    className="w-full accent-fuchsia-500 mt-2"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Editor Quick Table/Camarote Capacity Manager List */}
      {mode === "editor" && tables.length > 0 && onChangeTables && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-200">
              Ajuste rápido de sillas y capacidad ({tables.length} ubicaciones):
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "ALL", label: "Todos" },
                  { id: "MESA", label: `Mesas (${mesasCount})` },
                  { id: "CAMAROTE", label: `Camarotes (${camarotesCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    filterKind === tab.id
                      ? "bg-purple-600 text-white"
                      : "bg-slate-900 text-slate-400 hover:text-white border border-white/10"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-0.5">
            {filteredTablesForList.map((t) => {
              const kind = inferTableKind(t, floorPlan.tablePositions[t.id]?.kind);
              const isCamarote = kind === "CAMAROTE";
              const isFocused =
                selectedEditorItem?.kind === "TABLE" && selectedEditorItem.id === t.id;

              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedEditorItem({ kind: "TABLE", id: t.id })}
                  className={`p-2.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                    isFocused
                      ? "bg-purple-600/20 border-purple-400"
                      : isCamarote
                      ? "bg-amber-950/20 border-amber-500/30 hover:border-amber-400"
                      : "bg-slate-900/75 border-white/10 hover:border-emerald-400/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {isCamarote ? (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <Armchair className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                      <input
                        type="text"
                        maxLength={40}
                        value={t.label}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateTableFields(t.id, { label: e.target.value })}
                        className="w-full bg-transparent text-xs font-black text-white focus:outline-none focus:underline truncate"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {isCamarote ? "Camarote VIP" : "Mesa"} · Sector {t.zone || "MAIN"}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateTableFields(t.id, {
                          capacity: Math.max(1, (t.capacity || 1) - 1),
                        })
                      }
                      className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center cursor-pointer"
                      title="Restar 1 silla/lugar"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span
                      className="min-w-[34px] text-center text-[11px] font-black text-white"
                      title="Sillas / personas"
                    >
                      {t.capacity}p
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTableFields(t.id, {
                          capacity: Math.min(50, (t.capacity || 1) + 1),
                        })
                      }
                      className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center cursor-pointer"
                      title="Sumar 1 silla/lugar"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTableOrCamarote(t.id)}
                      className="w-6 h-6 rounded-lg bg-red-500/15 hover:bg-red-500/30 border border-red-500/30 text-red-300 flex items-center justify-center cursor-pointer ml-0.5"
                      title="Eliminar"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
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
