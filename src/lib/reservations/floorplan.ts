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

const SOLID_LANDMARK_TYPES = new Set<FloorPlanLandmark["type"]>([
  "STAGE",
  "BAR",
  "DJ",
  "ENTRANCE",
]);

function isInsideSolidLandmark(
  x: number,
  y: number,
  landmarks: FloorPlanLandmark[],
  padX = 6,
  padY = 5
): boolean {
  for (const lm of landmarks) {
    const isAvoidableDancefloor = lm.type === "DANCEFLOOR" && lm.w <= 42 && lm.h <= 32;
    if (!SOLID_LANDMARK_TYPES.has(lm.type) && !isAvoidableDancefloor) continue;
    const halfW = lm.w / 2 + padX;
    const halfH = lm.h / 2 + padY;
    if (Math.abs(x - lm.x) < halfW && Math.abs(y - lm.y) < halfH) {
      return true;
    }
  }
  return false;
}

function getSafeAreaBounds(landmarks: FloorPlanLandmark[]) {
  let minX = 10;
  let maxX = 90;
  let minY = 23;
  let maxY = 88;

  for (const lm of landmarks) {
    if (lm.type === "STAGE" || lm.type === "DJ") {
      if (lm.y < 35) {
        minY = Math.max(minY, Math.min(40, lm.y + lm.h / 2 + 7));
      }
    }
    if (lm.type === "BAR") {
      if (lm.x > 65) {
        maxX = Math.min(maxX, Math.max(58, lm.x - lm.w / 2 - 7));
      } else if (lm.x < 35) {
        minX = Math.max(minX, Math.min(42, lm.x + lm.w / 2 + 7));
      }
    }
    if (lm.type === "ENTRANCE" && lm.y > 70) {
      maxY = Math.min(maxY, Math.max(70, lm.y - lm.h / 2 - 6));
    }
  }

  if (maxX - minX < 36) {
    minX = 10;
    maxX = 76;
  }
  if (maxY - minY < 32) {
    minY = 22;
    maxY = 86;
  }

  return { minX, maxX, minY, maxY };
}

function generateNonOverlappingSlots(
  count: number,
  landmarks: FloorPlanLandmark[]
): Array<{ x: number; y: number }> {
  const { minX, maxX, minY, maxY } = getSafeAreaBounds(landmarks);
  const cols: number =
    count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : count <= 20 ? 4 : count <= 35 ? 5 : 6;
  let rows = Math.max(1, Math.ceil(count / cols));

  // Si algunos slots caen sobre un landmark sólido (ej. barra o cabina), generamos filas extra
  const slots: Array<{ x: number; y: number }> = [];
  for (let attempt = 0; attempt < 3 && slots.length < count; attempt++) {
    slots.length = 0;
    const totalRows = rows + attempt * 2;
    for (let r = 0; r < totalRows; r++) {
      const y =
        totalRows === 1
          ? Math.round((minY + maxY) / 2)
          : Math.round(minY + (r / (totalRows - 1)) * (maxY - minY));
      for (let c = 0; c < cols; c++) {
        const x =
          cols === 1
            ? Math.round((minX + maxX) / 2)
            : Math.round(minX + (c / (cols - 1)) * (maxX - minX));
        if (!isInsideSolidLandmark(x, y, landmarks, 5, 4)) {
          slots.push({ x, y });
        }
      }
    }
  }

  // Fallback si hubiera demasiados landmarks bloqueando
  if (slots.length < count) {
    for (let r = 0; slots.length < count && r < 12; r++) {
      for (let c = 0; slots.length < count && c < cols; c++) {
        const x = Math.round(10 + (c / Math.max(1, cols - 1)) * 78);
        const y = Math.round(20 + (r / 11) * 70);
        if (!slots.some((s) => Math.abs(s.x - x) < 7 && Math.abs(s.y - y) < 6)) {
          slots.push({ x, y });
        }
      }
    }
  }

  return slots;
}

export function buildAutoTablePositions(
  tables: FloorPlanTableItem[],
  existing?: Record<string, FloorPlanTablePosition>,
  landmarks: FloorPlanLandmark[] = DEFAULT_FLOOR_LANDMARKS
): Record<string, FloorPlanTablePosition> {
  const result: Record<string, FloorPlanTablePosition> = {};
  if (tables.length === 0) return result;

  // Ordenar agrupando primero Camarotes VIP y luego Mesas para un plano ordenado
  const sorted = [...tables].sort((a, b) => {
    const ka = inferTableKind(a, existing?.[a.id]?.kind);
    const kb = inferTableKind(b, existing?.[b.id]?.kind);
    if (ka !== kb) return ka === "CAMAROTE" ? -1 : 1;
    return (a.number || 0) - (b.number || 0);
  });

  const slots = generateNonOverlappingSlots(sorted.length, landmarks);
  sorted.forEach((t, idx) => {
    const slot = slots[idx] || { x: 45, y: 55 };
    result[t.id] = {
      x: Math.min(94, Math.max(6, slot.x)),
      y: Math.min(94, Math.max(6, slot.y)),
      kind: inferTableKind(t, existing?.[t.id]?.kind),
    };
  });

  return result;
}

