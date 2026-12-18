import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOOT_FALLBACK_ID = `boot-${Date.now()}`;
let cachedBuildVersion: string | null = null;

function resolveBuildVersion(): string {
  if (process.env.NODE_ENV === "development") {
    return "dev";
  }
  if (cachedBuildVersion) {
    return cachedBuildVersion;
  }

  try {
    const buildIdPath = path.join(process.cwd(), ".next", "BUILD_ID");
    if (fs.existsSync(buildIdPath)) {
      const id = fs.readFileSync(buildIdPath, "utf8").trim();
      if (id) {
        cachedBuildVersion = id;
        return id;
      }
    }
  } catch {
    // Continuar con fallback de entorno
  }

  cachedBuildVersion =
    process.env.RENDER_GIT_COMMIT ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    BOOT_FALLBACK_ID;

  return cachedBuildVersion;
}

export async function GET() {
  const version = resolveBuildVersion();

  return NextResponse.json(
    {
      version,
      timestamp: Date.now(),
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
      },
    }
  );
}
