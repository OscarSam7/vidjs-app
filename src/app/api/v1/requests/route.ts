import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { getCurrentGuestSession } from "@/lib/auth/guest-session";
import { calculateNightPulse } from "@/lib/pulse/night-pulse";
import { getActiveFlashDeal } from "@/lib/pulse/flash-deals";
import { getMergedBranding } from "@/lib/branding/config";
import { handleApiError, UnauthorizedError, AppError } from "@/lib/errors";
import { realtimeBus } from "@/lib/realtime/event-bus";
import { parseQueuePolicy } from "@/lib/dj/rotation";
import { rateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sanitizeText } from "@/lib/security/sanitize";

const createRequestSchema = z
  .object({
    songId: z.string().optional(),
    customTitle: z.string().max(100).optional(),
    customArtist: z.string().max(100).optional(),
    guestName: z.string().max(60).optional(),
    notes: z.string().max(200).optional(),
    tipAmountCents: z.number().int().min(0).max(100000).optional(),
    isFastPass: z.boolean().optional(),
    playNow: z.boolean().optional(),
    mode: z.enum(["DJ", "KARAOKE"]).optional(),
  })
  .refine((data) => data.songId || (data.customTitle && data.customArtist), {
    message: "Debes seleccionar una canción del catálogo o ingresar título y artista manualmente",
  });

