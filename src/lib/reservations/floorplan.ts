export interface FloorPlanLandmark {
  id: string;
  type: "STAGE" | "BAR" | "DJ" | "ENTRANCE" | "DANCEFLOOR" | "VIP_ZONE" | "TERRACE";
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
  published?: boolean;
  publishedAt?: string | null;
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
  tables: FloorPlanTableItem[],
  existing?: Record<string, FloorPlanTablePosition>
): Record<string, FloorPlanTablePosition> {
  const result: Record<string, FloorPlanTablePosition> = {};
  const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(tables.length || 1))));
  const rows = Math.max(1, Math.ceil(tables.length / cols));

  tables.forEach((t, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = Math.round(14 + (col / Math.max(1, cols - 1)) * 54);
    const y = Math.round(30 + (row / Math.max(1, rows - 1 || 1)) * 56);
    result[t.id] = {
      x: Number.isFinite(x) ? Math.min(72, Math.max(12, x)) : 40,
      y: Number.isFinite(y) ? Math.min(88, Math.max(28, y)) : 52,
      kind: inferTableKind(t, existing?.[t.id]?.kind),
    };
  });
  return result;
}

export function normalizeFloorPlan(
  raw: Partial<VenueFloorPlan> | null | undefined,
  tables: FloorPlanTableItem[]
): VenueFloorPlan {
  const autoPositions = buildAutoTablePositions(tables, raw?.tablePositions);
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

  return {
    landmarks,
    tablePositions,
    published: raw?.published !== false,
    publishedAt: raw?.publishedAt || null,
  };
}
