import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

const trackSchema = z.object({
  promoId: z.string().min(4),
  quantity: z.number().int().min(1).max(50).default(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = trackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }

    const { promoId, quantity } = parsed.data;
    const existing = await prisma.eventPromotionSubmission.findUnique({
      where: { id: promoId },
      select: { id: true, enableQrTickets: true },
    });

    if (!existing || !existing.enableQrTickets) {
      return NextResponse.json({ success: false, skipped: true });
    }

    const updated = await prisma.eventPromotionSubmission.update({
      where: { id: promoId },
      data: {
        ticketsGeneratedCount: { increment: quantity },
      },
      select: { id: true, ticketsGeneratedCount: true },
    });

    return NextResponse.json({
      success: true,
      ticketsGeneratedCount: updated.ticketsGeneratedCount,
    });
  } catch (error) {
    console.error("[PROMOTE_EVENT_TRACK_TICKET_ERROR]", error);
    return NextResponse.json({ error: "Error registrando emisión QR" }, { status: 500 });
  }
}
