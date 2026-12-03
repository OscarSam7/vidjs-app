import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/db/prisma";
import { verifyOrganizerAccess } from "../panel/route";

export const dynamic = "force-dynamic";

function generateTicketQrCode(submissionId: string): string {
  const shortEvt = submissionId.slice(-4).toUpperCase();
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `CYNKO-EV-${shortEvt}-${rand}`;
}

const manualIssueSchema = z.object({
  buyerName: z.string().min(2, "Ingresa el nombre del comprador").max(120),
  buyerPhone: z.string().max(40).optional().default(""),
  buyerDocument: z.string().max(40).optional().default(""),
  tierName: z.string().min(1).max(80).default("Entrada General"),
  unitPriceGs: z.number().int().min(0).max(50000000),
  quantity: z.number().int().min(1).max(50).default(1),
  paymentMethod: z.enum(["CASH", "TRANSFER", "QR", "PIX"]).default("CASH"),
  paymentReference: z.string().max(120).optional().default(""),
});

const ticketActionSchema = z.object({
  ticketId: z.string().optional(),
  qrCode: z.string().optional(),
  action: z.enum(["APPROVE", "CANCEL", "CHECKIN"]),
});

// POST: Emitir entrada manualmente (Efectivo / Taquilla) con QR criptográfico instantáneo
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await verifyOrganizerAccess(id);
    if (access.error || !access.submission) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await req.json();
    const parsed = manualIssueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const totalGs = d.unitPriceGs * d.quantity;
    const qrCode = generateTicketQrCode(access.submission.id);

    const created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.promotedEventTicket.create({
        data: {
          submissionId: access.submission!.id,
          qrCode,
          buyerName: d.buyerName.trim(),
          buyerPhone: d.buyerPhone.trim() || null,
          buyerDocument: d.buyerDocument.trim() || null,
          tierName: d.tierName.trim(),
          unitPriceGs: d.unitPriceGs,
          quantity: d.quantity,
          totalGs,
          paymentMethod: d.paymentMethod,
          paymentStatus: "PAID",
          source: d.paymentMethod === "CASH" ? "MANUAL_CASH" : "MANUAL_DIRECT",
          paymentReference: d.paymentReference.trim() || null,
        },
      });

      await tx.eventPromotionSubmission.update({
        where: { id: access.submission!.id },
        data: {
          ticketsGeneratedCount: { increment: d.quantity },
        },
      });

      return ticket;
    });

    return NextResponse.json({
      success: true,
      message: "Entrada QR generada y registrada en caja correctamente",
      ticket: created,
    });
  } catch (error) {
    console.error("[PROMO_TICKET_POST_ERROR]", error);
    return NextResponse.json(
      { error: "Error generando la entrada QR" },
      { status: 500 }
    );
  }
}

// PATCH: Aprobar pago pendiente, anular entrada o validar ingreso (Check-in QR en puerta)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await verifyOrganizerAccess(id);
    if (access.error || !access.submission) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await req.json();
    const parsed = ticketActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
    }

    const { ticketId, qrCode, action } = parsed.data;

    const ticket = await prisma.promotedEventTicket.findFirst({
      where: {
        submissionId: access.submission.id,
        ...(ticketId
          ? { id: ticketId }
          : qrCode
          ? { qrCode: qrCode.trim().toUpperCase() }
          : { id: "__none__" }),
      },
    });

    if (!ticket) {
      return NextResponse.json(
        {
          success: false,
          scanResult: "NOT_FOUND",
          error: "Código QR no encontrado para este evento.",
        },
        { status: 404 }
      );
    }

    if (action === "APPROVE") {
      if (ticket.paymentStatus === "PAID") {
        return NextResponse.json({ success: true, ticket, message: "El pago ya estaba confirmado." });
      }
      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.promotedEventTicket.update({
          where: { id: ticket.id },
          data: { paymentStatus: "PAID" },
        });
        await tx.eventPromotionSubmission.update({
          where: { id: access.submission!.id },
          data: { ticketsGeneratedCount: { increment: ticket.quantity } },
        });
        return u;
      });
      return NextResponse.json({
        success: true,
        message: "Pago confirmado y entrada QR activada.",
        ticket: updated,
      });
    }

    if (action === "CANCEL") {
      const wasPaid = ticket.paymentStatus === "PAID";
      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.promotedEventTicket.update({
          where: { id: ticket.id },
          data: { paymentStatus: "CANCELLED" },
        });
        if (wasPaid) {
          await tx.eventPromotionSubmission.update({
            where: { id: access.submission!.id },
            data: {
              ticketsGeneratedCount: {
                decrement: Math.min(ticket.quantity, access.submission!.ticketsGeneratedCount),
              },
            },
          });
        }
        return u;
      });
      return NextResponse.json({
        success: true,
        message: "Entrada anulada.",
        ticket: updated,
      });
    }

    // CHECKIN (Escáner QR de Puerta)
    if (ticket.paymentStatus === "CANCELLED") {
      return NextResponse.json(
        {
          success: false,
          scanResult: "CANCELLED",
          error: "Esta entrada fue anulada.",
          ticket,
        },
        { status: 400 }
      );
    }

    if (ticket.paymentStatus !== "PAID") {
      return NextResponse.json(
        {
          success: false,
          scanResult: "UNPAID",
          error: "Pago aún pendiente de confirmación. Aprueba el pago antes de permitir el ingreso.",
          ticket,
        },
        { status: 400 }
      );
    }

    if (ticket.checkedInAt) {
      return NextResponse.json(
        {
          success: false,
          scanResult: "ALREADY_USED",
          error: `Esta entrada YA INGRESÓ el ${new Date(ticket.checkedInAt).toLocaleString("es-PY")}.`,
          ticket,
        },
        { status: 409 }
      );
    }

    const updated = await prisma.promotedEventTicket.update({
      where: { id: ticket.id },
      data: { checkedInAt: new Date() },
    });

    return NextResponse.json({
      success: true,
      scanResult: "VALID_CHECKED_IN",
      message: `Acceso permitido: ${updated.buyerName} (${updated.quantity}x ${updated.tierName})`,
      ticket: updated,
    });
  } catch (error) {
    console.error("[PROMO_TICKET_PATCH_ERROR]", error);
    return NextResponse.json(
      { error: "Error procesando la entrada" },
      { status: 500 }
    );
  }
}
