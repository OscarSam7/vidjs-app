import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireTenantContext, requireRole } from "@/lib/auth/session";
import { handleApiError, NotFoundError, BadRequestError } from "@/lib/errors";
import {
  DEFAULT_FLOOR_LANDMARKS,
  normalizeFloorPlan,
} from "@/components/reservations/VenueFloorPlanMap";

export const dynamic = "force-dynamic";

const floorPlanSchema = z.object({
  landmarks: z.array(
    z.object({
      id: z.string().min(1),
      type: z.enum(["STAGE", "BAR", "DJ", "ENTRANCE", "DANCEFLOOR", "VIP_ZONE", "TERRACE"]),
      label: z.string().trim().min(1).max(40),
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
  tables: z
    .array(
      z.object({
        id: z.string().min(1),
        number: z.coerce.number().int().min(1).max(89).optional(),
        label: z.string().trim().min(1).max(40),
        capacity: z.coerce.number().int().min(1).max(50),
        zone: z.string().trim().min(1).max(40).optional(),
        kind: z.enum(["MESA", "CAMAROTE"]).optional(),
      })
    )
    .optional(),
  deletedTableIds: z.array(z.string()).optional(),
  published: z.boolean().optional(),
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
      tenantSlug: tenant.slug,
      tables,
      floorPlan,
      published: parsedSettings.floorPlan?.published !== false,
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

    const [tenant, primaryVenue] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, slug: true, settings: true },
      }),
      prisma.venue.findFirst({
        where: { tenantId, active: true },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      }),
    ]);

    if (!tenant) {
      throw new NotFoundError("Establecimiento no encontrado");
    }
    if (!primaryVenue) {
      throw new BadRequestError("No hay una sede activa configurada para este establecimiento");
    }

    let existingSettings: Record<string, any> = {};
    if (tenant.settings) {
      try {
        existingSettings = JSON.parse(tenant.settings) || {};
      } catch {}
    }

    const deletedSet = new Set(data.deletedTableIds || []);
    const existingTables = await prisma.table.findMany({
      where: { tenantId },
      select: { id: true, number: true, venueId: true, active: true },
    });

    const existingById = new Map(existingTables.map((t) => [t.id, t]));
    const usedNumbersByVenue = new Map<string, Set<number>>();
    for (const t of existingTables) {
      if (!usedNumbersByVenue.has(t.venueId)) {
        usedNumbersByVenue.set(t.venueId, new Set());
      }
      usedNumbersByVenue.get(t.venueId)!.add(t.number);
    }

    // 1. Desactivar mesas o camarotes eliminados desde el editor (sin borrar historial de reservas)
    const realDeletedIds = Array.from(deletedSet).filter((id) => existingById.has(id));
    if (realDeletedIds.length > 0) {
      await prisma.table.updateMany({
        where: { id: { in: realDeletedIds }, tenantId },
        data: { active: false },
      });
    }

    const allocateNextNumber = (venueId: string, preferred?: number): number => {
      const used = usedNumbersByVenue.get(venueId) || new Set<number>();
      usedNumbersByVenue.set(venueId, used);
      if (preferred && preferred >= 1 && preferred < 90 && !used.has(preferred)) {
        used.add(preferred);
        return preferred;
      }
      for (let n = 1; n < 90; n++) {
        if (!used.has(n)) {
          used.add(n);
          return n;
        }
      }
      throw new BadRequestError(
        "Se alcanzó el límite máximo de 89 mesas/camarotes activos para este mapa."
      );
    };

    const idRemap: Record<string, string> = {};

    // 2. Crear nuevas mesas/camarotes y actualizar capacidad/etiqueta/zona de los existentes
    if (Array.isArray(data.tables)) {
      for (const item of data.tables) {
        if (deletedSet.has(item.id)) continue;

        const posEntry = data.tablePositions[item.id];
        const kind = posEntry?.kind || item.kind || "MESA";
        const defaultZone = kind === "CAMAROTE" ? "VIP" : "MAIN";
        const resolvedZone = (item.zone || defaultZone).trim().slice(0, 40);
        const posX = Math.round((posEntry?.x ?? 50) * 10);
        const posY = Math.round((posEntry?.y ?? 50) * 10);

        if (existingById.has(item.id)) {
          await prisma.table.updateMany({
            where: { id: item.id, tenantId },
            data: {
              label: item.label,
              capacity: item.capacity,
              zone: resolvedZone,
              posX,
              posY,
              active: true,
            },
          });
        } else {
          const allocatedNum = allocateNextNumber(primaryVenue.id, item.number);
          const qrToken = `qr_${primaryVenue.id.slice(-4)}_m${allocatedNum}_${crypto
            .randomBytes(4)
            .toString("hex")}`;

          const created = await prisma.table.create({
            data: {
              tenantId,
              venueId: primaryVenue.id,
              number: allocatedNum,
              label: item.label,
              capacity: item.capacity,
              zone: resolvedZone,
              tableStatus: "AVAILABLE",
              qrToken,
              posX,
              posY,
              active: true,
            },
            select: { id: true },
          });
          idRemap[item.id] = created.id;
        }
      }
    }

    // 3. Remapear posiciones con los IDs reales de base de datos (sin los eliminados)
    const finalTablePositions: Record<
      string,
      { x: number; y: number; kind?: "MESA" | "CAMAROTE" }
    > = {};

    for (const [rawId, pos] of Object.entries(data.tablePositions)) {
      if (deletedSet.has(rawId)) continue;
      const realId = idRemap[rawId] || rawId;
      finalTablePositions[realId] = {
        x: Math.min(94, Math.max(6, Math.round(pos.x))),
        y: Math.min(94, Math.max(6, Math.round(pos.y))),
        ...(pos.kind ? { kind: pos.kind } : {}),
      };
    }

    // Si no vino `data.tables` (compatibilidad legacy), sincronizar posX/posY igualmente
    if (!Array.isArray(data.tables)) {
      const legacyIds = Object.keys(finalTablePositions);
      if (legacyIds.length > 0) {
        await Promise.all(
          legacyIds.map((tableId) => {
            const p = finalTablePositions[tableId];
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
    }

    const published =
      typeof data.published === "boolean"
        ? data.published
        : existingSettings.floorPlan?.published !== false;

    const cleanFloorPlan = {
      landmarks: data.landmarks.length > 0 ? data.landmarks : DEFAULT_FLOOR_LANDMARKS,
      tablePositions: finalTablePositions,
      published,
      publishedAt: published
        ? new Date().toISOString()
        : existingSettings.floorPlan?.publishedAt || null,
    };

    existingSettings.floorPlan = cleanFloorPlan;

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        settings: JSON.stringify(existingSettings),
      },
    });

    const updatedTables = await prisma.table.findMany({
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
    });

    return NextResponse.json({
      success: true,
      message: published
        ? "Mini mapa guardado y publicado. Tus clientes ya pueden elegir mesas y camarotes al reservar."
        : "Borrador del mini mapa guardado correctamente.",
      floorPlan: normalizeFloorPlan(cleanFloorPlan, updatedTables),
      tables: updatedTables,
      published,
      publishedUrl: `/reservas/${tenant.slug}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
