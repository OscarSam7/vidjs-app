import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireTenantContext, requireRole } from "@/lib/auth/session";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { normalizeReservationPolicy } from "@/lib/reservations/policy";

const reservationPolicySchema = z
  .object({
    reservationMode: z.enum(["BOTH", "FREE_ONLY", "PAID_ONLY", "WALK_IN_ONLY"]).optional(),
    freeReservationMaxGuests: z.coerce.number().int().min(1).max(50).optional(),
    freeReservationNote: z.string().max(240).optional(),
    walkInNotice: z.string().max(240).optional(),
  })
  .optional();

const settingsSchema = z.object({
  venueId: z.string().optional(),
  bankName: z.string().nullable().optional(),
  bankAccount: z.string().nullable().optional(),
  bankHolder: z.string().nullable().optional(),
  bankTaxId: z.string().nullable().optional(),
  bankAlias: z.string().nullable().optional(),
  whatsappNumber: z.string().nullable().optional(),
  reservationPolicy: reservationPolicySchema,
});

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requireTenantContext();
    const { searchParams } = new URL(req.url);
    const venueId = searchParams.get("venueId");

    const venue = await prisma.venue.findFirst({
      where: {
        tenantId,
        ...(venueId ? { id: venueId } : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        bankName: true,
        bankAccount: true,
        bankHolder: true,
        bankTaxId: true,
        bankAlias: true,
        whatsappNumber: true,
        tenant: {
          select: { settings: true },
        },
      },
    });

    if (!venue) {
      throw new NotFoundError("Establecimiento no encontrado");
    }

    let parsedTenantSettings: Record<string, any> = {};
    if (venue.tenant?.settings) {
      try {
        parsedTenantSettings = JSON.parse(venue.tenant.settings) || {};
      } catch {}
    }

    const reservationPolicy = normalizeReservationPolicy(parsedTenantSettings.reservationPolicy);

    return NextResponse.json({
      success: true,
      settings: {
        id: venue.id,
        name: venue.name,
        slug: venue.slug,
        bankName: venue.bankName,
        bankAccount: venue.bankAccount,
        bankHolder: venue.bankHolder,
        bankTaxId: venue.bankTaxId,
        bankAlias: venue.bankAlias,
        whatsappNumber: venue.whatsappNumber,
        reservationPolicy,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId } = await requireTenantContext();
    await requireRole(["OWNER", "MANAGER", "SUPER_ADMIN"]);

    const body = await req.json();
    const data = settingsSchema.parse(body);

    const venue = await prisma.venue.findFirst({
      where: {
        tenantId,
        ...(data.venueId ? { id: data.venueId } : {}),
      },
      select: {
        id: true,
        tenant: { select: { id: true, settings: true } },
      },
    });

    if (!venue) {
      throw new NotFoundError("Establecimiento no encontrado");
    }

    let currentTenantSettings: Record<string, any> = {};
    if (venue.tenant?.settings) {
      try {
        currentTenantSettings = JSON.parse(venue.tenant.settings) || {};
      } catch {}
    }

    const nextPolicy = data.reservationPolicy
      ? normalizeReservationPolicy({
          ...(currentTenantSettings.reservationPolicy || {}),
          ...data.reservationPolicy,
        })
      : normalizeReservationPolicy(currentTenantSettings.reservationPolicy);

    if (data.reservationPolicy) {
      currentTenantSettings.reservationPolicy = nextPolicy;
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { settings: JSON.stringify(currentTenantSettings) },
      });
    }

    const updated = await prisma.venue.update({
      where: { id: venue.id },
      data: {
        bankName: data.bankName !== undefined ? data.bankName : undefined,
        bankAccount: data.bankAccount !== undefined ? data.bankAccount : undefined,
        bankHolder: data.bankHolder !== undefined ? data.bankHolder : undefined,
        bankTaxId: data.bankTaxId !== undefined ? data.bankTaxId : undefined,
        bankAlias: data.bankAlias !== undefined ? data.bankAlias : undefined,
        whatsappNumber: data.whatsappNumber !== undefined ? data.whatsappNumber : undefined,
      },
      select: {
        id: true,
        name: true,
        bankName: true,
        bankAccount: true,
        bankHolder: true,
        bankTaxId: true,
        bankAlias: true,
        whatsappNumber: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Configuración de reservas, modalidad y pagos guardada correctamente",
      settings: {
        ...updated,
        reservationPolicy: nextPolicy,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
