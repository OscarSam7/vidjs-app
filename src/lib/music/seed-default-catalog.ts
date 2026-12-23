import { prisma } from "@/lib/db/prisma";
import {
  ALL_GENRE_CATALOG_SPECS,
  DEFAULT_CATALOG_SONGS,
} from "./default-catalog";

let catalogVerifiedThisProcess = false;
let seedingInFlight: Promise<void> | null = null;

const LEGACY_GLOBAL_GENRE_MAP: Record<string, string> = {
  "Pop Latino / Balada": "Balada",
  "Electrónica / House": "House",
  "Pop / Disco": "Pop / Disco / 80s & 90s",
  "Pop Latino": "Latino",
  "Electrónica / Dance": "Electrónica",
};

/**
 * Siembra de forma idempotente y segura (>100 canciones reales por cada género)
 * en el catálogo global (tenantId = null) sin alterar canciones o datos existentes.
 */
export async function ensureDefaultMusicCatalog(forceCheck = false): Promise<void> {
  if (catalogVerifiedThisProcess && !forceCheck) {
    return;
  }

  if (seedingInFlight) {
    return seedingInFlight;
  }

  seedingInFlight = (async () => {
    try {
      // Unificar etiquetas antiguas del seed inicial (solo catálogo global tenantId = null)
      for (const [legacyGenre, unifiedGenre] of Object.entries(LEGACY_GLOBAL_GENRE_MAP)) {
        await prisma.song.updateMany({
          where: { tenantId: null, genre: legacyGenre },
          data: { genre: unifiedGenre },
        });
      }

      const grouped = await prisma.song.groupBy({
        by: ["genre"],
        where: { tenantId: null },
        _count: { id: true },
      });

      const countsByGenre = new Map<string, number>();
      for (const row of grouped) {
        if (row.genre) {
          countsByGenre.set(row.genre, row._count.id);
        }
      }

      const allGenresPopulated = ALL_GENRE_CATALOG_SPECS.every(
        (spec) => (countsByGenre.get(spec.genre) || 0) >= 100
      );

      if (allGenresPopulated) {
        catalogVerifiedThisProcess = true;
        return;
      }

      // 1. Cargar artistas existentes y crear únicamente los faltantes
      const existingArtists = await prisma.artist.findMany({
        select: { id: true, name: true },
      });
      const artistIdByName = new Map<string, string>();
      for (const a of existingArtists) {
        artistIdByName.set(a.name.trim().toLowerCase(), a.id);
      }

      const uniqueArtistNames = new Set<string>();
      for (const item of DEFAULT_CATALOG_SONGS) {
        uniqueArtistNames.add(item.artistName.trim());
      }

      const missingArtists: Array<{ name: string }> = [];
      for (const name of uniqueArtistNames) {
        if (!artistIdByName.has(name.toLowerCase())) {
          missingArtists.push({ name });
        }
      }

      if (missingArtists.length > 0) {
        const chunkSize = 100;
        for (let i = 0; i < missingArtists.length; i += chunkSize) {
          await prisma.artist.createMany({
            data: missingArtists.slice(i, i + chunkSize),
          });
        }

        const refreshedArtists = await prisma.artist.findMany({
          select: { id: true, name: true },
        });
        artistIdByName.clear();
        for (const a of refreshedArtists) {
          artistIdByName.set(a.name.trim().toLowerCase(), a.id);
        }
      }

      // 2. Evitar duplicados respecto al catálogo global existente
      const existingSongs = await prisma.song.findMany({
        where: { tenantId: null },
        select: { title: true, artistId: true, genre: true },
      });

      const existingKeys = new Set<string>();
      for (const s of existingSongs) {
        existingKeys.add(
          `${(s.genre || "").toLowerCase()}::${s.artistId || ""}::${s.title.trim().toLowerCase()}`
        );
      }

      const missingSongs: Array<{
        tenantId: null;
        artistId: string | null;
        title: string;
        durationSeconds: number;
        genre: string;
        bpm: number;
        key: string;
      }> = [];

      for (const item of DEFAULT_CATALOG_SONGS) {
        const artistId = artistIdByName.get(item.artistName.trim().toLowerCase()) || null;
        const k = `${item.genre.toLowerCase()}::${artistId || ""}::${item.title.trim().toLowerCase()}`;
        if (existingKeys.has(k)) continue;
        existingKeys.add(k);
        missingSongs.push({
          tenantId: null,
          artistId,
          title: item.title,
          durationSeconds: item.durationSeconds,
          genre: item.genre,
          bpm: item.bpm,
          key: item.key,
        });
      }

      if (missingSongs.length > 0) {
        const songChunkSize = 250;
        for (let i = 0; i < missingSongs.length; i += songChunkSize) {
          await prisma.song.createMany({
            data: missingSongs.slice(i, i + songChunkSize),
          });
        }
      }

      catalogVerifiedThisProcess = true;
    } catch (err) {
      console.error("[DEFAULT_MUSIC_CATALOG_SEED_ERROR]", err);
    } finally {
      seedingInFlight = null;
    }
  })();

  return seedingInFlight;
}
