import { CATALOG_PART_1, type GenreCatalogSpec } from "./catalog-data-part1";
import { CATALOG_PART_2 } from "./catalog-data-part2";

export type { GenreCatalogSpec };

export interface DefaultSongItem {
  title: string;
  artistName: string;
  genre: string;
  bpm: number;
  key: string;
  durationSeconds: number;
}

export interface DefaultPlaylistSpec {
  id: string;
  name: string;
  description: string;
  coverColor: string;
  icon: string;
  type: "DJ" | "KARAOKE" | "BOTH";
  tags: string[];
  songFilter: {
    genres?: string[];
    minBpm?: number;
    maxBpm?: number;
  };
}

export const ALL_GENRE_CATALOG_SPECS: GenreCatalogSpec[] = [
  ...CATALOG_PART_1,
  ...CATALOG_PART_2,
];

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildDefaultCatalogSongs(): DefaultSongItem[] {
  const result: DefaultSongItem[] = [];
  const seenPerGenre = new Set<string>();

  for (const spec of ALL_GENRE_CATALOG_SPECS) {
    const [minBpm, maxBpm] = spec.bpmRange;
    const [minDur, maxDur] = spec.durationRange;
    const bpmSpan = Math.max(1, maxBpm - minBpm + 1);
    const durSpan = Math.max(1, maxDur - minDur + 1);

    for (const [artistName, titles] of Object.entries(spec.artists)) {
      for (const title of titles) {
        const dedupeKey = `${spec.genre}::${artistName.toLowerCase()}::${title.toLowerCase()}`;
        if (seenPerGenre.has(dedupeKey)) continue;
        seenPerGenre.add(dedupeKey);

        const hash = deterministicHash(dedupeKey);
        const bpm = minBpm + (hash % bpmSpan);
        const durationSeconds = minDur + ((hash >>> 8) % durSpan);
        const key = spec.keys[hash % spec.keys.length] || "Am";

        result.push({
          title,
          artistName,
          genre: spec.genre,
          bpm,
          key,
          durationSeconds,
        });
      }
    }
  }

  return result;
}

export const DEFAULT_CATALOG_SONGS: DefaultSongItem[] = buildDefaultCatalogSongs();

export const DEFAULT_PLAYLISTS_SPEC: DefaultPlaylistSpec[] = [
  // Playlist por cada género (todas con >100 canciones)
  ...ALL_GENRE_CATALOG_SPECS.map((spec) => ({
    id: spec.playlistId,
    name: spec.playlistName,
    description: spec.playlistDescription,
    coverColor: spec.coverColor,
    icon: spec.icon,
    type: spec.type,
    tags: spec.tags,
    songFilter: {
      genres: [spec.genre],
    },
  })),
  // Colecciones temáticas combinadas (también con >100 canciones)
  {
    id: "pl-boliche-2026",
    name: "Boliche & Warm-Up DJ (Mega Mix)",
    description: "Selección energética de House, Electrónica, Techno y Pop Disco lista para prender la pista.",
    coverColor: "from-purple-600 to-indigo-700",
    icon: "disc",
    type: "DJ",
    tags: ["House", "Electrónica", "Techno", "Pista"],
    songFilter: {
      genres: ["House", "Electrónica", "Techno", "Pop / Disco / 80s & 90s"],
      minBpm: 115,
    },
  },
  {
    id: "pl-karaoke-inmortales",
    name: "Karaoke Hits Inmortales",
    description: "Los himnos más cantados en Balada, Bolero, Rock y Classic Rock.",
    coverColor: "from-pink-600 to-rose-700",
    icon: "mic",
    type: "KARAOKE",
    tags: ["Karaoke", "Balada", "Bolero", "Rock"],
    songFilter: {
      genres: ["Classic Rock / Karaoke", "Balada", "Bolero", "Rock en Español"],
    },
  },
  {
    id: "pl-brasil-baile",
    name: "Brasil Mix: Sertanejo & Piseiro",
    description: "Lo mejor del Sertanejo Universitário y Piseiro para fiestas y bares.",
    coverColor: "from-emerald-500 to-amber-500",
    icon: "flame",
    type: "BOTH",
    tags: ["Sertanejo", "Piseiro", "Brasil"],
    songFilter: {
      genres: ["Sertanejo", "Piseiro"],
    },
  },
];
