import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { normalizeReservationPolicy } from "@/lib/reservations/policy";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const now = new Date();

    const [events, contests, flashDeals, tenants, promotedEvents] = await Promise.all([
      // Eventos activos o próximos con contador de sesiones en vivo (Pulse Live)
      prisma.event.findMany({
        where: {
          status: { in: ["ACTIVE", "PUBLISHED", "DRAFT"] },
        },
        include: {
          tenant: { select: { id: true, name: true, slug: true, logoUrl: true, settings: true } },
          venue: { select: { id: true, name: true, address: true, whatsappNumber: true } },
          _count: {
            select: {
              guestSessions: true,
              songRequests: true,
            },
          },
        },
        orderBy: [{ status: "asc" }, { startsAt: "asc" }],
        take: 24,
      }),

      // Concursos de Karaoke activos o con inscripciones abiertas
      prisma.karaokeContest.findMany({
        where: {
          status: { in: ["ACTIVE", "REGISTRATION"] },
        },
        include: {
          tenant: { select: { id: true, name: true, slug: true, logoUrl: true } },
          stages: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),

      // Flash Deals vigentes de último minuto
      prisma.clubFlashDeal.findMany({
        where: {
          active: true,
          expiresAt: { gt: now },
        },
        include: {
          tenant: { select: { id: true, name: true, slug: true, logoUrl: true } },
        },
        orderBy: { expiresAt: "asc" },
        take: 12,
      }),

      // Locales adheridos activos
      prisma.tenant.findMany({
        where: { status: "ACTIVE" },
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          settings: true,
          subscription: {
            select: { plan: { select: { code: true } } },
          },
          venues: {
            where: { active: true },
            select: { id: true, name: true, address: true, whatsappNumber: true, googleReviewUrl: true },
            take: 1,
          },
          venueReviews: {
            select: { rating: true },
          },
          _count: {
            select: {
              events: { where: { status: "ACTIVE" } },
              clubRewards: { where: { active: true } },
              reservationPackages: { where: { active: true } },
              tables: { where: { active: true } },
              karaokeContests: { where: { status: { in: ["ACTIVE", "REGISTRATION"] } } },
              privatePartyRsvps: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 24,
      }),

      // Eventos externos promocionados (pagos y aprobados) para el Carrusel Principal
      prisma.eventPromotionSubmission.findMany({
        where: {
          status: "APPROVED",
          OR: [{ featuredUntil: null }, { featuredUntil: { gt: now } }],
        },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        events: events.map((ev) => {
          let evSettings: Record<string, any> = {};
          let tnSettings: Record<string, any> = {};
          if (ev.settings) {
            try { evSettings = JSON.parse(ev.settings) || {}; } catch {}
          }
          if (ev.tenant?.settings) {
            try { tnSettings = JSON.parse(ev.tenant.settings) || {}; } catch {}
          }
          const partyVisibility: "PUBLIC" | "PRIVATE" =
            evSettings?.partyVisibility === "PRIVATE" || tnSettings?.partyInvite?.visibility === "PRIVATE"
              ? "PRIVATE"
              : "PUBLIC";
          const isPersonalParty =
            evSettings?.isPersonalParty === true || tnSettings?.isPersonalParty === true;

          return {
            id: ev.id,
            name: ev.name,
            description: ev.description,
            code: ev.code,
            status: ev.status,
            startsAt: ev.startsAt,
            bannerUrl: ev.bannerUrl,
            logoUrl: ev.logoUrl,
            eventType: ev.eventType || "FIESTA",
            locationName: ev.locationName || ev.venue?.name || ev.tenant?.name,
            address: ev.address || ev.venue?.address,
            isPublicRegistration: ev.isPublicRegistration,
            partyVisibility,
            isPersonalParty,
            tenant: ev.tenant
              ? { id: ev.tenant.id, name: ev.tenant.name, slug: ev.tenant.slug, logoUrl: ev.tenant.logoUrl }
              : null,
            pulseCount: (ev._count?.guestSessions || 0) + (ev._count?.songRequests || 0),
          };
        }),
        contests: contests.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          code: c.code,
          status: c.status,
          coverUrl: c.coverUrl,
          registrationFee: c.registrationFee,
          scheduledDate: c.scheduledDate,
          stageTitle:
            c.stages.find((s) => s.id === c.activeStageId)?.title ||
            c.stages[0]?.title ||
            "Gala de Karaoke",
          tenant: c.tenant,
        })),
        flashDeals: flashDeals.map((d) => ({
          id: d.id,
          title: d.title,
          subtitle: d.subtitle,
          discountLabel: d.discountLabel,
          minTier: d.minTier,
          expiresAt: d.expiresAt,
          tenant: d.tenant,
        })),
        venues: tenants.map((t) => {
          const revCount = t.venueReviews?.length || 0;
          const avgRating =
            revCount > 0
              ? Number(
                  (
                    t.venueReviews.reduce((acc, r) => acc + r.rating, 0) / revCount
                  ).toFixed(1)
                )
              : 0;
          let parsedSettings: Record<string, any> = {};
          if (t.settings) {
            try {
              parsedSettings = JSON.parse(t.settings) || {};
            } catch {
              parsedSettings = {};
            }
          }
          const isPersonalParty =
            t.subscription?.plan?.code === "PERSONAL" || parsedSettings?.isPersonalParty === true;
          const allowCompanions =
            typeof parsedSettings?.partyInvite?.allowCompanions === "boolean"
              ? parsedSettings.partyInvite.allowCompanions
              : true;
          const partyVisibility: "PUBLIC" | "PRIVATE" =
            parsedSettings?.partyInvite?.visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC";

          const lowerName = t.name.toLowerCase();
          const categories: string[] = ["LOCALES"];
          if (lowerName.includes("karaoke") || (t._count?.karaokeContests || 0) > 0) {
            categories.push("KARAOKE");
          }
          if (lowerName.includes("bar") || lowerName.includes("lounge") || lowerName.includes("pub")) {
            categories.push("BARES");
          }
          if (lowerName.includes("rumba") || lowerName.includes("club") || lowerName.includes("stage") || lowerName.includes("disco")) {
            categories.push("DISCOTECAS");
          }
          if (isPersonalParty || lowerName.includes("cumple") || lowerName.includes("fiesta") || lowerName.includes("quincho")) {
            categories.push("FIESTAS");
          }
          if (!isPersonalParty && ((t._count?.reservationPackages || 0) > 0 || (t._count?.tables || 0) > 0)) {
            if (normalizeReservationPolicy(parsedSettings?.reservationPolicy).reservationMode !== "WALK_IN_ONLY") {
              categories.push("RESERVAS");
            }
          }

          const reservationPolicy = normalizeReservationPolicy(parsedSettings?.reservationPolicy);

          return {
            id: t.id,
            name: t.name,
            slug: t.slug,
            logoUrl: t.logoUrl,
            address: t.venues[0]?.address || null,
            whatsappNumber: t.venues[0]?.whatsappNumber || null,
            googleReviewUrl: t.venues[0]?.googleReviewUrl || null,
            avgRating,
            reviewsCount: revCount,
            hasLiveEvent: (t._count?.events || 0) > 0,
            rewardsCount: t._count?.clubRewards || 0,
            reservationPackagesCount: isPersonalParty ? 0 : t._count?.reservationPackages || 0,
            tablesCount: isPersonalParty ? 0 : t._count?.tables || 0,
            reservationMode: reservationPolicy.reservationMode,
            isPersonalParty,
            allowCompanions,
            partyVisibility,
            rsvpCount: t._count?.privatePartyRsvps || 0,
            categories,
          };
        }),
        promotedEvents: promotedEvents.map((p) => ({
          id: p.id,
          eventName: p.eventName,
          eventType: p.eventType,
          eventDate: p.eventDate,
          locationName: p.locationName,
          city: p.city,
          mapUrl: p.mapUrl,
          description: p.description,
          bannerUrl: p.bannerUrl,
          ticketPriceLabel: p.ticketPriceLabel,
          organizerName: p.organizerName,
          organizerPhone: p.organizerPhone,
          planCode: p.planCode,
          enableQrTickets: p.enableQrTickets,
          ticketUnitPrice: p.ticketUnitPrice,
        })),
      },
    });
  } catch (error) {
    console.error("[CLIENT_EXPLORE_GET_ERROR]", error);
    return NextResponse.json({ error: "Error cargando cartelera de eventos" }, { status: 500 });
  }
}
