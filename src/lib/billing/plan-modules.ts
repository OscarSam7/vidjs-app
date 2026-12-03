export type PlanCode = "PERSONAL" | "STARTER" | "PRO" | "ENTERPRISE";

export type ServiceModuleId =
  | "MUSIC"
  | "GASTRO"
  | "RESERVATIONS"
  | "EVENTS_ACCREDITATION"
  | "CONTEST"
  | "BEEPER"
  | "STAFF_CLUB";

export interface ServiceModuleDefinition {
  id: ServiceModuleId;
  name: string;
  shortName: string;
  emoji: string;
  tagline: string;
  monthlyPriceGs: number;
  accentColor: string;
  includes: string[];
  routePrefixes: string[];
}

export const SERVICE_MODULES: ServiceModuleDefinition[] = [
  {
    id: "MUSIC",
    name: "Música, DJ & Karaoke",
    shortName: "Música & DJ",
    emoji: "🎧",
    tagline: "Cabina DJ Bandeja A&B, Auto-Biblioteca, Karaoke KJ, Pedidos QR y TV Display.",
    monthlyPriceGs: 180000,
    accentColor: "#d946ef",
    includes: [
      "Cabina DJ (Bandeja A & B + Auto-Biblioteca)",
      "Cabina Karaoke KJ y Cola en Vivo",
      "Biblioteca Musical + Pedidos desde Mesa QR",
      "Pantalla TV / Display en tiempo real",
    ],
    routePrefixes: ["/dashboard/dj", "/dashboard/karaoke", "/dashboard/library"],
  },
  {
    id: "GASTRO",
    name: "Gastronomía & POS",
    shortName: "Gastronomía POS",
    emoji: "🍽️",
    tagline: "Menú Digital QR, Caja, Barra/Cocina (KDS), Mozos, Inventario y Pagos QR/PIX.",
    monthlyPriceGs: 220000,
    accentColor: "#10b981",
    includes: [
      "Menú Digital QR + Mesas y Sectores",
      "Caja POS, Pedidos e Historial",
      "Pantallas KDS de Barra y Cocina + App Mozos",
      "Inventario, Pagos QR/PIX y Reportes",
    ],
    routePrefixes: ["/dashboard/gastronomy"],
  },
  {
    id: "RESERVATIONS",
    name: "Reservas & Camarotes VIP",
    shortName: "Reservas VIP",
    emoji: "🍾",
    tagline: "Mini Mapa interactivo (Escenario/Barra), Cumpleaños, Decoraciones y Pagos.",
    monthlyPriceGs: 150000,
    accentColor: "#f59e0b",
    includes: [
      "Mini Mapa interactivo de Mesas y Camarotes",
      "Paquetes de Cumpleaños y Combos VIP",
      "Portal público /reservas con verificación",
      "Notificaciones directas por WhatsApp",
    ],
    routePrefixes: ["/dashboard/reservations"],
  },
  {
    id: "EVENTS_ACCREDITATION",
    name: "Eventos, Entradas QR & Acreditación",
    shortName: "Tickets & Acreditación",
    emoji: "🎟️",
    tagline: "Venta de entradas QR, Credenciales/Badges, Control de puertas y Reportes.",
    monthlyPriceGs: 250000,
    accentColor: "#8b5cf6",
    includes: [
      "Emisión y validación de Entradas QR",
      "Acreditación masiva, Badges y Organizaciones",
      "Control de puertas con escáner en vivo",
      "Auditoría y Reportes de ingreso real",
    ],
    routePrefixes: ["/dashboard/accreditation", "/dashboard/audit"],
  },
  {
    id: "CONTEST",
    name: "Concursos & Votación en Vivo",
    shortName: "Concursos",
    emoji: "🏆",
    tagline: "Certámenes de Karaoke/Talento, Inscripciones, Jurados y Súper Voto.",
    monthlyPriceGs: 140000,
    accentColor: "#eab308",
    includes: [
      "Gestión de etapas, galas e inscripciones",
      "Panel exclusivo de Jurados (/judge)",
      "Votación del público + Súper Voto x2",
      "Ranking en vivo en pantalla gigante",
    ],
    routePrefixes: ["/dashboard/contest"],
  },
  {
    id: "BEEPER",
    name: "Beeper / Turnero Digital (QSR)",
    shortName: "Beeper QSR",
    emoji: "📟",
    tagline: "Llamador digital de pedidos por QR sin hardware físico + Pantalla QSR.",
    monthlyPriceGs: 120000,
    accentColor: "#06b6d4",
    includes: [
      "Llamador digital por QR desde el celular",
      "Notificaciones Push instantáneas al cliente",
      "Pantalla de turnos listos (/qsr)",
      "Sin compra ni pérdida de beepers físicos",
    ],
    routePrefixes: ["/dashboard/qsr"],
  },
  {
    id: "STAFF_CLUB",
    name: "Gestión de Personal & Club VIP",
    shortName: "Staff & Club VIP",
    emoji: "👥",
    tagline: "Asistencia GPS del equipo, Roles, Club de Puntos VIP, Flash Deals y Branding.",
    monthlyPriceGs: 140000,
    accentColor: "#ec4899",
    includes: [
      "Asistencia de personal con validación GPS",
      "Equipo, Roles y permisos granulares",
      "Club de Puntos VIP y Flash Deals",
      "Personalización de Marca (White-Label)",
    ],
    routePrefixes: ["/dashboard/team", "/dashboard/club", "/dashboard/branding"],
  },
];

