import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/session";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { EVENT_PROMO_PLANS } from "@/app/api/v1/client/promote-event/route";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  paymentStatus: z.enum(["PENDING_REVIEW", "PAID", "REJECTED"]).optional(),
  enableQrTickets: z.boolean().optional(),
  ticketBillingMode: z.enum(["FIXED", "PER_TICKET_GS", "PER_TICKET_PERCENT"]).optional(),
  ticketFeeAmount: z.number().int().min(0).max(100000000).optional(),
  ticketUnitPrice: z.number().int().min(0).max(50000000).optional(),
  ticketPriceLabel: z.string().max(80).optional().nullable(),
  featuredDays: z.number().int().min(1).max(180).optional(),
  grantExtraEdit: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const { id } = await params;

    const existing = await prisma.eventPromotionSubmission.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Solicitud de publicación no encontrada");
    }

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updateData: any = {};

    if (d.status !== undefined) {
      updateData.status = d.status;
      if (d.status === "APPROVED") {
        updateData.paymentStatus = d.paymentStatus || "PAID";
        const plan = EVENT_PROMO_PLANS[existing.planCode as keyof typeof EVENT_PROMO_PLANS];
        const days = d.featuredDays || plan?.days || 7;
        updateData.featuredUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      } else if (d.status === "REJECTED") {
        updateData.paymentStatus = d.paymentStatus || "REJECTED";
      }
    } else if (d.paymentStatus !== undefined) {
      updateData.paymentStatus = d.paymentStatus;
    }

    if (d.featuredDays !== undefined && d.status !== "APPROVED") {
      updateData.featuredUntil = new Date(Date.now() + d.featuredDays * 24 * 60 * 60 * 1000);
    }

    if (d.enableQrTickets !== undefined) {
      updateData.enableQrTickets = d.enableQrTickets;
    }
    if (d.ticketBillingMode !== undefined) {
      updateData.ticketBillingMode = d.ticketBillingMode;
    }
    if (d.ticketFeeAmount !== undefined) {
      updateData.ticketFeeAmount = d.ticketFeeAmount;
    }
    if (d.ticketUnitPrice !== undefined) {
      updateData.ticketUnitPrice = d.ticketUnitPrice;
      if (d.ticketUnitPrice > 0 && d.ticketPriceLabel === undefined) {
        updateData.ticketPriceLabel = `Gs. ${d.ticketUnitPrice.toLocaleString("es-PY")}`;
      }
    }
    if (d.ticketPriceLabel !== undefined) {
      updateData.ticketPriceLabel = d.ticketPriceLabel;
    }
    if (d.grantExtraEdit === true) {
      updateData.maxEdits = { increment: 1 };
    }

    const updated = await prisma.eventPromotionSubmission.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      submission: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const { id } = await params;

    const existing = await prisma.eventPromotionSubmission.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Solicitud no encontrada");
    }

    await prisma.eventPromotionSubmission.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
