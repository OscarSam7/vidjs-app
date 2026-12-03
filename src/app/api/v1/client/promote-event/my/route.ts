import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { getCurrentClientSession } from "@/lib/client/client-auth";

export const dynamic = "force-dynamic";

function normalizePhone(raw?: string | null): string {
  const digits = (raw || "").replace(/[^0-9]/g, "");
  if (digits.length >= 9) return digits.slice(-9);
  return digits;
}

function doesClientMatchSubmission(
  client: { email: string; phone: string | null },
  sub: { organizerEmail: string | null; organizerPhone: string }
): boolean {
  const clientEmail = (client.email || "").trim().toLowerCase();
  const subEmail = (sub.organizerEmail || "").trim().toLowerCase();
  if (clientEmail && subEmail && clientEmail === subEmail) {
    return true;
  }

  const clientPhone = normalizePhone(client.phone);
  const subPhone = normalizePhone(sub.organizerPhone);
  if (clientPhone.length >= 7 && subPhone.length >= 7 && clientPhone === subPhone) {
    return true;
  }

  return false;
}

const claimSchema = z.object({
  trackingCode: z.string().min(4, "Ingresa tu código de seguimiento").max(40),
});

const editSchema = z.object({
  id: z.string().min(4),
  eventName: z.string().min(3, "El nombre del evento es requerido").max(120),
  eventType: z.string().min(2).max(40).optional(),
  eventDate: z.string().min(4, "Selecciona una fecha válida"),
  locationName: z.string().min(2, "Ingresa el lugar del evento").max(120),
  city: z.string().max(80).optional().nullable(),
  mapUrl: z.string().max(600).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  bannerUrl: z.string().optional().nullable(),
  ticketPriceLabel: z.string().max(80).optional().nullable(),
  ticketTiers: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        priceGs: z.number().int().min(0).max(50000000),
        quantity: z.number().int().min(1).max(100000).optional(),
        description: z.string().max(180).optional(),
      })
    )
    .max(15)
    .optional(),
});