export const ALL_SERVICE_MODULE_IDS: ServiceModuleId[] = SERVICE_MODULES.map((m) => m.id);

export function normalizeServiceModules(raw: unknown): ServiceModuleId[] | null {
  if (!Array.isArray(raw)) return null;
  const validSet = new Set<string>(ALL_SERVICE_MODULE_IDS);
  const filtered = raw.filter(
    (item): item is ServiceModuleId => typeof item === "string" && validSet.has(item)
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : null;
}

export function calculateModularPricing(modules: ServiceModuleId[]) {
  const unique = Array.from(new Set(modules));
  const subtotalGs = unique.reduce((acc, id) => {
    const def = SERVICE_MODULES.find((m) => m.id === id);
    return acc + (def?.monthlyPriceGs || 0);
  }, 0);

  const count = unique.length;
  const discountPercent =
    count >= 6 ? 30 : count >= 3 ? 20 : count === 2 ? 10 : 0;
  const discountGs = Math.round((subtotalGs * discountPercent) / 100);
  const totalGs = Math.max(0, subtotalGs - discountGs);

  return {
    count,
    subtotalGs,
    discountPercent,
    discountGs,
    totalGs,
  };
}

export function getModuleForPath(pathname: string): ServiceModuleId | null {
  for (const mod of SERVICE_MODULES) {
    for (const prefix of mod.routePrefixes) {
      if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
        return mod.id;
      }
    }
  }
  return null;
}

export const PLAN_RANK: Record<PlanCode, number> = {
  PERSONAL: 1,
  STARTER: 2,
  PRO: 3,
  ENTERPRISE: 4,
};

export const PLAN_LABELS: Record<PlanCode, string> = {
  PERSONAL: "Personal",
  STARTER: "Starter",
  PRO: "Pro",
  ENTERPRISE: "Enterprise",
};

export function normalizePlanCode(code?: string | null): PlanCode {
  const upper = (code || "PRO").toUpperCase();
  if (upper === "PERSONAL" || upper === "STARTER" || upper === "PRO" || upper === "ENTERPRISE") {
    return upper;
  }
  return "PRO";
}

export function isPlanAtLeast(currentPlan: string | null | undefined, requiredPlan: PlanCode): boolean {
  const current = normalizePlanCode(currentPlan);
  return PLAN_RANK[current] >= PLAN_RANK[requiredPlan];
}

export function hasPathAccess(
  planCode: string | null | undefined,
  enabledModules: ServiceModuleId[] | null | undefined,
  pathname: string,
  role?: string | null
): boolean {
  if (role === "SUPER_ADMIN") return true;

  if (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/settings") ||
    pathname.startsWith("/dashboard/subscription") ||
    pathname.startsWith("/dashboard/tables") ||
    pathname.startsWith("/dashboard/events")
  ) {
    return true;
  }

  if (Array.isArray(enabledModules) && enabledModules.length > 0) {
    const requiredMod = getModuleForPath(pathname);
    if (!requiredMod) return true;
    return enabledModules.includes(requiredMod);
  }

  const rule = getRequiredPlanForPath(pathname);
  if (!rule) return true;
  return isPlanAtLeast(planCode, rule.requiredPlan);
}

export interface PlanModuleRule {
  prefix: string;
  requiredPlan: PlanCode;
  title: string;
}