export async function POST(req: NextRequest) {
  try {
    // 1. Validar sesión del comensal
    const guestSession = await getCurrentGuestSession();
    if (!guestSession) {
      throw new UnauthorizedError("Tu sesión de mesa ha expirado. Por favor, vuelve a escanear el código QR.");
    }

    // 1.1 Rate Limiting por mesa e IP para prevenir abusos
    const ip = getClientIp(req);
    const tableLimit = rateLimit(`req:table:${guestSession.tableId}`, 10, 60 * 1000);
    const ipLimit = rateLimit(`req:ip:${ip}`, 20, 60 * 1000);
    if (!tableLimit.success || !ipLimit.success) {
      const retryAfter = Math.max(tableLimit.retryAfterSeconds, ipLimit.retryAfterSeconds);
      return NextResponse.json(
        {
          success: false,
          error: "Has realizado demasiadas solicitudes en poco tiempo. Por favor espera unos momentos.",
          retryAfterSeconds: retryAfter,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfter) },
        }
      );
    }

    // 2. Validar o auto-sincronizar con el evento activo de la noche
    const activeVenueEvent = await prisma.event.findFirst({
      where: {
        status: "ACTIVE",
        OR: [
          { venueId: guestSession.table.venueId },
          { tenantId: guestSession.tenantId },
        ],
      },
      orderBy: { startsAt: "desc" },
      select: { id: true, name: true, code: true, status: true, startsAt: true, settings: true, eventType: true },
    });

    if (activeVenueEvent && guestSession.eventId !== activeVenueEvent.id) {
      await prisma.guestSession.update({
        where: { id: guestSession.id },
        data: { eventId: activeVenueEvent.id },
      });
      guestSession.eventId = activeVenueEvent.id;
      guestSession.event = activeVenueEvent as any;
    }

    if (guestSession.event.status !== "ACTIVE") {
      throw new AppError("El evento de esta noche ha finalizado. No se aceptan más solicitudes.", 400);
    }

    const body = await req.json();
    const data = createRequestSchema.parse(body);

    const policy = parseQueuePolicy(guestSession.event.settings);
    const effectiveNightMode: "DJ_ONLY" | "KARAOKE_ONLY" | "HYBRID" =
      policy.nightMode === "DJ_ONLY" || (policy as any).zone === "DJ"
        ? "DJ_ONLY"
        : policy.nightMode === "KARAOKE_ONLY" || (policy as any).zone === "KARAOKE"
        ? "KARAOKE_ONLY"
        : "HYBRID";

    // En todas las mesas y sectores funcionan ambas modalidades según la política del DJ
    const isDjZone =
      effectiveNightMode === "DJ_ONLY"
        ? true
        : effectiveNightMode === "KARAOKE_ONLY"
        ? false
        : data.mode === "DJ"
        ? true
        : data.mode === "KARAOKE"
        ? false
        : false;
    const effectiveLimit = isDjZone ? policy.dj.maxActivePerTable : policy.karaoke.maxActivePerTable;
    const isPaused = isDjZone ? policy.dj.queuePaused : policy.karaoke.queuePaused;

    // 2.1 Validar si la cola está pausada por la cabina
    if (isPaused) {
      throw new AppError(
        isDjZone
          ? "La cabina DJ ha pausado temporalmente la recepción de pedidos para la pista."
          : "El escenario de Karaoke ha pausado temporalmente la recepción de cantantes.",
        423,
        "QUEUE_PAUSED"
      );
    }

    // 3. Regla Fair-Play: Máximo de canciones activas simultáneas por mesa (PENDING, ACCEPTED o PLAYING)
    const activeCount = await prisma.songRequest.count({
      where: {
        tableId: guestSession.tableId,
        eventId: guestSession.eventId,
        status: { in: ["PENDING", "ACCEPTED", "PLAYING"] },
      },
    });

    if (activeCount >= effectiveLimit) {
      const unit = effectiveLimit === 1 ? "canción activa" : "canciones activas";
      throw new AppError(
        isDjZone
          ? `Tu mesa ya tiene su cupo completo (${activeCount}/${effectiveLimit} ${unit}). Podrán pedir su siguiente tema en cuanto el DJ reproduzca el actual.`
          : `Tu mesa ya tiene su cupo completo (${activeCount}/${effectiveLimit} ${unit}). Podrán pedir su siguiente tema en cuanto hayan cantado en el escenario.`,
        429,
        "MAX_ACTIVE_PER_TABLE_REACHED"
      );
    }

    // 4. Sanitizar textos de entrada del usuario
    const sanitizedGuestName = data.guestName ? sanitizeText(data.guestName) : null;
    const sanitizedCustomTitle = data.customTitle ? sanitizeText(data.customTitle) : null;
    const sanitizedCustomArtist = data.customArtist ? sanitizeText(data.customArtist) : null;
    const sanitizedNotes = data.notes ? sanitizeText(data.notes) : null;

    // 4.1 Validación de duración máxima en modo Auto-Play (Máximo 10 minutos / 600 segundos)
    const isAutoPlay = Boolean(policy.autoPlayRequests === true);
    if (isAutoPlay) {
      if (data.songId) {
        const targetSong = await prisma.song.findUnique({
          where: { id: data.songId },
          select: { durationSeconds: true, title: true },
        });
        if (targetSong?.durationSeconds && targetSong.durationSeconds > 600) {
          throw new AppError(
            `El tema o mix "${targetSong.title}" excede el límite permitido (${Math.round(targetSong.durationSeconds / 60)} min). En modo automático no se permiten pistas que duren más de 10 minutos para garantizar la rotación de la sala.`,
            400,
            "SONG_TOO_LONG"
          );
        }
      }

      // Si es solicitud personalizada o enlace directo, revisar si menciona mixes de larga duración
      const textToCheck = `${sanitizedCustomTitle || ""} ${sanitizedCustomArtist || ""} ${sanitizedNotes || ""}`.toLowerCase();
      const longMixKeywords = ["1 hour", "2 hour", "3 hour", "full set", "extended set", "dj set 30", "dj set 60", "mix 30", "mix 60"];
      if (longMixKeywords.some((kw) => textToCheck.includes(kw))) {
        throw new AppError(
          "En modo automático no se permiten mixes o sets extensos de más de 10 minutos de duración.",
          400,
          "SONG_TOO_LONG"
        );
      }
    }

    // Si se proporcionó un nombre de comensal, actualizar la sesión de forma limpia
    if (sanitizedGuestName && sanitizedGuestName !== guestSession.guestName) {
      await prisma.guestSession.update({
        where: { id: guestSession.id },
        data: { guestName: sanitizedGuestName },
      });
    }

    // 5. Crear la solicitud de canción
    // MODERACIÓN OBLIGATORIA: Por defecto, toda solicitud de cliente entra en "PENDING"
    // para que el DJ la modere. Solo si el DJ activó explícitamente "autoPlayRequests === true"
    // se procesa automáticamente a la cola o al aire.
    let initialStatus: "PENDING" | "ACCEPTED" | "PLAYING" = "PENDING";
    let queueEntryStatus: "CURRENT" | "QUEUED" | null = null;
    let playedAt: Date | null = null;
    let prevPlayingList: any[] = [];

    if (isAutoPlay) {
      // Verificar si hay alguna canción ejecutándose en la bandeja actualmente
      const activeCurrent = await prisma.queueEntry.findFirst({
        where: {
          tenantId: guestSession.tenantId,
          eventId: guestSession.eventId,
          status: "CURRENT",
        },
      });

      const activePlayingSong = await prisma.songRequest.findFirst({
        where: {
          tenantId: guestSession.tenantId,
          eventId: guestSession.eventId,
          status: "PLAYING",
        },
      });

      const activePlayback = realtimeBus.getPlaybackState(guestSession.eventId);
      const isPlaybackRunning = activePlayback?.action === "PLAY";

      const isDeckFree = !activeCurrent && !activePlayingSong && !isPlaybackRunning;

      if (isDeckFree) {
        // En Auto-Play con cabina libre, la canción pasa a sonar al aire de inmediato
        initialStatus = "PLAYING";
        queueEntryStatus = "CURRENT";
        playedAt = new Date();
      } else {
        // La bandeja está ocupada o fue enviado a la cola: se encola de forma segura
        initialStatus = "ACCEPTED";
        queueEntryStatus = "QUEUED";
      }
    }

    const songRequest = await prisma.songRequest.create({
      data: {
        tenantId: guestSession.tenantId,
        eventId: guestSession.eventId,
        tableId: guestSession.tableId,
        guestSessionId: guestSession.id,
        songId: data.songId || null,
        customTitle: sanitizedCustomTitle || null,
        customArtist: sanitizedCustomArtist || null,
        notes: sanitizedNotes || null,
        tipAmountCents: data.tipAmountCents ?? (data.isFastPass ? 500 : 0),
        status: initialStatus,
        playedAt,
      },
      include: {
        song: {
          include: { artist: true },
        },
        table: {
          select: { number: true, label: true },
        },
      },
    });

    let createdQueueEntry = null;
    if (queueEntryStatus) {
      const lastQueueEntry = await prisma.queueEntry.findFirst({
        where: { tenantId: guestSession.tenantId, eventId: guestSession.eventId },
        orderBy: { orderIndex: "desc" },
      });
      const nextOrderIndex = (lastQueueEntry?.orderIndex ?? 0) + 1;

      createdQueueEntry = await prisma.queueEntry.create({
        data: {
          tenantId: guestSession.tenantId,
          eventId: guestSession.eventId,
          songRequestId: songRequest.id,
          orderIndex: nextOrderIndex,
          status: queueEntryStatus,
        },
        include: {
          songRequest: {
            include: {
              song: { include: { artist: true } },
              table: true,
            },
          },
        },
      });
    }

    // Notificar inmediatamente a la cabina del DJ en tiempo real en todos los canales y eventos activos
    realtimeBus.broadcast(guestSession.eventId, "REQUEST_NEW", songRequest);
    realtimeBus.broadcast("global", "REQUEST_NEW", songRequest);
    if (guestSession.event?.code) {
      realtimeBus.broadcast(guestSession.event.code, "REQUEST_NEW", songRequest);
    }
    const siblingActiveEvents = await prisma.event.findMany({
      where: { tenantId: guestSession.tenantId, status: "ACTIVE" },
      select: { id: true, code: true },
    });
    siblingActiveEvents.forEach((sev) => {
      if (sev.id !== guestSession.eventId) {
        realtimeBus.broadcast(sev.id, "REQUEST_NEW", songRequest);
      }
    });

    if (queueEntryStatus === "CURRENT") {
      realtimeBus.broadcast(guestSession.eventId, "TRACK_CHANGE", {
        currentEntryId: createdQueueEntry?.id,
      });
      realtimeBus.broadcast(guestSession.eventId, "QUEUE_UPDATE", {
        action: "PLAY",
        queueEntry: createdQueueEntry,
      });
      for (const p of prevPlayingList) {
        realtimeBus.broadcast(guestSession.eventId, "QUEUE_SLOT_UNLOCKED", {
          tableId: p.tableId,
          tableLabel: p.table?.label,
          songTitle: p.song?.title || p.customTitle || "Canción",
        });
      }
    } else if (queueEntryStatus === "QUEUED") {
      realtimeBus.broadcast(guestSession.eventId, "QUEUE_UPDATE", {
        action: "ACCEPT",
        requestId: songRequest.id,
        queueEntry: createdQueueEntry,
      });
    }

    const responseMessage = isAutoPlay
      ? queueEntryStatus === "CURRENT"
        ? (data.playNow ? "🎉 ¡Le diste al Play! Tu tema está sonando al aire." : "¡Canción aprobada y reproduciéndose en vivo!")
        : "¡Canción aprobada automáticamente y agregada a la cola!"
      : "¡Canción enviada al DJ!";

    return NextResponse.json({
      success: true,
      message: responseMessage,
      data: songRequest,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET() {
  try {
    const guestSession = await getCurrentGuestSession();
    if (!guestSession) {
      throw new UnauthorizedError("Sesión no encontrada");
    }

    // 0. Auto-sincronización con el evento activo de la noche (evitar desfasajes si la fecha o evento cambió)
    const activeVenueEvent = await prisma.event.findFirst({
      where: {
        status: "ACTIVE",
        OR: [
          { venueId: guestSession.table.venueId },
          { tenantId: guestSession.tenantId },
        ],
      },
      orderBy: { startsAt: "desc" },
      select: { id: true, name: true, code: true, status: true, startsAt: true, settings: true, eventType: true },
    });

    if (activeVenueEvent && guestSession.eventId !== activeVenueEvent.id) {
      await prisma.guestSession.update({
        where: { id: guestSession.id },
        data: { eventId: activeVenueEvent.id },
      });
      guestSession.eventId = activeVenueEvent.id;
      guestSession.event = activeVenueEvent as any;
    }

    // 1. Consultar solicitudes activas y recientes limpias de la mesa (evitar acumular historial basura cancelado)
    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const [activeRequests, recentCompletedRequests, currentPlayingEntry, queuedEntries] = await Promise.all([
      prisma.songRequest.findMany({
        where: {
          tableId: guestSession.tableId,
          eventId: guestSession.eventId,
          status: { in: ["PENDING", "ACCEPTED", "PLAYING"] },
        },
        include: {
          song: {
            include: { artist: true },
          },
          queueEntry: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.songRequest.findMany({
        where: {
          tableId: guestSession.tableId,
          eventId: guestSession.eventId,
          status: "PLAYED",
          createdAt: { gte: twelveHoursAgo },
        },
        include: {
          song: {
            include: { artist: true },
          },
          queueEntry: true,
        },
        orderBy: { createdAt: "desc" },
        take: 2,
      }),
      prisma.queueEntry.findFirst({
        where: {
          eventId: guestSession.eventId,
          status: "CURRENT",
        },
        include: {
          songRequest: {
            include: {
              song: { include: { artist: true } },
              table: { select: { label: true, number: true } },
            },
          },
        },
      }),
      prisma.queueEntry.findMany({
        where: {
          eventId: guestSession.eventId,
          status: "QUEUED",
        },
        select: { id: true, orderIndex: true, songRequestId: true },
        orderBy: { orderIndex: "asc" },
      }),
    ]);

    const requests = [...activeRequests, ...recentCompletedRequests];

    const policy = parseQueuePolicy(guestSession.event.settings);

    // 2. Calcular posición exacta y tiempo estimado para cada pedido
    const enrichedRequests = requests.map((req) => {
      let queuePosition: number | null = null;
      let estimatedWaitMinutes: number | null = null;

      if (req.queueEntry && req.queueEntry.status === "QUEUED") {
        const indexInQueue = queuedEntries.findIndex((q) => q.id === req.queueEntry?.id);
        if (indexInQueue !== -1) {
          queuePosition = indexInQueue + 1;
          estimatedWaitMinutes = Math.max(1, queuePosition * policy.avgSongDurationMinutes);
        }
      }

      return {
        ...req,
        queuePosition,
        estimatedWaitMinutes,
      };
    });

    // 2.1 Calcular estado de cupo activo de la mesa
    const activeRequestsCount = requests.filter((r) =>
      ["PENDING", "ACCEPTED", "PLAYING"].includes(r.status)
    ).length;

    const effectiveNightMode: "DJ_ONLY" | "KARAOKE_ONLY" | "HYBRID" =
      policy.nightMode === "DJ_ONLY" || (policy as any).zone === "DJ"
        ? "DJ_ONLY"
        : policy.nightMode === "KARAOKE_ONLY" || (policy as any).zone === "KARAOKE"
        ? "KARAOKE_ONLY"
        : "HYBRID";

    // En todas las mesas y sectores funcionan ambas modalidades gobernadas por la modalidad de la noche
    const computedZone: "DJ" | "KARAOKE" | "MAIN" =
      effectiveNightMode === "DJ_ONLY"
        ? "DJ"
        : effectiveNightMode === "KARAOKE_ONLY"
        ? "KARAOKE"
        : "MAIN"; // MAIN = Ambas modalidades habilitadas en todas las mesas y sectores

    const effectiveMax =
      effectiveNightMode === "DJ_ONLY"
        ? policy.dj.maxActivePerTable
        : effectiveNightMode === "KARAOKE_ONLY"
        ? policy.karaoke.maxActivePerTable
        : Math.max(policy.dj.maxActivePerTable, policy.karaoke.maxActivePerTable);

    const effectivePaused =
      effectiveNightMode === "DJ_ONLY"
        ? policy.dj.queuePaused
        : effectiveNightMode === "KARAOKE_ONLY"
        ? policy.karaoke.queuePaused
        : policy.dj.queuePaused && policy.karaoke.queuePaused;

    const tableAllowance = {
      usedSlots: activeRequestsCount,
      maxSlots: effectiveMax,
      isLocked: activeRequestsCount >= effectiveMax,
      queuePaused: effectivePaused,
      zone: computedZone,
      nightMode: effectiveNightMode,
      djEnabled: policy.dj.enabled && effectiveNightMode !== "KARAOKE_ONLY",
      karaokeEnabled: policy.karaoke.enabled && effectiveNightMode !== "DJ_ONLY",
      djQueuePaused: policy.dj.queuePaused,
      karaokeQueuePaused: policy.karaoke.queuePaused,
      autoPlayRequests: Boolean(policy.autoPlayRequests),
    };

    // 3. Resolver branding del local y establecimiento
    const venueSettings = (guestSession.table as any).venue?.settings;
    const venueName = (guestSession.table as any).venue?.name;
    const branding = getMergedBranding(
      guestSession.tenant.settings,
      venueSettings,
      venueName || guestSession.tenant.name,
      guestSession.tenant.logoUrl
    );

    // Detectar si el evento es un cumpleaños, fiesta privada o evento casual para bloquear promociones comerciales
    const isPersonalOrCasual = (() => {
      let tSettings: any = {};
      if (guestSession.tenant?.settings) {
        try {
          tSettings = JSON.parse(guestSession.tenant.settings);
        } catch {}
      }
      let evSettings: any = {};
      if (guestSession.event?.settings) {
        try {
          evSettings = JSON.parse(guestSession.event.settings);
        } catch {}
      }
      const isPersonalParty = tSettings.isPersonalParty === true || evSettings.isPersonalParty === true;
      const lowerEvent = (guestSession.event?.name || "").toLowerCase();
      const lowerTenant = (guestSession.tenant?.name || "").toLowerCase();
      const eventType = ((guestSession.event as any)?.eventType || "").toUpperCase();
      return (
        isPersonalParty ||
        eventType === "PRIVADO" ||
        eventType === "FIESTA" ||
        lowerEvent.includes("cumple") ||
        lowerEvent.includes("asado") ||
        lowerEvent.includes("casual") ||
        lowerEvent.includes("quincho") ||
        lowerEvent.includes("amigos") ||
        lowerTenant.includes("cumple")
      );
    })();

    (branding as any).isCasualEvent = isPersonalOrCasual;
    (branding as any).hideClub = isPersonalOrCasual;

    // 4. Calcular Flash Deals según Night Pulse de la noche (Bloqueado en cumpleaños y eventos casuales)
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentRequestsCount = await prisma.songRequest.count({
      where: {
        tenantId: guestSession.tenantId,
        eventId: guestSession.eventId,
        createdAt: { gte: fifteenMinutesAgo },
      },
    });

    const pulse = calculateNightPulse({
      activeTables: 1, // Mesa actual activa
      requestsLast15m: recentRequestsCount,
      queuedWaiters: queuedEntries.length,
    });
    const flashDeal = isPersonalOrCasual
      ? null
      : getActiveFlashDeal(pulse.level, branding.activePromo);

    // 5. Consultar Concurso de Karaoke Activo o en Registro para la noche o establecimiento
    let activeContest = await prisma.karaokeContest.findFirst({
      where: {
        tenantId: guestSession.tenantId,
        status: { in: ["ACTIVE", "REGISTRATION"] },
        OR: [
          { eventId: guestSession.eventId },
          { eventId: null },
        ],
      },
      include: {
        criteria: { where: { active: true }, orderBy: { orderIndex: "asc" } },
        stages: { orderBy: { orderIndex: "asc" } },
      },
    });

    if (!activeContest) {
      activeContest = await prisma.karaokeContest.findFirst({
        where: {
          tenantId: guestSession.tenantId,
          status: { in: ["ACTIVE", "REGISTRATION"] },
        },
        orderBy: { updatedAt: "desc" },
        include: {
          criteria: { where: { active: true }, orderBy: { orderIndex: "asc" } },
          stages: { orderBy: { orderIndex: "asc" } },
        },
      });
    }

    let contestPayload = null;
    if (activeContest) {
      const [activePerformance, myApplication] = await Promise.all([
        prisma.contestPerformance.findFirst({
          where: {
            contestId: activeContest.id,
            status: { in: ["ON_STAGE", "VOTING_OPEN"] },
          },
          include: {
            participant: {
              select: { id: true, name: true, stageName: true, tableLabel: true },
            },
          },
          orderBy: { updatedAt: "desc" },
        }),
        prisma.contestParticipant.findFirst({
          where: {
            contestId: activeContest.id,
            OR: [
              { tableLabel: guestSession.table.label },
              ...(guestSession.guestName ? [{ name: guestSession.guestName }] : []),
            ],
          },
          include: {
            performances: { take: 1, orderBy: { createdAt: "desc" } },
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);

      const liveStage = activeContest.stages.find((s) => s.id === activeContest.activeStageId) || activeContest.stages[0];

      contestPayload = {
        id: activeContest.id,
        name: activeContest.name,
        code: activeContest.code,
        status: activeContest.status, // "ACTIVE" | "REGISTRATION"
        allowRegistrations: activeContest.status === "REGISTRATION" || activeContest.status === "ACTIVE",
        description: activeContest.description,
        prizes: activeContest.prizes,
        rules: activeContest.rules,
        registrationFee: activeContest.registrationFee || 0,
        paymentInstructions: activeContest.paymentInstructions || null,
        allowRemoteRegistration: activeContest.allowRemoteRegistration,
        scheduledDate: activeContest.scheduledDate ? activeContest.scheduledDate.toISOString() : null,
        stageTitle: liveStage?.title || "Gala Oficial de Karaoke",
        stages: activeContest.stages.map((st) => ({
          id: st.id,
          title: st.title,
          stageType: st.stageType,
          date: st.date.toISOString(),
          status: st.status,
        })),
        scoringMode: activeContest.scoringMode,
        publicVoteWeight: activeContest.publicVoteWeight,
        myApplication: myApplication
          ? {
              id: myApplication.id,
              name: myApplication.name,
              stageName: myApplication.stageName,
              status: myApplication.status,
              songTitle: myApplication.performances[0]?.songTitle || null,
              artistName: myApplication.performances[0]?.artistName || null,
              paymentStatus: myApplication.paymentStatus,
              paymentMethod: myApplication.paymentMethod,
              paymentReference: myApplication.paymentReference,
            }
          : null,
        activePerformance: activePerformance
          ? {
              id: activePerformance.id,
              songTitle: activePerformance.songTitle,
              artistName: activePerformance.artistName,
              status: activePerformance.status,
              participantName: activePerformance.participant.name,
              stageName: activePerformance.participant.stageName,
              tableLabel: activePerformance.participant.tableLabel,
            }
          : null,
      };
    }

    const activeLivePlayback = realtimeBus.getPlaybackState(guestSession.eventId);

    return NextResponse.json({
      success: true,
      data: {
        session: {
          guestName: guestSession.guestName,
          table: guestSession.table,
          event: guestSession.event,
          tenant: guestSession.tenant,
        },
        currentPlaying: currentPlayingEntry
          ? {
              id: currentPlayingEntry.id,
              requestId: currentPlayingEntry.songRequestId,
              tableId: currentPlayingEntry.songRequest.tableId,
              title:
                currentPlayingEntry.songRequest.song?.title ||
                currentPlayingEntry.songRequest.customTitle ||
                "Canción en Vivo",
              artist:
                currentPlayingEntry.songRequest.song?.artist?.name ||
                currentPlayingEntry.songRequest.customArtist ||
                "Artista",
              tableLabel: currentPlayingEntry.songRequest.table.label,
              isMyRequest: currentPlayingEntry.songRequest.tableId === guestSession.tableId,
            }
          : (activeLivePlayback && activeLivePlayback.action === "PLAY" && activeLivePlayback.trackTitle)
          ? {
              id: "deck-live",
              requestId: null,
              tableId: null,
              title: activeLivePlayback.trackTitle,
              artist: activeLivePlayback.trackArtist || "Cabina DJ",
              tableLabel: "Cabina DJ",
              isMyRequest: false,
            }
          : null,
        branding,
        flashDeal,
        policy,
        tableAllowance,
        requests: enrichedRequests,
        contest: contestPayload,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
