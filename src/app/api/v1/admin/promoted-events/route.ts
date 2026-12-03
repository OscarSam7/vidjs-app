import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireRole } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["SUPER_ADMIN"]);

    const status = req.nextUrl.searchParams.get("status") || "ALL";
    const search = req.nextUrl.searchParams.get("search")?.trim() || "";

    const where: any = {};
    if (status && status !== "ALL") {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { eventName: { contains: search, mode: "insensitive" } },
        { organizerName: { contains: search, mode: "insensitive" } },
        { organizerPhone: { contains: search, mode: "insensitive" } },
        { locationName: { contains: search, mode: "insensitive" } },
        { paymentReference: { contains: search, mode: "insensitive" } },
        { id: { contains: search, mode: "insensitive" } },
      ];
    }

    const [submissions, allForStats] = await Promise.all([
      prisma.eventPromotionSubmission.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        take: 100,
      }),
      prisma.eventPromotionSubmission.findMany({
        select: { status: true, enableQrTickets: true, ticketsGeneratedCount: true },
      }),
    ]);

    const stats = {
      total: allForStats.length,
      pending: allForStats.filter((s) => s.status === "PENDING").length,
      approved: allForStats.filter((s) => s.status === "APPROVED").length,
      rejected: allForStats.filter((s) => s.status === "REJECTED").length,
      withQrTickets: allForStats.filter((s) => s.enableQrTickets).length,
      totalTicketsGenerated: allForStats.reduce((acc, s) => acc + (s.ticketsGeneratedCount || 0), 0),
    };

    return NextResponse.json({
      success: true,
      submissions,
      stats,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