export const PLAN_ROUTE_RULES: PlanModuleRule[] = [
  { prefix: "/dashboard/accreditation", requiredPlan: "ENTERPRISE", title: "Acreditación & Eventos" },
  { prefix: "/dashboard/audit", requiredPlan: "ENTERPRISE", title: "Auditoría & Registros" },
  { prefix: "/dashboard/gastronomy/bar", requiredPlan: "PRO", title: "Barra (KDS)" },
  { prefix: "/dashboard/gastronomy/kitchen", requiredPlan: "PRO", title: "Cocina (KDS)" },
  { prefix: "/dashboard/gastronomy/waiters", requiredPlan: "PRO", title: "App de Mozos" },
  { prefix: "/dashboard/gastronomy/payments", requiredPlan: "PRO", title: "Pagos Digitales QR/PIX" },
  { prefix: "/dashboard/gastronomy/inventory", requiredPlan: "PRO", title: "Control de Inventario" },
  { prefix: "/dashboard/gastronomy/invoicing", requiredPlan: "PRO", title: "Ventas Pendientes de Facturación" },
  { prefix: "/dashboard/gastronomy/reports", requiredPlan: "PRO", title: "Reportes Gastronómicos" },
  { prefix: "/dashboard/gastronomy", requiredPlan: "STARTER", title: "Gestión Gastronómica" },
  { prefix: "/dashboard/reservations", requiredPlan: "PRO", title: "Reservas & Camarotes VIP" },
  { prefix: "/dashboard/contest", requiredPlan: "PRO", title: "Concursos & Votaciones" },
  { prefix: "/dashboard/branding", requiredPlan: "PRO", title: "Marca & White-Label" },
  { prefix: "/dashboard/team", requiredPlan: "STARTER", title: "Equipo & Roles" },
  { prefix: "/dashboard/tables", requiredPlan: "STARTER", title: "Mesas & QR" },
  { prefix: "/dashboard/dj/pro", requiredPlan: "PERSONAL", title: "Cabina Audio Pro" },
  { prefix: "/dashboard/dj", requiredPlan: "PERSONAL", title: "Cabina DJ" },
  { prefix: "/dashboard/karaoke", requiredPlan: "PERSONAL", title: "Cabina Karaoke" },
  { prefix: "/dashboard/library", requiredPlan: "PERSONAL", title: "Biblioteca Musical" },
  { prefix: "/dashboard/events", requiredPlan: "PERSONAL", title: "Eventos & Noches" },
  { prefix: "/dashboard/settings", requiredPlan: "PERSONAL", title: "Configuración" },
  { prefix: "/dashboard/subscription", requiredPlan: "PERSONAL", title: "Suscripción & Plan" },
  { prefix: "/dashboard", requiredPlan: "PERSONAL", title: "Dashboard" },
];

export function getRequiredPlanForPath(pathname: string): PlanModuleRule | null {
  for (const rule of PLAN_ROUTE_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return rule;
    }
  }
  return null;
}

export const PLAN_GROUP_MATRIX: Array<{
  group: string;
  plans: Record<PlanCode, string>;
}> = [
  {
    group: "Dashboard",
    plans: { PERSONAL: "Incluido", STARTER: "Incluido", PRO: "Incluido", ENTERPRISE: "Incluido" },
  },
  {
    group: "Entretenimiento (DJ / KJ / Biblioteca / TV)",
    plans: { PERSONAL: "Incluido", STARTER: "Incluido", PRO: "Incluido", ENTERPRISE: "Incluido" },
  },
  {
    group: "Gestión Gastronómica",
    plans: { PERSONAL: "No incluido", STARTER: "Menú + Caja + Mesas", PRO: "Completa (+KDS, Mozos, Stock, ERP)", ENTERPRISE: "Completa Multi-Sede" },
  },
  {
    group: "Gestión del Local (Sedes, Equipo, Reservas VIP)",
    plans: { PERSONAL: "Solo Eventos", STARTER: "Sedes + Equipo", PRO: "Completa (+Reservas VIP)", ENTERPRISE: "Completa Multi-Sede" },
  },
  {
    group: "Análisis & Concursos",
    plans: { PERSONAL: "No incluido", STARTER: "Básico", PRO: "Analítica + Concursos", ENTERPRISE: "Completa (+Auditoría)" },
  },
  {
    group: "Personalización (Branding White-Label)",
    plans: { PERSONAL: "Ajustes básicos", STARTER: "Ajustes básicos", PRO: "White-Label Pro", ENTERPRISE: "White-Label Elite" },
  },
  {
    group: "Acreditación & Eventos Masivos",
    plans: { PERSONAL: "No incluido", STARTER: "No incluido", PRO: "No incluido", ENTERPRISE: "Incluido Completo" },
  },
];
