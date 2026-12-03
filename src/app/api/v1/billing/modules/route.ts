import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireTenantContext, requireRole } from "@/lib/auth/session";
import { handleApiError, NotFoundError } from "@/lib/errors";
import {
  ALL_SERVICE_MODULE_IDS,
  calculateModularPricing,
  normalizeServiceModules,
  ServiceModuleId,
} from "@/lib/billing/plan-modules";

export const dynamic = "force-dynamic";

const updateModulesSchema = z.object({
  enabledModules: z
    .array(
      z.enum([
        "MUSIC",
        "GASTRO",
        "RESERVATIONS",
        "EVENTS_ACCREDITATION",
        "CONTEST",
        "BEEPER",
        "STAFF_CLUB",
      ])
    )
    .min(1, "Debes seleccionar al menos 1 servicio")
    .nullable(),
});

export async function GET() {
  try {
    const { tenantId } = await requireTenantContext();
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, settings: true },
    });

    if (!tenant) {
      throw new NotFoundError("Establecimiento no encontrado");
    }

    let parsedSettings: Record<string, any> = {};
    if (tenant.settings) {
      try {
        parsedSettings = JSON.parse(tenant.settings) || {};
      } catch {}
    }

    const enabledModules = normalizeServiceModules(parsedSettings.enabledModules);
    const activeList: ServiceModuleId[] = enabledModules || ALL_SERVICE_MODULE_IDS;

    return NextResponse.json({
      success: true,
      data: {
        enabledModules,
        isModularMode: Boolean(enabledModules),
        pricing: calculateModularPricing(activeList),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { tenantId } = await requireTenantContext();
    await requireRole(["OWNER", "MANAGER", "SUPER_ADMIN"]);

    const body = await req.json();
    const data = updateModulesSchema.parse(body);

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, settings: true },
    });

    if (!tenant) {
      throw new NotFoundError("Establecimiento no encontrado");
    }

    let existingSettings: Record<string, any> = {};
    if (tenant.settings) {
      try {
        existingSettings = JSON.parse(tenant.settings) || {};
      } catch {}
    }

    const cleanedModules = data.enabledModules
      ? Array.from(new Set(data.enabledModules))
      : null;

    if (cleanedModules) {
      existingSettings.enabledModules = cleanedModules;
    } else {
      delete existingSettings.enabledModules;
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        settings: JSON.stringify(existingSettings),
      },
    });

    const pricing = calculateModularPricing(cleanedModules || ALL_SERVICE_MODULE_IDS);

    return NextResponse.json({
      success: true,
      message: cleanedModules
        ? `Plan a medida guardado (${cleanedModules.length} servicios activos)`
        : "Plan estándar restaurado",
      data: {
        enabledModules: cleanedModules,
        isModularMode: Boolean(cleanedModules),
        pricing,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