export function findFreeSlotPosition(
  existingPositions: Record<string, FloorPlanTablePosition>,
  landmarks: FloorPlanLandmark[]
): { x: number; y: number } {
  const occupied = Object.values(existingPositions);
  const candidates = generateNonOverlappingSlots(occupied.length + 6, landmarks);

  let best = candidates[0] || { x: 45, y: 55 };
  let bestMinDist = -1;

  for (const cand of candidates) {
    if (occupied.length === 0) return cand;
    let minDist = Infinity;
    for (const occ of occupied) {
      const dx = (cand.x - occ.x) * 1.1;
      const dy = (cand.y - occ.y) * 1.4;
      const d = Math.hypot(dx, dy);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      best = cand;
    }
  }
  return best;
}

function resolveCollidingPositions(
  tables: FloorPlanTableItem[],
  positions: Record<string, FloorPlanTablePosition>,
  landmarks: FloorPlanLandmark[]
): Record<string, FloorPlanTablePosition> {
  const count = tables.length;
  if (count <= 1) return positions;

  // Tolerancia proporcional según densidad para detectar nodos realmente encimados
  const minDx = count > 24 ? 11 : count > 14 ? 12.5 : 14;
  const minDy = count > 24 ? 7.5 : count > 14 ? 9 : 10.5;

  const collidingIds = new Set<string>();
  for (let i = 0; i < tables.length; i++) {
    const ti = tables[i];
    const pi = positions[ti.id];
    if (!pi) continue;
    if (isInsideSolidLandmark(pi.x, pi.y, landmarks, 4, 3)) {
      collidingIds.add(ti.id);
    }
    for (let j = i + 1; j < tables.length; j++) {
      const tj = tables[j];
      const pj = positions[tj.id];
      if (!pj) continue;
      if (Math.abs(pi.x - pj.x) < minDx && Math.abs(pi.y - pj.y) < minDy) {
        collidingIds.add(tj.id);
      }
    }
  }

  if (collidingIds.size === 0) return positions;

  // Si muchos nodos están encimados (>30%), redistribuimos uniformemente sin encimar
  if (collidingIds.size > Math.max(2, Math.floor(count * 0.3))) {
    return buildAutoTablePositions(tables, positions, landmarks);
  }

  // Si solo pocos nodos chocan, los reubicamos al slot libre más cercano disponible
  const resolved: Record<string, FloorPlanTablePosition> = { ...positions };
  for (const id of collidingIds) {
    const prev = resolved[id];
    const withoutSelf: Record<string, FloorPlanTablePosition> = { ...resolved };
    delete withoutSelf[id];
    const free = findFreeSlotPosition(withoutSelf, landmarks);
    resolved[id] = {
      ...prev,
      x: free.x,
      y: free.y,
    };
  }
  return resolved;
}

export function normalizeFloorPlan(
  raw: Partial<VenueFloorPlan> | null | undefined,
  tables: FloorPlanTableItem[]
): VenueFloorPlan {
  const landmarks: FloorPlanLandmark[] =
    Array.isArray(raw?.landmarks) && raw!.landmarks.length > 0
      ? raw!.landmarks
      : DEFAULT_FLOOR_LANDMARKS;

  const autoPositions = buildAutoTablePositions(tables, raw?.tablePositions, landmarks);

  const initialPositions: Record<string, FloorPlanTablePosition> = {};
  for (const t of tables) {
    const saved = raw?.tablePositions?.[t.id];
    if (saved && typeof saved.x === "number" && typeof saved.y === "number") {
      initialPositions[t.id] = {
        x: Math.min(94, Math.max(6, saved.x)),
        y: Math.min(94, Math.max(6, saved.y)),
        kind: inferTableKind(t, saved.kind),
      };
    } else {
      initialPositions[t.id] = autoPositions[t.id] || {
        x: 42,
        y: 52,
        kind: inferTableKind(t),
      };
    }
  }

  const tablePositions = resolveCollidingPositions(tables, initialPositions, landmarks);

  return {
    landmarks,
    tablePositions,
    published: raw?.published !== false,
    publishedAt: raw?.publishedAt || null,
  };
}
