import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireTenantContext, requireRole } from "@/lib/auth/session";
import { handleApiError, NotFoundError } from "@/lib/errors";
import {
  DEFAULT_FLOOR_LANDMARKS,
  normalizeFloorPlan,
} from "@/components/reservations/VenueFloorPlanMap";

export const dynamic = "force-dynamic";

const floorPlanSchema = z.object({
  landmarks: z.array(
    z.object({
      id: z.string().min(1),
      type: z.enum(["STAGE", "BAR", "DJ", "ENTRANCE", "DANCEFLOOR"]),
      label: z.string().min(1).max(40),
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
      w: z.number().min(5).max(95),
      h: z.number().min(5).max(95),
    })
  ),
  tablePositions: z.record(
    z.string(),
    z.object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
      kind: z.enum(["MESA", "CAMAROTE"]).optional(),
    })
  ),
});

export async function GET() {
  try {
    const { tenantId } = await requireTenantContext();

    const [tenant, tables] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, slug: true, settings: true },
      }),
      prisma.table.findMany({
        where: { tenantId, active: true, number: { lt: 90 } },
        select: {
          id: true,
          number: true,
          label: true,
          capacity: true,
          zone: true,
          tableStatus: true,
          posX: true,
          posY: true,
          sector: { select: { id: true, name: true } },
        },
        orderBy: { number: "asc" },
      }),
    ]);

    if (!tenant) {
      throw new NotFoundError("Establecimiento no encontrado");
    }

    let parsedSettings: Record<string, any> = {};
    if (tenant.settings) {
      try {
        parsedSettings = JSON.parse(tenant.settings) || {};
      } catch {}
    }

    const floorPlan = normalizeFloorPlan(parsedSettings.floorPlan, tables);

    return NextResponse.json({
      success: true,
      tenantName: tenant.name,
      tables,
      floorPlan,
      hasCustomFloorPlan: Boolean(parsedSettings.floorPlan),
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
    const data = floorPlanSchema.parse(body);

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

    const cleanFloorPlan = {
      landmarks: data.landmarks.length > 0 ? data.landmarks : DEFAULT_FLOOR_LANDMARKS,
      tablePositions: data.tablePositions,
    };

    existingSettings.floorPlan = cleanFloorPlan;

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        settings: JSON.stringify(existingSettings),
      },
    });

    // Sincronizar también posX y posY en los registros de Table (escala 0..1000)
    const tableIds = Object.keys(data.tablePositions);
    if (tableIds.length > 0) {
      await Promise.all(
        tableIds.map((tableId) => {
          const p = data.tablePositions[tableId];
          return prisma.table
            .updateMany({
              where: { id: tableId, tenantId },
              data: {
                posX: Math.round(p.x * 10),
                posY: Math.round(p.y * 10),
              },
            })
            .catch(() => null);
        })
      );
    }

    return NextResponse.json({
      success: true,
      message: "Mini mapa del establecimiento guardado correctamente",
      floorPlan: cleanFloorPlan,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
