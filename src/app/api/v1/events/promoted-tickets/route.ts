import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

const publicPurchaseSchema = z.object({
  submissionId: z.string().min(4),
  buyerName: z.string().min(2, "Ingresa tu nombre completo").max(120),
  buyerPhone: z.string().min(6, "Ingresa tu WhatsApp").max(40),
  buyerDocument: z.string().max(40).optional().default(""),
  tierName: z.string().min(1).max(80),
  unitPriceGs: z.number().int().min(0).max(50000000),
  quantity: z.number().int().min(1).max(20).default(1),
  paymentMethod: z.enum(["TRANSFER", "QR", "PIX"]).default("TRANSFER"),
  paymentReference: z.string().max(120).optional().default(""),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = publicPurchaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const submission = await prisma.eventPromotionSubmission.findUnique({
      where: { id: d.submissionId },
      select: { id: true, status: true, eventName: true, ticketUnitPrice: true },
    });

    if (!submission || submission.status !== "APPROVED") {
      return NextResponse.json(
        { error: "Este evento no se encuentra disponible para compra online." },
        { status: 404 }
      );
    }

    const shortEvt = submission.id.slice(-4).toUpperCase();
    const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
    const qrCode = `CYNKO-EV-${shortEvt}-${rand}`;
    const totalGs = d.unitPriceGs * d.quantity;
    const isFree = totalGs === 0;

    const ticket = await prisma.$transaction(async (tx) => {
      const created = await tx.promotedEventTicket.create({
        data: {
          submissionId: submission.id,
          qrCode,
          buyerName: d.buyerName.trim(),
          buyerPhone: d.buyerPhone.trim(),
          buyerDocument: d.buyerDocument.trim() || null,
          tierName: d.tierName.trim(),
          unitPriceGs: d.unitPriceGs,
          quantity: d.quantity,
          totalGs,
          paymentMethod: d.paymentMethod,
          paymentStatus: isFree ? "PAID" : "PENDING_PAYMENT",
          source: "ONLINE",
          paymentReference: d.paymentReference.trim() || null,
        },
      });

      if (isFree) {
        await tx.eventPromotionSubmission.update({
          where: { id: submission.id },
          data: { ticketsGeneratedCount: { increment: d.quantity } },
        });
      }

      return created;
    });

    return NextResponse.json({
      success: true,
      ticket,
      message: isFree
        ? "¡Tu pase gratuito con QR fue generado!"
        : "Solicitud registrada. El organizador confirmará tu pago para habilitar el ingreso.",
    });
  } catch (error) {
    console.error("[PROMOTED_TICKET_PUBLIC_POST_ERROR]", error);
    return NextResponse.json(
      { error: "Error registrando la compra de entrada" },
      { status: 500 }
    );
  }
}
