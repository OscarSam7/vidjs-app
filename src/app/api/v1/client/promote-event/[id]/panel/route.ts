import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { getCurrentClientSession } from "@/lib/client/client-auth";
import { getCurrentSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export interface OrganizerPayoutSettings {
  bankName?: string;
  bankAccount?: string;
  bankHolder?: string;
  bankDocument?: string;
  bankAlias?: string;
  qrImageUrl?: string;
  qrAlias?: string;
  pixKey?: string;
  pixHolder?: string;
  allowCashManual?: boolean;
  paymentNotes?: string;
}

function normalizePhone(raw?: string | null): string {
  const digits = (raw || "").replace(/[^0-9]/g, "");
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export async function verifyOrganizerAccess(submissionId: string) {
  const [clientSession, adminSession] = await Promise.all([
    getCurrentClientSession().catch(() => null),
    getCurrentSession().catch(() => null),
  ]);

  const submission = await prisma.eventPromotionSubmission.findUnique({
    where: { id: submissionId },
  });

  if (!submission) {
    return { error: "Evento no encontrado", status: 404 as const, submission: null };
  }

  if (adminSession?.role === "SUPER_ADMIN") {
    return { error: null, status: 200 as const, submission };
  }

  if (!clientSession) {
    return { error: "Debes iniciar sesión con tu cuenta CYNKO para gestionar tu evento", status: 401 as const, submission: null };
  }

  const isClaimedOwner = submission.claimedByClientId === clientSession.id;
  const emailMatch =
    Boolean(clientSession.email && submission.organizerEmail) &&
    clientSession.email.trim().toLowerCase() === (submission.organizerEmail || "").trim().toLowerCase();
  const cPhone = normalizePhone(clientSession.phone);
  const sPhone = normalizePhone(submission.organizerPhone);
  const phoneMatch = cPhone.length >= 7 && sPhone.length >= 7 && cPhone === sPhone;

  if (!isClaimedOwner && !emailMatch && !phoneMatch) {
    return { error: "No tienes permisos sobre este evento", status: 403 as const, submission: null };
  }

  // Auto-vincular si coincidió por email/teléfono y aún no tenía claimedByClientId
  if (!submission.claimedByClientId) {
    await prisma.eventPromotionSubmission
      .update({
        where: { id: submission.id },
        data: { claimedByClientId: clientSession.id },
      })
      .catch(() => null);
  }

  return { error: null, status: 200 as const, submission };
}

const payoutSchema = z.object({
  bankName: z.string().max(100).optional().default(""),
  bankAccount: z.string().max(100).optional().default(""),
  bankHolder: z.string().max(120).optional().default(""),
  bankDocument: z.string().max(60).optional().default(""),
  bankAlias: z.string().max(100).optional().default(""),
  qrImageUrl: z.string().max(1500000).optional().default(""),
  qrAlias: z.string().max(120).optional().default(""),
  pixKey: z.string().max(140).optional().default(""),
  pixHolder: z.string().max(120).optional().default(""),
  allowCashManual: z.boolean().optional().default(true),
  paymentNotes: z.string().max(400).optional().default(""),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await verifyOrganizerAccess(id);
    if (access.error || !access.submission) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const submission = access.submission;
    const tickets = await prisma.promotedEventTicket.findMany({
      where: { submissionId: submission.id },
      orderBy: { createdAt: "desc" },
    });

    let payoutSettings: OrganizerPayoutSettings = { allowCashManual: true };
    if (submission.payoutSettingsJson) {
      try {
        payoutSettings = {
          allowCashManual: true,
          ...(JSON.parse(submission.payoutSettingsJson) || {}),
        };
      } catch {}
    }

    let ticketTiers: Array<{
      name: string;
      priceGs: number;
      quantity?: number;
      description?: string;
    }> = [];
    if (submission.ticketTiersJson) {
      try {
        const parsed = JSON.parse(submission.ticketTiersJson);
        if (Array.isArray(parsed)) ticketTiers = parsed;
      } catch {}
    }
    if (ticketTiers.length === 0) {
      ticketTiers = [
        {
          name: "Entrada General",
          priceGs: submission.ticketUnitPrice || 0,
          quantity: 200,
        },
      ];
    }

    // Cálculo financiero en tiempo real
    let totalConfirmedGs = 0;
    let totalPendingGs = 0;
    let totalTicketsPaid = 0;
    let totalTicketsPending = 0;
    let checkedInTickets = 0;

    const byMethod: Record<string, { count: number; totalGs: number }> = {
      TRANSFER: { count: 0, totalGs: 0 },
      QR: { count: 0, totalGs: 0 },
      PIX: { count: 0, totalGs: 0 },
      CASH: { count: 0, totalGs: 0 },
    };

    const byTierMap = new Map<string, { sold: number; revenueGs: number }>();

    for (const t of tickets) {
      if (t.paymentStatus === "CANCELLED") continue;
      if (t.paymentStatus === "PAID") {
        totalConfirmedGs += t.totalGs;
        totalTicketsPaid += t.quantity;
        if (t.checkedInAt) checkedInTickets += t.quantity;

        const key = byMethod[t.paymentMethod] ? t.paymentMethod : "TRANSFER";
        byMethod[key].count += t.quantity;
        byMethod[key].totalGs += t.totalGs;

        const prevTier = byTierMap.get(t.tierName) || { sold: 0, revenueGs: 0 };
        byTierMap.set(t.tierName, {
          sold: prevTier.sold + t.quantity,
          revenueGs: prevTier.revenueGs + t.totalGs,
        });
      } else if (t.paymentStatus === "PENDING_PAYMENT") {
        totalPendingGs += t.totalGs;
        totalTicketsPending += t.quantity;
      }
    }

    // Costo plataforma CYNKO según configuración del Super Admin
    let platformFeeGs = 0;
    if (submission.enableQrTickets) {
      if (submission.ticketBillingMode === "FIXED") {
        platformFeeGs = submission.ticketFeeAmount || 0;
      } else if (submission.ticketBillingMode === "PER_TICKET_GS") {
        platformFeeGs = (submission.ticketFeeAmount || 0) * totalTicketsPaid;
      } else if (submission.ticketBillingMode === "PER_TICKET_PERCENT") {
        platformFeeGs = Math.round(
          (totalConfirmedGs * (submission.ticketFeeAmount || 0)) / 100
        );
      }
    }

    const netOrganizerGs = Math.max(0, totalConfirmedGs - platformFeeGs);

    const tierStats = ticketTiers.map((tier) => {
      const s = byTierMap.get(tier.name) || { sold: 0, revenueGs: 0 };
      return {
        name: tier.name,
        priceGs: tier.priceGs,
        capacity: tier.quantity || null,
        sold: s.sold,
        remaining: tier.quantity ? Math.max(0, tier.quantity - s.sold) : null,
        revenueGs: s.revenueGs,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        event: {
          id: submission.id,
          trackingCode: submission.id.slice(-8).toUpperCase(),
          publicCode: `PROMO-${submission.id}`,
          eventName: submission.eventName,
          eventType: submission.eventType,
          eventDate: submission.eventDate,
          locationName: submission.locationName,
          city: submission.city,
          status: submission.status,
          enableQrTickets: submission.enableQrTickets,
          ticketBillingMode: submission.ticketBillingMode,
          ticketFeeAmount: submission.ticketFeeAmount,
          ticketTiers,
        },
        payoutSettings,
        finance: {
          totalConfirmedGs,
          totalPendingGs,
          platformFeeGs,
          netOrganizerGs,
          totalTicketsPaid,
          totalTicketsPending,
          checkedInTickets,
          byMethod,
          tierStats,
        },
        tickets,
      },
    });
  } catch (error) {
    console.error("[PROMO_EVENT_PANEL_GET_ERROR]", error);
    return NextResponse.json(
      { error: "Error cargando el panel financiero del evento" },
      { status: 500 }
    );
  }
}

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
    const parsed = payoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de cobro inválidos" },
        { status: 400 }
      );
    }

    await prisma.eventPromotionSubmission.update({
      where: { id: access.submission.id },
      data: {
        payoutSettingsJson: JSON.stringify(parsed.data),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Datos de cobro (Transferencia, QR, PIX y Efectivo) guardados correctamente",
      payoutSettings: parsed.data,
    });
  } catch (error) {
    console.error("[PROMO_EVENT_PANEL_PATCH_ERROR]", error);
    return NextResponse.json(
      { error: "Error guardando los datos de cobro" },
      { status: 500 }
    );
  }
}