// GET: Auto-vincular publicaciones que coincidan con el email/WhatsApp del cliente registrado y devolver sus publicaciones
export async function GET() {
  try {
    const session = await getCurrentClientSession();
    if (!session) {
      return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });
    }

    const client = await prisma.clientMember.findUnique({
      where: { id: session.sub },
      select: { id: true, email: true, phone: true, name: true },
    });

    if (!client) {
      return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });
    }

    // Buscar publicaciones aún no reclamadas y auto-vincular las que coincidan exactamente por email o WhatsApp
    const unclaimed = await prisma.eventPromotionSubmission.findMany({
      where: { claimedByClientId: null },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const idsToClaim = unclaimed
      .filter((sub) => doesClientMatchSubmission(client, sub))
      .map((sub) => sub.id);

    if (idsToClaim.length > 0) {
      await prisma.eventPromotionSubmission.updateMany({
        where: { id: { in: idsToClaim }, claimedByClientId: null },
        data: { claimedByClientId: client.id },
      });
    }

    const mySubmissions = await prisma.eventPromotionSubmission.findMany({
      where: { claimedByClientId: client.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return NextResponse.json({
      success: true,
      submissions: mySubmissions,
    });
  } catch (error) {
    console.error("[MY_PROMOTED_EVENTS_GET_ERROR]", error);
    return NextResponse.json({ error: "Error cargando tus eventos publicados" }, { status: 500 });
  }
}

// POST: Reclamar una publicación usando el código de seguimiento (ej. Z900J0TG) + validación de coincidencia de datos
export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentClientSession();
    if (!session) {
      return NextResponse.json(
        { error: "Debes registrarte o iniciar sesión con los mismos datos que usaste al publicar." },
        { status: 401 }
      );
    }

    const client = await prisma.clientMember.findUnique({
      where: { id: session.sub },
      select: { id: true, email: true, phone: true, name: true },
    });
    if (!client) {
      return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = claimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Código inválido" },
        { status: 400 }
      );
    }

    const cleanCode = parsed.data.trackingCode.trim().replace(/^#/, "");
    const target = await prisma.eventPromotionSubmission.findFirst({
      where: {
        OR: [
          { id: cleanCode },
          { id: { endsWith: cleanCode.toLowerCase(), mode: "insensitive" } },
        ],
      },
    });

    if (!target) {
      return NextResponse.json(
        { error: "No encontramos ninguna publicación con ese código de seguimiento." },
        { status: 404 }
      );
    }

    if (target.claimedByClientId && target.claimedByClientId !== client.id) {
      return NextResponse.json(
        { error: "Esta publicación ya fue vinculada a otra cuenta." },
        { status: 403 }
      );
    }

    if (!doesClientMatchSubmission(client, target)) {
      return NextResponse.json(
        {
          error:
            "Tu cuenta no coincide con el WhatsApp ni el correo electrónico registrados en esta publicación. Debes registrarte con los mismos datos introducidos al publicar.",
        },
        { status: 403 }
      );
    }

    const updated =
      target.claimedByClientId === client.id
        ? target
        : await prisma.eventPromotionSubmission.update({
            where: { id: target.id },
            data: { claimedByClientId: client.id },
          });

    return NextResponse.json({
      success: true,
      submission: updated,
    });
  } catch (error) {
    console.error("[MY_PROMOTED_EVENTS_CLAIM_ERROR]", error);
    return NextResponse.json({ error: "No se pudo vincular tu evento" }, { status: 500 });
  }
}

// PATCH: Editar la publicación UNA SOLA VEZ (editCount < maxEdits) de forma atómica
export async function PATCH(req: NextRequest) {
  try {
    const session = await getCurrentClientSession();
    if (!session) {
      return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = editSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existing = await prisma.eventPromotionSubmission.findUnique({
      where: { id: d.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Publicación no encontrada" }, { status: 404 });
    }

    if (existing.claimedByClientId !== session.sub) {
      return NextResponse.json(
        { error: "No tienes permiso para editar esta publicación." },
        { status: 403 }
      );
    }

    if (existing.editCount >= existing.maxEdits) {
      return NextResponse.json(
        {
          error:
            "Ya utilizaste tu única edición permitida para este evento. Si necesitás un cambio adicional, contactá con el administrador.",
        },
        { status: 403 }
      );
    }

    const parsedDate = new Date(d.eventDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "La fecha del evento no es válida" }, { status: 400 });
    }

    const cleanTiers =
      d.ticketTiers !== undefined
        ? d.ticketTiers
            .map((t) => ({
              name: t.name.trim(),
              priceGs: Math.max(0, Math.round(t.priceGs || 0)),
              quantity: t.quantity && t.quantity > 0 ? t.quantity : 200,
              description: t.description?.trim() || undefined,
            }))
            .filter((t) => t.name.length > 0)
        : undefined;

    const paidPrices = cleanTiers ? cleanTiers.map((t) => t.priceGs).filter((p) => p > 0) : [];
    const minPaidPrice = paidPrices.length > 0 ? Math.min(...paidPrices) : 0;
    const autoPriceLabel =
      cleanTiers && cleanTiers.length > 0
        ? cleanTiers.length === 1
          ? cleanTiers[0].priceGs > 0
            ? `${cleanTiers[0].name} · Gs. ${cleanTiers[0].priceGs.toLocaleString("es-PY")}`
            : `${cleanTiers[0].name} (Gratis)`
          : minPaidPrice > 0
          ? `Desde Gs. ${minPaidPrice.toLocaleString("es-PY")} (${cleanTiers.length} opciones)`
          : "Entrada Libre"
        : undefined;

    // Actualización atómica para garantizar que nunca se supere maxEdits incluso con doble clic
    const result = await prisma.eventPromotionSubmission.updateMany({
      where: {
        id: existing.id,
        claimedByClientId: session.sub,
        editCount: existing.editCount,
      },
      data: {
        eventName: d.eventName.trim(),
        eventType: d.eventType ? d.eventType.trim().toUpperCase() : existing.eventType,
        eventDate: parsedDate,
        locationName: d.locationName.trim(),
        city: d.city !== undefined ? d.city?.trim() || null : existing.city,
        mapUrl:
          d.mapUrl !== undefined
            ? d.mapUrl?.trim()
              ? /^https?:\/\//i.test(d.mapUrl.trim())
                ? d.mapUrl.trim()
                : `https://www.google.com/maps?q=${encodeURIComponent(d.mapUrl.trim())}`
              : null
            : existing.mapUrl,
        description: d.description !== undefined ? d.description?.trim() || null : existing.description,
        bannerUrl: d.bannerUrl !== undefined ? d.bannerUrl?.trim() || null : existing.bannerUrl,
        ticketPriceLabel:
          autoPriceLabel !== undefined
            ? autoPriceLabel
            : d.ticketPriceLabel !== undefined
            ? d.ticketPriceLabel?.trim() || null
            : existing.ticketPriceLabel,
        ticketTiersJson:
          cleanTiers !== undefined
            ? cleanTiers.length > 0
              ? JSON.stringify(cleanTiers)
              : null
            : existing.ticketTiersJson,
        ticketUnitPrice:
          cleanTiers !== undefined && minPaidPrice > 0 ? minPaidPrice : existing.ticketUnitPrice,
        editCount: { increment: 1 },
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { error: "Ya se registró tu edición única para este evento." },
        { status: 409 }
      );
    }

    const updated = await prisma.eventPromotionSubmission.findUnique({
      where: { id: existing.id },
    });

    return NextResponse.json({
      success: true,
      submission: updated,
    });
  } catch (error) {
    console.error("[MY_PROMOTED_EVENTS_PATCH_ERROR]", error);
    return NextResponse.json({ error: "No se pudieron guardar los cambios" }, { status: 500 });
  }
}
