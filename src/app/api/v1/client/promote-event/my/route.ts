import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { getCurrentClientSession } from "@/lib/client/client-auth";

export const dynamic = "force-dynamic";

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

// GET: Devuelve estrictamente los eventos publicados por la cuenta autenticada (sin auto-reclamos ambiguos)
export async function GET() {
  try {
    const session = await getCurrentClientSession();
    if (!session?.sub) {
      return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });
    }

    const submissions = await prisma.eventPromotionSubmission.findMany({
      where: { claimedByClientId: session.sub },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      submissions,
    });
  } catch (error) {
    console.error("[MY_PROMOTED_EVENTS_GET_ERROR]", error);
    return NextResponse.json(
      { error: "Error cargando tus eventos publicados" },
      { status: 500 }
    );
  }
}

// PATCH: Edición única (máximo 1 vez, salvo habilitación extra por Super Admin) estrictamente por el dueño
export async function PATCH(req: NextRequest) {
  try {
    const session = await getCurrentClientSession();
    if (!session?.sub) {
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
      return NextResponse.json({ error: "Evento no encontrado" }, { status: 404 });
    }

    if (existing.claimedByClientId !== session.sub) {
      return NextResponse.json(
        { error: "No tienes permisos para editar este evento" },
        { status: 403 }
      );
    }

    const maxEdits = existing.maxEdits ?? 1;
    if (existing.editCount >= maxEdits) {
      return NextResponse.json(
        {
          error:
            "Ya utilizaste tu edición única permitida para este evento. Si necesitas un cambio adicional, contacta al soporte CYNKO.",
        },
        { status: 403 }
      );
    }

    const parsedDate = new Date(d.eventDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "La fecha del evento no es válida" }, { status: 400 });
    }

    const cleanTiers = (d.ticketTiers || [])
      .map((t) => ({
        name: t.name.trim(),
        priceGs: Math.max(0, Math.round(t.priceGs || 0)),
        quantity: t.quantity && t.quantity > 0 ? t.quantity : 200,
        description: t.description?.trim() || undefined,
      }))
      .filter((t) => t.name.length > 0);

    const paidPrices = cleanTiers.map((t) => t.priceGs).filter((p) => p > 0);
    const minPaidPrice = paidPrices.length > 0 ? Math.min(...paidPrices) : 0;
    const computedPriceLabel =
      d.ticketPriceLabel?.trim() ||
      (cleanTiers.length === 0
        ? existing.ticketPriceLabel
        : cleanTiers.length === 1
        ? cleanTiers[0].priceGs > 0
          ? `${cleanTiers[0].name} · Gs. ${cleanTiers[0].priceGs.toLocaleString("es-PY")}`
          : `${cleanTiers[0].name} (Gratis)`
        : minPaidPrice > 0
        ? `Desde Gs. ${minPaidPrice.toLocaleString("es-PY")} (${cleanTiers.length} opciones)`
        : "Entrada Libre");

    const updated = await prisma.eventPromotionSubmission.update({
      where: { id: existing.id },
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
        ticketPriceLabel: computedPriceLabel,
        ...(d.ticketTiers !== undefined
          ? {
              ticketTiersJson: cleanTiers.length > 0 ? JSON.stringify(cleanTiers) : null,
              ...(minPaidPrice > 0 ? { ticketUnitPrice: minPaidPrice } : {}),
            }
          : {}),
        editCount: { increment: 1 },
      },
    });

    return NextResponse.json({
      success: true,
      submission: updated,
    });
  } catch (error) {
    console.error("[MY_PROMOTED_EVENTS_PATCH_ERROR]", error);
    return NextResponse.json(
      { error: "Error guardando los cambios del evento" },
      { status: 500 }
    );
  }
}
