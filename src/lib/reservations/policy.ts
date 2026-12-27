export type ReservationMode = "BOTH" | "FREE_ONLY" | "PAID_ONLY" | "WALK_IN_ONLY";

export interface VenueReservationPolicy {
  reservationMode: ReservationMode;
  freeReservationMaxGuests: number;
  freeReservationNote: string;
  walkInNotice: string;
}

export const DEFAULT_RESERVATION_POLICY: VenueReservationPolicy = {
  reservationMode: "BOTH",
  freeReservationMaxGuests: 6,
  freeReservationNote:
    "Reserva anticipada gratuita sin seña previa. Presentate dentro del horario de tolerancia para conservar tu mesa.",
  walkInNotice:
    "Este local atiende solamente por orden de llegada (sin reservas anticipadas). ¡Te esperamos directo en puerta!",
};

const VALID_MODES: ReservationMode[] = ["BOTH", "FREE_ONLY", "PAID_ONLY", "WALK_IN_ONLY"];

export function normalizeReservationPolicy(raw: unknown): VenueReservationPolicy {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const modeRaw = typeof src.reservationMode === "string" ? src.reservationMode.toUpperCase() : "";
  const reservationMode: ReservationMode = VALID_MODES.includes(modeRaw as ReservationMode)
    ? (modeRaw as ReservationMode)
    : DEFAULT_RESERVATION_POLICY.reservationMode;

  const parsedGuests = Number(src.freeReservationMaxGuests);
  const freeReservationMaxGuests =
    Number.isFinite(parsedGuests) && parsedGuests >= 1 && parsedGuests <= 50
      ? Math.round(parsedGuests)
      : DEFAULT_RESERVATION_POLICY.freeReservationMaxGuests;

  const freeReservationNote =
    typeof src.freeReservationNote === "string" && src.freeReservationNote.trim().length > 0
      ? src.freeReservationNote.trim().slice(0, 240)
      : DEFAULT_RESERVATION_POLICY.freeReservationNote;

  const walkInNotice =
    typeof src.walkInNotice === "string" && src.walkInNotice.trim().length > 0
      ? src.walkInNotice.trim().slice(0, 240)
      : DEFAULT_RESERVATION_POLICY.walkInNotice;

  return {
    reservationMode,
    freeReservationMaxGuests,
    freeReservationNote,
    walkInNotice,
  };
}
