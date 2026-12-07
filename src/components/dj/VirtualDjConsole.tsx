"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from "react";
import {
  Play,
  Pause,
  Sliders,
  RotateCcw,
  RotateCw,
  Zap,
  Volume1,
  Volume2,
  VolumeX,
  Minus,
  Plus,
  Disc,
  Disc3,
  Music,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ArrowRight,
  Flame,
  Radio,
  Clock,
  Layers,
  Repeat,
  Headphones,
  CheckCircle2,
  Search,
  Youtube,
  ExternalLink,
  Trash2,
  Upload,
  FileAudio,
  Lock,
  Unlock,
  FastForward,
  Rewind,
  ListMusic,
  Columns,
  Maximize2,
  Minimize2,
  X,
  BookmarkPlus,
  BookmarkCheck,
  Loader2,
  Video,
  VideoOff,
  FileVideo,
  Shuffle,
  SkipForward,
} from "lucide-react";
import { calculateCrossfaderGains, djSoundEffects, webDjEngine, AudioLevels } from "@/lib/audio/dj-audio-engine";
import { MusicLibraryView, Song as LibSong } from "@/components/library/MusicLibraryView";
import { SaveToLibraryModal, SaveToLibraryData } from "@/components/library/SaveToLibraryModal";
import { extractYoutubeVideoId } from "@/lib/youtube/search";

interface SongRequestData {
  id: string;
  status: string;
  customTitle: string | null;
  customArtist: string | null;
  notes: string | null;
  tipAmountCents?: number;
  createdAt: string;
  table: { id: string; number: number; label: string };
  guestSession: { id: string; guestName: string | null } | null;
  song: {
    id: string;
    title: string;
    durationSeconds: number;
    genre: string | null;
    bpm: number | null;
    key: string | null;
    artist: { name: string } | null;
  } | null;
  youtubeVideoId?: string | null;
}

interface QueueEntryData {
  id: string;
  orderIndex: number;
  status: string;
  songRequest: SongRequestData;
  youtubeVideoId?: string | null;
}

export interface PendingDeckLoad {
  entry: QueueEntryData;
  targetDeck?: "AUTO" | "A" | "B";
  timestamp: number;
  autoPlay?: boolean;
}

export interface PlaybackSyncDetails {
  currentTime?: number;
  duration?: number;
  trackTitle?: string;
  trackArtist?: string;
  videoId?: string | null;
  fileUrl?: string | null;
  isVideo?: boolean;
}

interface VirtualDjConsoleProps {
  currentPlaying: QueueEntryData | null;
  queue: QueueEntryData[];
  pendingRequests: SongRequestData[];
  onPlayQueueEntry: (queueEntryId: string) => Promise<void>;
  onNextTrack: () => Promise<void>;
  showFeedback: (type: "success" | "error" | "info", text: string) => void;
  crossfaderValue: number;
  setCrossfaderValue: (val: number) => void;
  pendingDeckLoad?: PendingDeckLoad | null;
  onDeckLoaded?: () => void;
  onPlaybackControl?: (
    action: "PLAY" | "PAUSE" | "SEEK" | "ENDED",
    deckId?: "A" | "B",
    details?: PlaybackSyncDetails
  ) => void;
  isAutoPlayMode?: boolean;
  onToggleAutoPlay?: () => Promise<void> | void;
  nextTurnMode?: "DISABLED" | "SKIP_ON_TIMEOUT" | "AUTOPLAY_ON_TIMEOUT";
  onAcceptRequest?: (requestId: string) => Promise<void>;
  onRejectRequest?: (requestId: string, reason?: string) => Promise<void>;
  onLoadQueueEntry?: (
    entry: QueueEntryData,
    targetDeck?: "AUTO" | "A" | "B",
    shouldAutoPlay?: boolean
  ) => Promise<void>;
  onSkipQueueEntry?: (queueEntryId: string) => Promise<void>;
  onCallSinger?: (requestOrEntry?: any) => Promise<void>;
  zone?: "DJ" | "KARAOKE";
  personalMode?: boolean;
}

interface DeckPlayerProps {
  deckId: "A" | "B";
  videoId: string | null;
  isPlaying: boolean;
  effectiveVol: number;
  pitch: number;
  isLoading: boolean;
  isEjected: boolean;
  deckMode: "youtube" | "native";
  localFileName?: string | null;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  mediaRef?: React.RefObject<HTMLVideoElement | null>;
  isVideo?: boolean;
  onTimeUpdate?: () => void;
  onEnded?: () => void;
  onClearVideo?: () => void;
}

interface StableIframeProps {
  deckId: "A" | "B";
  videoId: string | null;
  isEjected: boolean;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  autoPlay?: boolean;
}

// Barra LED de Vúmetro de alta fidelidad para el mezclador de cabina
const VuMeterBar = memo(function VuMeterBar({
  peak,
  rms,
  channelColor = "purple",
}: {
  peak: number;
  rms: number;
  channelColor?: "purple" | "cyan" | "emerald";
}) {
  const segments = 10;
  const activeCount = Math.min(segments, Math.round(Math.max(peak, rms) * segments));

  return (
    <div className="flex flex-col-reverse gap-0.5 h-14 w-2.5 bg-zinc-950 p-0.5 rounded border border-zinc-800 shadow-inner">
      {Array.from({ length: segments }).map((_, idx) => {
        const isActive = idx < activeCount;
        let colorClass = "bg-zinc-800/40";
        if (isActive) {
          if (idx >= 8) colorClass = "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]";
          else if (idx >= 6) colorClass = "bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.8)]";
          else if (channelColor === "cyan") colorClass = "bg-cyan-400 shadow-[0_0_4px_rgba(34,211,238,0.7)]";
          else if (channelColor === "emerald") colorClass = "bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.7)]";
          else colorClass = "bg-purple-500 shadow-[0_0_4px_rgba(168,85,247,0.7)]";
        }
        return <div key={idx} className={`w-full flex-1 rounded-[1px] ${colorClass} transition-all duration-75`} />;
      })}
    </div>
  );
});

// Helpers compartidos para controlar de forma segura iframes de YouTube y elementos HTMLMediaElement
function sendYoutubeCommand(
  iframe: HTMLIFrameElement | null,
  func: string,
  args: any[] = []
) {
  if (!iframe?.contentWindow) return;
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({
        event: "command",
        func,
        args,
      }),
      "*"
    );
  } catch {
    // Ignorar fallos de postMessage
  }
}

function silenceYoutubeIframe(iframe: HTMLIFrameElement | null) {
  if (!iframe?.contentWindow) return;
  sendYoutubeCommand(iframe, "mute");
  sendYoutubeCommand(iframe, "setVolume", [0]);
  sendYoutubeCommand(iframe, "pauseVideo");
  sendYoutubeCommand(iframe, "stopVideo");
}

function resetNativeMediaElement(
  el: HTMLVideoElement | null,
  blobUrlToRevoke?: string | null
) {
  if (el) {
    try {
      el.pause();
      el.currentTime = 0;
      el.removeAttribute("src");
      el.load();
    } catch {
      // Ignorar errores al limpiar media nativo
    }
  }
  if (blobUrlToRevoke && blobUrlToRevoke.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(blobUrlToRevoke);
    } catch {
      // Ignorar si ya fue revocado
    }
  }
}

// Iframe estático y persistente para YouTube (Arquitectura Opción 1: Aislamiento Total sin desmontaje de DOM):
// Una vez que una bandeja carga un video por primera vez, el elemento <iframe> NUNCA se retira del DOM.
// Al expulsar / borrar la pista, el iframe se silencia, pausa, detiene y se oculta (opacity-0, -z-10) detrás del HUD vacío.
// Esto elimina por completo el defecto de Chromium donde la destrucción del nodo iframe reiniciaba el audio-pipeline de la otra bandeja.
const StableIframe = memo(
  function StableIframe({ deckId, videoId, isEjected, iframeRef }: StableIframeProps) {
    const hasMountedEverRef = useRef(false);
    const staticSrcRef = useRef<string>("");

    // Si hay un video real asignado y la bandeja no está expulsada, registrar que ya montó
    if (videoId && !isEjected) {
      hasMountedEverRef.current = true;
      // Solo se calcula la URL del iframe UNA SOLA VEZ en toda la vida del componente.
      // Siempre usamos autoplay=0 para evitar que una recarga del navegador dispare audio fantasma;
      // el arranque real lo controla loadVideoIntoIframe / onReady según el estado vivo de la bandeja.
      if (!staticSrcRef.current) {
        const originParam =
          typeof window !== "undefined" && window.location.origin
            ? `&origin=${encodeURIComponent(window.location.origin)}`
            : "";
        staticSrcRef.current = `https://www.youtube.com/embed/${videoId}?enablejsapi=1&autoplay=0&playsinline=1&controls=0&modestbranding=1&rel=0&widgetid=${
          deckId === "A" ? 1 : 2
        }${originParam}`;
      }
    }

    // Si la bandeja está vacía, expulsada o en modo nativo, ocultar visualmente pero mantener el nodo vivo en el DOM
    const isHidden = !videoId || isEjected;

    // Garantía reactiva: cada vez que el iframe quede oculto/expulsado, silenciar y detener cualquier audio residual
    useEffect(() => {
      if (isHidden && iframeRef.current) {
        silenceYoutubeIframe(iframeRef.current);
      }
    }, [isHidden, iframeRef]);

    // En arranque en frío (pantalla recién iniciada antes de cargar cualquier canción), no montar todavía
    if (!hasMountedEverRef.current) {
      return null;
    }

    const sendListeningHandshake = (el: HTMLIFrameElement | null) => {
      if (!el?.contentWindow) return;
      const widgetId = deckId === "A" ? 1 : 2;
      try {
        el.contentWindow.postMessage(
          JSON.stringify({ event: "listening", id: widgetId, channel: "widget" }),
          "*"
        );
        el.contentWindow.postMessage(
          JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }),
          "*"
        );
        el.contentWindow.postMessage(
          JSON.stringify({ event: "command", func: "addEventListener", args: ["onError"] }),
          "*"
        );
      } catch {}
    };

    return (
      <iframe
        ref={iframeRef}
        id={`deck-${deckId.toLowerCase()}-iframe`}
        src={staticSrcRef.current}
        title={`Deck ${deckId} Audio Player`}
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={(e) => {
          const el = e.currentTarget;
          sendListeningHandshake(el);
          setTimeout(() => sendListeningHandshake(el), 350);
          setTimeout(() => sendListeningHandshake(el), 1000);
        }}
        className={`w-full h-full border-0 transition-opacity duration-200 ${
          isHidden
            ? "opacity-0 pointer-events-none -z-10 absolute inset-0"
            : "opacity-100 pointer-events-auto relative z-0"
        }`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      />
    );
  },
  (prev, next) =>
    prev.deckId === next.deckId &&
    prev.videoId === next.videoId &&
    prev.isEjected === next.isEjected &&
    prev.autoPlay === next.autoPlay
);


// Componente de reproductor 100% aislado y memoizado.
// Soporta tanto reproducción nativa Web Audio API como YouTube con cero interferencias cruzadas.
const DeckPlayer = memo(
  function DeckPlayer({
    deckId,
    videoId,
    isPlaying,
    effectiveVol,
    pitch,
    isLoading,
    isEjected,
    deckMode,
    localFileName,
    iframeRef,
    mediaRef,
    isVideo = false,
    onTimeUpdate,
    onEnded,
    onClearVideo,
  }: DeckPlayerProps) {
    const isA = deckId === "A";
    const borderColor = isA ? "border-purple-500/40" : "border-cyan-500/40";
    const textColor = isA ? "text-purple-300" : "text-cyan-300";
    const spinnerColor = isA ? "text-purple-400" : "text-cyan-400";
    const emptyText = isA
      ? "Bandeja A vacía — Carga desde cola, YouTube o arrastra MP4 / MP3"
      : "Bandeja B vacía — Carga desde cola, YouTube o arrastra MP4 / MP3";
    const chLabel = isA ? "CH 1" : "CH 2";
    const hasActiveTrack = (deckMode === "native" || Boolean(videoId)) && !isEjected;

    return (
      <div
        className={`relative aspect-video h-28 sm:h-32 w-full rounded-xl overflow-hidden border ${borderColor} bg-black shadow-inner`}
      >
        {/* Elemento de Video / Audio Nativo Web Media & Web Audio API (Siempre montado para preservar grafo) */}
        {mediaRef && (
          <video
            ref={mediaRef}
            playsInline
            crossOrigin="anonymous"
            onTimeUpdate={onTimeUpdate}
            onEnded={onEnded}
            className={`w-full h-full object-contain bg-black ${
              deckMode === "native" && hasActiveTrack && isVideo ? "block" : "hidden"
            }`}
          />
        )}

        {deckMode === "native" && hasActiveTrack ? (
          isVideo ? (
            /* Badge de Video MP4 para VJ */
            <div className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-xs text-[9px] font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1 z-10 pointer-events-none">
              <Video className="w-2.5 h-2.5 text-amber-400" />
              <span>MP4 VIDEO VJ</span>
            </div>
          ) : (
            /* Visualizador de Alta Fidelidad Nativo Web Audio API */
            <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-gradient-to-br from-zinc-950 via-zinc-900 to-black relative overflow-hidden select-none">
              {/* Anillos giratorios de vinilo digital */}
              <div className="absolute inset-0 opacity-20 flex items-center justify-center pointer-events-none">
                <div
                  className={`w-40 h-40 rounded-full border border-dashed ${borderColor} ${
                    isPlaying ? "animate-spin [animation-duration:8s]" : ""
                  }`}
                />
                <div
                  className={`absolute w-24 h-24 rounded-full border ${borderColor} ${
                    isPlaying ? "animate-pulse" : ""
                  }`}
                />
              </div>

              <div className="relative z-10 flex flex-col items-center gap-1.5 text-center px-4 w-full">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${
                      isA
                        ? "bg-purple-950 text-purple-300 border border-purple-800"
                        : "bg-cyan-950 text-cyan-300 border border-cyan-800"
                    }`}
                  >
                    <Zap className="w-2.5 h-2.5" />
                    WEB AUDIO API 44.1kHz
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 text-emerald-400 text-[9px] font-mono font-bold border border-zinc-700">
                    0 LATENCIA
                  </span>
                </div>
                <p className="text-xs font-bold text-white truncate max-w-[220px]">
                  {localFileName || "Pista Local (Web Audio)"}
                </p>
                {/* Espectro de barras animado */}
                <div className="flex items-end justify-center gap-1 h-4 mt-0.5">
                  {Array.from({ length: 16 }).map((_, i) => {
                    const barH = isPlaying ? Math.max(3, (Math.sin(i * 0.5 + 1) + 1) * 6 + 3) : 2;
                    return (
                      <div
                        key={i}
                        style={{ height: `${barH}px` }}
                        className={`w-1 rounded-full ${
                          isA ? "bg-purple-400" : "bg-cyan-400"
                        } transition-all duration-75`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )
        ) : null}

        {/* Iframe aislado y persistente de YouTube (Opción 1): Permanece montado en el DOM para evitar que Chromium resetee la otra bandeja */}
        <StableIframe
          key={`stable-iframe-${deckId}`}
          deckId={deckId}
          videoId={videoId}
          isEjected={isEjected || deckMode === "native"}
          iframeRef={iframeRef}
          autoPlay={isPlaying}
        />

        {/* Overlay HUD cuando hay pista activa */}
        {hasActiveTrack && (
          <div className="absolute top-1.5 left-2 right-2 flex items-center justify-between pointer-events-none z-10">
            <span
              className={`px-2 py-0.5 rounded bg-black/80 ${textColor} text-[9px] font-mono font-bold border ${borderColor} backdrop-blur-xs`}
            >
              {chLabel} &bull; VOL: {effectiveVol}%
            </span>
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <span
                className={`px-2 py-0.5 rounded text-[9px] font-bold backdrop-blur-xs ${
                  isPlaying
                    ? isA
                      ? "bg-emerald-950/80 text-emerald-400 border border-emerald-500/40"
                      : "bg-cyan-950/80 text-cyan-400 border border-cyan-500/40"
                    : "bg-zinc-900/80 text-zinc-400 border border-zinc-700"
                }`}
              >
                {isPlaying ? "▶ PLAYING" : "⏸ PAUSED"}
              </span>
            </div>
          </div>
        )}

        {/* Overlay cuando está vacía o cargando */}
        {!hasActiveTrack && (
          <div
            className={`absolute inset-0 z-10 flex flex-col items-center justify-center p-3 ${spinnerColor} bg-zinc-950/90 space-y-1 text-center`}
          >
            {isLoading ? (
              <>
                <Disc3 className={`w-6 h-6 animate-spin ${spinnerColor}`} />
                <span className="text-[11px] font-bold">
                  {isA ? "Buscando audio en YouTube..." : "Cargando audio desde YouTube..."}
                </span>
              </>
            ) : (
              <>
                <Music className="w-6 h-6 text-zinc-600" />
                <span className="text-[11px] text-zinc-400">{emptyText}</span>
              </>
            )}
          </div>
        )}
      </div>
    );
  },
  (prev, next) => {
    return (
      prev.deckId === next.deckId &&
      prev.videoId === next.videoId &&
      prev.isPlaying === next.isPlaying &&
      prev.effectiveVol === next.effectiveVol &&
      prev.pitch === next.pitch &&
      prev.isLoading === next.isLoading &&
      prev.isEjected === next.isEjected &&
      prev.deckMode === next.deckMode &&
      prev.localFileName === next.localFileName
    );
  }
);

export default function VirtualDjConsole({
  currentPlaying,
  queue,
  pendingRequests,
  onPlayQueueEntry,
  onNextTrack,
  showFeedback,
  crossfaderValue,
  setCrossfaderValue,
  pendingDeckLoad,
  onDeckLoaded,
  onPlaybackControl,
  isAutoPlayMode = false,
  onToggleAutoPlay,
  nextTurnMode = "DISABLED",
  onAcceptRequest,
  onRejectRequest,
  onLoadQueueEntry,
  onSkipQueueEntry,
  onCallSinger,
  zone = "DJ",
  personalMode = false,
}: VirtualDjConsoleProps) {
  // ==================== MASTER AUDIO CABINA STATE ====================
  const [isMasterMuted, setIsMasterMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(100);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [isCockpitLocked, setIsCockpitLocked] = useState(false);
  const [isAutoDjDrawerOpen, setIsAutoDjDrawerOpen] = useState(false);
  const [deckControlTabA, setDeckControlTabA] = useState<"MIX" | "PADS">("MIX");
  const [deckControlTabB, setDeckControlTabB] = useState<"MIX" | "PADS">("MIX");

  // ==================== DECK A STATE ====================
  const [isEjectedA, setIsEjectedA] = useState(false);
  const [deckTrackA, setDeckTrackA] = useState<SongRequestData | null>(() => currentPlaying?.songRequest || null);
  const [manualTrackA, setManualTrackA] = useState<SongRequestData | null>(null);
  const [isPlayingA, setIsPlayingA] = useState(false);
  const [playbackSecondsA, setPlaybackSecondsA] = useState(0);
  const [pitchA, setPitchA] = useState(0); // -8% a +8%
  const [cuePointA, setCuePointA] = useState(0);
  const [isKeyLockA, setIsKeyLockA] = useState(true);
  const [activeLoopA, setActiveLoopA] = useState<number | null>(null);
  const [hotCuesA, setHotCuesA] = useState<Record<number, number>>({ 1: 0, 2: 30, 3: 60, 4: 90 });
  const [gainA, setGainA] = useState(100);
  const [eqHiA, setEqHiA] = useState(0);
  const [eqMidA, setEqMidA] = useState(0);
  const [eqLowA, setEqLowA] = useState(0);
  const [bassKillA, setBassKillA] = useState(false);
  const [channelVolA, setChannelVolA] = useState(100);
  const [isPflA, setIsPflA] = useState(false);
  const [videoIdA, setVideoIdA] = useState<string | null>(null);
  const [isLoadingVideoA, setIsLoadingVideoA] = useState(false);
  const iframeRefA = useRef<HTMLIFrameElement | null>(null);
  const [isSelectorOpenA, setIsSelectorOpenA] = useState(false);
  const [searchQueryA, setSearchQueryA] = useState("");
  const [searchResultsA, setSearchResultsA] = useState<any[]>([]);
  const [isSearchingA, setIsSearchingA] = useState(false);
  const searchRequestIdA = useRef(0);

  // ==================== DECK B STATE ====================
  const [isEjectedB, setIsEjectedB] = useState(false);
  const [selectedQueueIdB, setSelectedQueueIdB] = useState<string | null>(null);
  const [deckTrackB, setDeckTrackB] = useState<SongRequestData | null>(null);
  const [deckQueueEntryIdB, setDeckQueueEntryIdB] = useState<string | null>(null);
  const [manualTrackB, setManualTrackB] = useState<SongRequestData | null>(null);
  const [isPlayingB, setIsPlayingB] = useState(false);
  const [playbackSecondsB, setPlaybackSecondsB] = useState(0);
  const [pitchB, setPitchB] = useState(0); // -8% a +8%
  const [cuePointB, setCuePointB] = useState(0);
  const [isKeyLockB, setIsKeyLockB] = useState(true);
  const [isSyncedB, setIsSyncedB] = useState(false);
  const [activeLoopB, setActiveLoopB] = useState<number | null>(null);
  const [hotCuesB, setHotCuesB] = useState<Record<number, number>>({ 1: 0, 2: 15, 3: 45, 4: 75 });
  const [gainB, setGainB] = useState(100);
  const [eqHiB, setEqHiB] = useState(0);
  const [eqMidB, setEqMidB] = useState(0);
  const [eqLowB, setEqLowB] = useState(0);
  const [bassKillB, setBassKillB] = useState(false);
  const [channelVolB, setChannelVolB] = useState(100);
  const [isPflB, setIsPflB] = useState(true);
  const [isSelectorOpenB, setIsSelectorOpenB] = useState(false);
  const [videoIdB, setVideoIdB] = useState<string | null>(null);
  const [isLoadingVideoB, setIsLoadingVideoB] = useState(false);
  const iframeRefB = useRef<HTMLIFrameElement | null>(null);
  const [searchQueryB, setSearchQueryB] = useState("");
  const [searchResultsB, setSearchResultsB] = useState<any[]>([]);
  const [isSearchingB, setIsSearchingB] = useState(false);
  const searchRequestIdB = useRef(0);

  // ==================== NATIVE WEB AUDIO API ENGINE ====================
  const [deckModeA, setDeckModeA] = useState<"youtube" | "native">("youtube");
  const [deckModeB, setDeckModeB] = useState<"youtube" | "native">("youtube");
  const [localAudioUrlA, setLocalAudioUrlA] = useState<string | null>(null);
  const [localAudioUrlB, setLocalAudioUrlB] = useState<string | null>(null);
  const [localAudioNameA, setLocalAudioNameA] = useState<string | null>(null);
  const [localAudioNameB, setLocalAudioNameB] = useState<string | null>(null);
  const [isDraggingA, setIsDraggingA] = useState(false);
  const [isDraggingB, setIsDraggingB] = useState(false);
  const audioRefA = useRef<HTMLVideoElement | null>(null);
  const audioRefB = useRef<HTMLVideoElement | null>(null);
  const [isVideoA, setIsVideoA] = useState(false);
  const [isVideoB, setIsVideoB] = useState(false);
  const fileInputRefA = useRef<HTMLInputElement | null>(null);
  const fileInputRefB = useRef<HTMLInputElement | null>(null);

  // Flags y Refs de estado y aislamiento absoluto de bandejas
  const isClearingDeckRef = useRef(false);
  const isPlayingARef = useRef(isPlayingA);
  const isPlayingBRef = useRef(isPlayingB);
  const playbackSecondsARef = useRef(playbackSecondsA);
  const playbackSecondsBRef = useRef(playbackSecondsB);

  useEffect(() => {
    isPlayingARef.current = isPlayingA;
  }, [isPlayingA]);

  useEffect(() => {
    isPlayingBRef.current = isPlayingB;
  }, [isPlayingB]);

  useEffect(() => {
    playbackSecondsARef.current = playbackSecondsA;
  }, [playbackSecondsA]);

  useEffect(() => {
    playbackSecondsBRef.current = playbackSecondsB;
  }, [playbackSecondsB]);

  const videoIdARef = useRef(videoIdA);
  const videoIdBRef = useRef(videoIdB);
  const isEjectedARef = useRef(isEjectedA);
  const isEjectedBRef = useRef(isEjectedB);
  const deckModeARef = useRef(deckModeA);
  const deckModeBRef = useRef(deckModeB);
  videoIdARef.current = videoIdA;
  videoIdBRef.current = videoIdB;
  isEjectedARef.current = isEjectedA;
  isEjectedBRef.current = isEjectedB;
  deckModeARef.current = deckModeA;
  deckModeBRef.current = deckModeB;

  // Vúmetros estéreo en tiempo real
  const [vuLevelsA, setVuLevelsA] = useState<AudioLevels>({ peak: 0, rms: 0 });
  const [vuLevelsB, setVuLevelsB] = useState<AudioLevels>({ peak: 0, rms: 0 });
  const [vuLevelsMaster, setVuLevelsMaster] = useState<AudioLevels>({ peak: 0, rms: 0 });

  // ==================== AUTO-ENGANCHE / TRANSITION ENGINE ====================
  const [isEnganchando, setIsEnganchando] = useState(false);
  const [engancheDirection, setEngancheDirection] = useState<"A_TO_B" | "B_TO_A">("A_TO_B");
  const [transitionDuration, setTransitionDuration] = useState<4 | 8 | 16>(8); // beats (aprox 3s, 6s, 12s)
  const [transitionProgress, setTransitionProgress] = useState(0); // 0 a 100%
  const engancheIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // ==================== BEAT TICK ANIMATION & PHASE ====================
  const [beatPhase, setBeatPhase] = useState(1); // 1, 2, 3, 4

  // ==================== REAL VINYL TURNTABLE & NUDGE ENGINE ====================
  const platterRefA = useRef<HTMLDivElement | null>(null);
  const platterRefB = useRef<HTMLDivElement | null>(null);
  const platterAngleRefA = useRef<number>(0);
  const platterAngleRefB = useRef<number>(0);

  const [vinylActionA, setVinylActionA] = useState<"IDLE" | "REWIND" | "FORWARD" | "SPINBACK" | "SCRATCH">("IDLE");
  const [vinylActionB, setVinylActionB] = useState<"IDLE" | "REWIND" | "FORWARD" | "SPINBACK" | "SCRATCH">("IDLE");

  const isSpinbackingARef = useRef(false);
  const isSpinbackingBRef = useRef(false);
  const isPlatterTouchingARef = useRef(false);
  const isPlatterTouchingBRef = useRef(false);

  const continuousNudgeIntervalRefA = useRef<NodeJS.Timeout | null>(null);
  const continuousNudgeIntervalRefB = useRef<NodeJS.Timeout | null>(null);

  const platterLastAngleARef = useRef<number>(0);
  const platterLastAngleBRef = useRef<number>(0);
  const lastScratchSoundTimeARef = useRef<number>(0);
  const lastScratchSoundTimeBRef = useRef<number>(0);

  // ==================== IN-CONSOLE MUSIC LIBRARY (SIN PAUSAR AUDIO) ====================
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [libraryViewMode, setLibraryViewMode] = useState<"drawer" | "split">("drawer");
  const [libraryTargetDeckHint, setLibraryTargetDeckHint] = useState<"A" | "B" | null>(null);

  // ==================== AUTO-BIBLIOTECA (ALEATORIO O GÉNERO ESPECÍFICO + PRIORIDAD PEDIDOS) ====================
  const [autoLibraryEnabled, setAutoLibraryEnabled] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("cynko_dj_auto_library_enabled");
      if (saved === "false") return false;
      if (saved === "true") return true;
    }
    return true;
  });
  const [autoLibraryGenre, setAutoLibraryGenre] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("cynko_dj_auto_library_genre") || "RANDOM";
    }
    return "RANDOM";
  });
  const [autoLibrarySongs, setAutoLibrarySongs] = useState<LibSong[]>([]);
  const [autoLibraryGenres, setAutoLibraryGenres] = useState<Array<{ name: string; count: number }>>([]);
  const [loadingAutoLibrary, setLoadingAutoLibrary] = useState(false);
  const recentlyPlayedLibIdsRef = useRef<string[]>([]);

  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const pendingRequestsRef = useRef(pendingRequests);
  useEffect(() => {
    pendingRequestsRef.current = pendingRequests;
  }, [pendingRequests]);

  const onAcceptRequestRef = useRef(onAcceptRequest);
  useEffect(() => {
    onAcceptRequestRef.current = onAcceptRequest;
  }, [onAcceptRequest]);

  const autoLibraryEnabledRef = useRef(autoLibraryEnabled);
  useEffect(() => {
    autoLibraryEnabledRef.current = autoLibraryEnabled;
    if (typeof window !== "undefined") {
      localStorage.setItem("cynko_dj_auto_library_enabled", String(autoLibraryEnabled));
    }
  }, [autoLibraryEnabled]);

  const autoLibraryGenreRef = useRef(autoLibraryGenre);
  useEffect(() => {
    autoLibraryGenreRef.current = autoLibraryGenre;
    recentlyPlayedLibIdsRef.current = [];
    if (typeof window !== "undefined") {
      localStorage.setItem("cynko_dj_auto_library_genre", autoLibraryGenre);
    }
  }, [autoLibraryGenre]);

  const autoLibrarySongsRef = useRef<LibSong[]>(autoLibrarySongs);
  useEffect(() => {
    autoLibrarySongsRef.current = autoLibrarySongs;
  }, [autoLibrarySongs]);

  const playNextAutoLibraryRef = useRef<(preferredDeck?: "A" | "B") => boolean>(() => false);

  const fetchAutoLibraryCatalog = useCallback(async () => {
    if (personalMode) return;
    setLoadingAutoLibrary(true);
    try {
      const res = await fetch("/api/v1/library", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const songsList: LibSong[] = json?.data?.songs || json?.songs || [];
      const genresList: Array<{ name: string; count: number }> = (json?.data?.genres || json?.genres || []).filter(
        (g: any) => g && g.name && (g.count ?? 0) > 0
      );
      setAutoLibrarySongs(songsList);
      setAutoLibraryGenres(genresList);
    } catch {
      // Silencioso si no hay catálogo todavía
    } finally {
      setLoadingAutoLibrary(false);
    }
  }, [personalMode]);

  useEffect(() => {
    fetchAutoLibraryCatalog();
  }, [fetchAutoLibraryCatalog]);

  const prevLibraryOpenRef = useRef(false);
  useEffect(() => {
    if (prevLibraryOpenRef.current && !isLibraryOpen) {
      fetchAutoLibraryCatalog();
    }
    prevLibraryOpenRef.current = isLibraryOpen;
  }, [isLibraryOpen, fetchAutoLibraryCatalog]);

  // ==================== IN-CONSOLE ORDERS & QUEUE (CABINA FIJADA) ====================
  const [isOrdersQueueOpen, setIsOrdersQueueOpen] = useState(false);
  const [ordersQueueActiveTab, setOrdersQueueActiveTab] = useState<"ALL" | "REQUESTS" | "QUEUE">("ALL");
  const [orderActionLoadingId, setOrderActionLoadingId] = useState<string | null>(null);

  // ==================== GUARDAR EN BIBLIOTECA (TRACKS EN REPRODUCCIÓN) ====================
  const [savingDeckA, setSavingDeckA] = useState(false);
  const [savedDeckA, setSavedDeckA] = useState(false);
  const [savingDeckB, setSavingDeckB] = useState(false);
  const [savedDeckB, setSavedDeckB] = useState(false);

  // ==================== 2-TOUCH SAFETY: CROSSFADER & RESET ====================
  const [isCrossfaderActive, setIsCrossfaderActive] = useState(false);
  const crossfaderTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Ref y animador suave del Crossfader hacia la bandeja activa
  const crossfaderValueRef = useRef(crossfaderValue);
  useEffect(() => {
    crossfaderValueRef.current = crossfaderValue;
  }, [crossfaderValue]);

  const crossfaderAnimRef = useRef<NodeJS.Timeout | null>(null);

  const animateCrossfaderTo = useCallback((target: number, durationMs = 600) => {
    if (crossfaderAnimRef.current) {
      clearInterval(crossfaderAnimRef.current);
      crossfaderAnimRef.current = null;
    }
    const startVal = crossfaderValueRef.current;
    if (Math.abs(startVal - target) < 1) {
      setCrossfaderValue(target);
      return;
    }
    const intervalMs = 25;
    const totalSteps = Math.max(1, Math.round(durationMs / intervalMs));
    let step = 0;

    crossfaderAnimRef.current = setInterval(() => {
      step++;
      const progress = Math.min(1, step / totalSteps);
      const nextVal = Math.round(startVal + (target - startVal) * progress);
      setCrossfaderValue(nextVal);

      if (step >= totalSteps) {
        if (crossfaderAnimRef.current) {
          clearInterval(crossfaderAnimRef.current);
          crossfaderAnimRef.current = null;
        }
        setCrossfaderValue(target);
      }
    }, intervalMs);
  }, [setCrossfaderValue]);

  // Guardias de debounce y referencias para fin de pista en Decks A y B
  const isEndingARef = useRef(false);
  const isEndingBRef = useRef(false);
  const handleDeckAEndedRef = useRef<() => void>(() => {});
  const handleDeckBEndedRef = useRef<() => void>(() => {});

  const resetCrossfaderTimer = () => {
    if (crossfaderTimerRef.current) clearTimeout(crossfaderTimerRef.current);
    crossfaderTimerRef.current = setTimeout(() => {
      setIsCrossfaderActive(false);
    }, 6000); // 6s de inactividad antes de re-bloquear
  };

  const handleActivateCrossfader = () => {
    setIsCrossfaderActive(true);
    resetCrossfaderTimer();
  };

  // ==================== 2-TOUCH SAFETY: PITCH FADERS A & B ====================
  const [isPitchActiveA, setIsPitchActiveA] = useState(false);
  const pitchTimerARef = useRef<NodeJS.Timeout | null>(null);

  const resetPitchTimerA = () => {
    if (pitchTimerARef.current) clearTimeout(pitchTimerARef.current);
    pitchTimerARef.current = setTimeout(() => {
      setIsPitchActiveA(false);
    }, 6000); // 6s de inactividad antes de re-bloquear
  };

  const handleActivatePitchA = () => {
    setIsPitchActiveA(true);
    resetPitchTimerA();
  };

  const [isPitchActiveB, setIsPitchActiveB] = useState(false);
  const pitchTimerBRef = useRef<NodeJS.Timeout | null>(null);

  const resetPitchTimerB = () => {
    if (pitchTimerBRef.current) clearTimeout(pitchTimerBRef.current);
    pitchTimerBRef.current = setTimeout(() => {
      setIsPitchActiveB(false);
    }, 6000); // 6s de inactividad antes de re-bloquear
  };

  const handleActivatePitchB = () => {
    setIsPitchActiveB(true);
    resetPitchTimerB();
  };

  // 1. Reset Pitch Deck A (2 toques síncronos: 1° activar, 2° acción)
  const resetArmedPitchARef = useRef(false);
  const [resetArmedPitchA, setResetArmedPitchA] = useState(false);
  const [resetSuccessPitchA, setResetSuccessPitchA] = useState(false);
  const resetTimerPitchARef = useRef<NodeJS.Timeout | null>(null);

  const handleResetPitchA = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!resetArmedPitchARef.current) {
      // 1er toque: Activar
      resetArmedPitchARef.current = true;
      setResetArmedPitchA(true);
      if (resetTimerPitchARef.current) clearTimeout(resetTimerPitchARef.current);
      resetTimerPitchARef.current = setTimeout(() => {
        resetArmedPitchARef.current = false;
        setResetArmedPitchA(false);
      }, 4000);
    } else {
      // 2do toque: Acción
      if (resetTimerPitchARef.current) clearTimeout(resetTimerPitchARef.current);
      resetArmedPitchARef.current = false;
      setResetArmedPitchA(false);
      setPitchA(0);
      setResetSuccessPitchA(true);
      setTimeout(() => setResetSuccessPitchA(false), 1500);
    }
  };

  // 2. Reset Pitch Deck B (2 toques síncronos: 1° activar, 2° acción)
  const resetArmedPitchBRef = useRef(false);
  const [resetArmedPitchB, setResetArmedPitchB] = useState(false);
  const [resetSuccessPitchB, setResetSuccessPitchB] = useState(false);
  const resetTimerPitchBRef = useRef<NodeJS.Timeout | null>(null);

  const handleResetPitchB = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!resetArmedPitchBRef.current) {
      // 1er toque: Activar
      resetArmedPitchBRef.current = true;
      setResetArmedPitchB(true);
      if (resetTimerPitchBRef.current) clearTimeout(resetTimerPitchBRef.current);
      resetTimerPitchBRef.current = setTimeout(() => {
        resetArmedPitchBRef.current = false;
        setResetArmedPitchB(false);
      }, 4000);
    } else {
      // 2do toque: Acción
      if (resetTimerPitchBRef.current) clearTimeout(resetTimerPitchBRef.current);
      resetArmedPitchBRef.current = false;
      setResetArmedPitchB(false);
      setPitchB(0);
      setIsSyncedB(false);
      setResetSuccessPitchB(true);
      setTimeout(() => setResetSuccessPitchB(false), 1500);
    }
  };

  // ==================== 2-TOUCH TEMPO ADJUST (SUBIR / BAJAR TIEMPO) ====================
  // Deck A: Subir Tiempo (+0.5% pitch)
  const pitchUpArmedARef = useRef(false);
  const [pitchUpArmedA, setPitchUpArmedA] = useState(false);
  const [pitchUpSuccessA, setPitchUpSuccessA] = useState(false);
  const pitchUpTimerARef = useRef<NodeJS.Timeout | null>(null);

  const handlePitchUpA = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (pitchDownArmedARef.current) {
      pitchDownArmedARef.current = false;
      setPitchDownArmedA(false);
      if (pitchDownTimerARef.current) clearTimeout(pitchDownTimerARef.current);
    }
    if (!pitchUpArmedARef.current) {
      // 1er toque: Armar / Activar
      pitchUpArmedARef.current = true;
      setPitchUpArmedA(true);
      if (pitchUpTimerARef.current) clearTimeout(pitchUpTimerARef.current);
      pitchUpTimerARef.current = setTimeout(() => {
        pitchUpArmedARef.current = false;
        setPitchUpArmedA(false);
      }, 3500);
    } else {
      // 2do toque: Ejecutar acción
      if (pitchUpTimerARef.current) clearTimeout(pitchUpTimerARef.current);
      pitchUpArmedARef.current = false;
      setPitchUpArmedA(false);
      setPitchA((prev) => Math.min(8, Number((prev + 0.5).toFixed(1))));
      resetPitchTimerA();
      setPitchUpSuccessA(true);
      setTimeout(() => setPitchUpSuccessA(false), 1200);
    }
  };

  // Deck A: Bajar Tiempo (-0.5% pitch)
  const pitchDownArmedARef = useRef(false);
  const [pitchDownArmedA, setPitchDownArmedA] = useState(false);
  const [pitchDownSuccessA, setPitchDownSuccessA] = useState(false);
  const pitchDownTimerARef = useRef<NodeJS.Timeout | null>(null);

  const handlePitchDownA = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (pitchUpArmedARef.current) {
      pitchUpArmedARef.current = false;
      setPitchUpArmedA(false);
      if (pitchUpTimerARef.current) clearTimeout(pitchUpTimerARef.current);
    }
    if (!pitchDownArmedARef.current) {
      // 1er toque: Armar / Activar
      pitchDownArmedARef.current = true;
      setPitchDownArmedA(true);
      if (pitchDownTimerARef.current) clearTimeout(pitchDownTimerARef.current);
      pitchDownTimerARef.current = setTimeout(() => {
        pitchDownArmedARef.current = false;
        setPitchDownArmedA(false);
      }, 3500);
    } else {
      // 2do toque: Ejecutar acción
      if (pitchDownTimerARef.current) clearTimeout(pitchDownTimerARef.current);
      pitchDownArmedARef.current = false;
      setPitchDownArmedA(false);
      setPitchA((prev) => Math.max(-8, Number((prev - 0.5).toFixed(1))));
      resetPitchTimerA();
      setPitchDownSuccessA(true);
      setTimeout(() => setPitchDownSuccessA(false), 1200);
    }
  };

  // Deck B: Subir Tiempo (+0.5% pitch)
  const pitchUpArmedBRef = useRef(false);
  const [pitchUpArmedB, setPitchUpArmedB] = useState(false);
  const [pitchUpSuccessB, setPitchUpSuccessB] = useState(false);
  const pitchUpTimerBRef = useRef<NodeJS.Timeout | null>(null);

  const handlePitchUpB = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (pitchDownArmedBRef.current) {
      pitchDownArmedBRef.current = false;
      setPitchDownArmedB(false);
      if (pitchDownTimerBRef.current) clearTimeout(pitchDownTimerBRef.current);
    }
    if (!pitchUpArmedBRef.current) {
      // 1er toque: Armar / Activar
      pitchUpArmedBRef.current = true;
      setPitchUpArmedB(true);
      if (pitchUpTimerBRef.current) clearTimeout(pitchUpTimerBRef.current);
      pitchUpTimerBRef.current = setTimeout(() => {
        pitchUpArmedBRef.current = false;
        setPitchUpArmedB(false);
      }, 3500);
    } else {
      // 2do toque: Ejecutar acción
      if (pitchUpTimerBRef.current) clearTimeout(pitchUpTimerBRef.current);
      pitchUpArmedBRef.current = false;
      setPitchUpArmedB(false);
      setPitchB((prev) => Math.min(8, Number((prev + 0.5).toFixed(1))));
      setIsSyncedB(false);
      resetPitchTimerB();
      setPitchUpSuccessB(true);
      setTimeout(() => setPitchUpSuccessB(false), 1200);
    }
  };

  // Deck B: Bajar Tiempo (-0.5% pitch)
  const pitchDownArmedBRef = useRef(false);
  const [pitchDownArmedB, setPitchDownArmedB] = useState(false);
  const [pitchDownSuccessB, setPitchDownSuccessB] = useState(false);
  const pitchDownTimerBRef = useRef<NodeJS.Timeout | null>(null);

  const handlePitchDownB = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (pitchUpArmedBRef.current) {
      pitchUpArmedBRef.current = false;
      setPitchUpArmedB(false);
      if (pitchUpTimerBRef.current) clearTimeout(pitchUpTimerBRef.current);
    }
    if (!pitchDownArmedBRef.current) {
      // 1er toque: Armar / Activar
      pitchDownArmedBRef.current = true;
      setPitchDownArmedB(true);
      if (pitchDownTimerBRef.current) clearTimeout(pitchDownTimerBRef.current);
      pitchDownTimerBRef.current = setTimeout(() => {
        pitchDownArmedBRef.current = false;
        setPitchDownArmedB(false);
      }, 3500);
    } else {
      // 2do toque: Ejecutar acción
      if (pitchDownTimerBRef.current) clearTimeout(pitchDownTimerBRef.current);
      pitchDownArmedBRef.current = false;
      setPitchDownArmedB(false);
      setPitchB((prev) => Math.max(-8, Number((prev - 0.5).toFixed(1))));
      setIsSyncedB(false);
      resetPitchTimerB();
      setPitchDownSuccessB(true);
      setTimeout(() => setPitchDownSuccessB(false), 1200);
    }
  };

  // 3. Reset / Centrar Crossfader (2 toques síncronos: 1° activar, 2° acción)
  const resetCrossfaderArmedRef = useRef(false);
  const [resetCrossfaderArmed, setResetCrossfaderArmed] = useState(false);
  const [resetCrossfaderSuccess, setResetCrossfaderSuccess] = useState(false);
  const resetCrossfaderTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleResetCrossfader = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    // Asegurar que el crossfader también se active
    if (!isCrossfaderActive) {
      setIsCrossfaderActive(true);
      resetCrossfaderTimer();
    }

    if (!resetCrossfaderArmedRef.current) {
      // 1er toque: Activar
      resetCrossfaderArmedRef.current = true;
      setResetCrossfaderArmed(true);
      if (resetCrossfaderTimerRef.current) clearTimeout(resetCrossfaderTimerRef.current);
      resetCrossfaderTimerRef.current = setTimeout(() => {
        resetCrossfaderArmedRef.current = false;
        setResetCrossfaderArmed(false);
      }, 4000);
    } else {
      // 2do toque: Acción
      if (resetCrossfaderTimerRef.current) clearTimeout(resetCrossfaderTimerRef.current);
      resetCrossfaderArmedRef.current = false;
      setResetCrossfaderArmed(false);
      setCrossfaderValue(0);
      setResetCrossfaderSuccess(true);
      resetCrossfaderTimer();
      setTimeout(() => setResetCrossfaderSuccess(false), 1500);
    }
  };

  // 4. Reset / Limpiar Bandejas A y B (2 toques de seguridad)
  const resetDeckARef = useRef(false);
  const [resetDeckAState, setResetDeckAState] = useState(false);
  const resetDeckATimer = useRef<NodeJS.Timeout | null>(null);

  const handleSafeClearDeckA = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Si la pista está en pausa, borrar de inmediato con 1 solo toque
    if (!isPlayingA) {
      if (resetDeckATimer.current) clearTimeout(resetDeckATimer.current);
      resetDeckARef.current = false;
      setResetDeckAState(false);
      handleClearDeckA();
      showFeedback("info", "⏹ Bandeja A vaciada / Pista expulsada");
      return;
    }

    // Si está reproduciendo en vivo, pedir 2° toque de seguridad
    if (!resetDeckARef.current) {
      resetDeckARef.current = true;
      setResetDeckAState(true);
      if (resetDeckATimer.current) clearTimeout(resetDeckATimer.current);
      resetDeckATimer.current = setTimeout(() => {
        resetDeckARef.current = false;
        setResetDeckAState(false);
      }, 4000);
    } else {
      if (resetDeckATimer.current) clearTimeout(resetDeckATimer.current);
      resetDeckARef.current = false;
      setResetDeckAState(false);
      handleClearDeckA();
      showFeedback("info", "⏹ Bandeja A vaciada / Pista expulsada");
    }
  };

  const resetDeckBRef = useRef(false);
  const [resetDeckBState, setResetDeckBState] = useState(false);
  const resetDeckBTimer = useRef<NodeJS.Timeout | null>(null);

  const handleSafeClearDeckB = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Si la pista está en pausa, borrar de inmediato con 1 solo toque
    if (!isPlayingB) {
      if (resetDeckBTimer.current) clearTimeout(resetDeckBTimer.current);
      resetDeckBRef.current = false;
      setResetDeckBState(false);
      handleClearDeckB();
      showFeedback("info", "⏹ Bandeja B vaciada / Pista expulsada");
      return;
    }

    // Si está reproduciendo en vivo, pedir 2° toque de seguridad
    if (!resetDeckBRef.current) {
      resetDeckBRef.current = true;
      setResetDeckBState(true);
      if (resetDeckBTimer.current) clearTimeout(resetDeckBTimer.current);
      resetDeckBTimer.current = setTimeout(() => {
        resetDeckBRef.current = false;
        setResetDeckBState(false);
      }, 4000);
    } else {
      if (resetDeckBTimer.current) clearTimeout(resetDeckBTimer.current);
      resetDeckBRef.current = false;
      setResetDeckBState(false);
      handleClearDeckB();
      showFeedback("info", "⏹ Bandeja B vaciada / Pista expulsada");
    }
  };

  useEffect(() => {
    return () => {
      if (crossfaderAnimRef.current) clearInterval(crossfaderAnimRef.current);
      if (crossfaderTimerRef.current) clearTimeout(crossfaderTimerRef.current);
      if (pitchTimerARef.current) clearTimeout(pitchTimerARef.current);
      if (pitchTimerBRef.current) clearTimeout(pitchTimerBRef.current);
      if (resetTimerPitchARef.current) clearTimeout(resetTimerPitchARef.current);
      if (resetTimerPitchBRef.current) clearTimeout(resetTimerPitchBRef.current);
      if (resetCrossfaderTimerRef.current) clearTimeout(resetCrossfaderTimerRef.current);
      if (resetDeckATimer.current) clearTimeout(resetDeckATimer.current);
      if (resetDeckBTimer.current) clearTimeout(resetDeckBTimer.current);
    };
  }, []);

  // Duración real reportada por el reproductor multimedia (YouTube / Audio HTML5)
  const [realDurationA, setRealDurationA] = useState<number>(0);
  const [realDurationB, setRealDurationB] = useState<number>(0);

  // Determinar Track A (aislado por estado explícito)
  const trackA = isEjectedA ? null : (deckTrackA || manualTrackA || null);
  const trackADuration = realDurationA || trackA?.song?.durationSeconds || 240;
  const baseBpmA = trackA?.song?.bpm || 124;
  const effectiveBpmA = Number((baseBpmA * (1 + pitchA / 100)).toFixed(1));

  // Determinar Track B (aislado por estado explícito, sin saltos sorpresivos)
  const effectiveQueueEntryB =
    isEjectedB || selectedQueueIdB === "EMPTY"
      ? null
      : selectedQueueIdB
      ? queue.find((q) => q.id === selectedQueueIdB) || null
      : queue[0] || null;
  const trackB = isEjectedB ? null : (deckTrackB || manualTrackB || null);
  const trackBDuration = realDurationB || trackB?.song?.durationSeconds || 240;
  const baseBpmB = trackB?.song?.bpm || 126;
  const effectiveBpmB = Number((baseBpmB * (1 + pitchB / 100)).toFixed(1));

  // Reiniciar estado de guardado y duración real cuando cambia la pista montada en Deck A o Deck B
  useEffect(() => {
    setSavedDeckA(false);
    setRealDurationA(0);
  }, [trackA?.id, trackA?.customTitle, videoIdA, localAudioNameA]);

  useEffect(() => {
    setSavedDeckB(false);
    setRealDurationB(0);
  }, [trackB?.id, trackB?.customTitle, videoIdB, localAudioNameB]);

  // Rotación física continua del vinilo a ~33 1/3 RPM sincronizado con BPM y pitch
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();

    const loop = (currentTime: number) => {
      const delta = (currentTime - lastTime) / 1000;
      lastTime = currentTime;

      // Deck A: gira físicamente según BPM y tempo
      if (isPlayingA && !isPlatterTouchingARef.current && !isSpinbackingARef.current) {
        const speedFactor = effectiveBpmA > 0 ? effectiveBpmA / 124 : 1;
        platterAngleRefA.current = (platterAngleRefA.current + 200 * speedFactor * delta) % 360000;
        if (platterRefA.current) {
          platterRefA.current.style.transform = `rotate(${platterAngleRefA.current}deg)`;
        }
      }

      // Deck B: gira físicamente según BPM y tempo
      if (isPlayingB && !isPlatterTouchingBRef.current && !isSpinbackingBRef.current) {
        const speedFactor = effectiveBpmB > 0 ? effectiveBpmB / 124 : 1;
        platterAngleRefB.current = (platterAngleRefB.current + 200 * speedFactor * delta) % 360000;
        if (platterRefB.current) {
          platterRefB.current.style.transform = `rotate(${platterAngleRefB.current}deg)`;
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [isPlayingA, isPlayingB, effectiveBpmA, effectiveBpmB]);

  // Eventos de apertura de biblioteca integrada y atajos de teclado (Tecla B / Esc)
  useEffect(() => {
    const handleOpen = (e: any) => {
      setIsLibraryOpen(true);
      if (e?.detail?.targetDeck) {
        setLibraryTargetDeckHint(e.detail.targetDeck);
      }
      setTimeout(() => {
        const libEl = document.getElementById("dj-library-section");
        if (libEl) {
          libEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 120);
    };
    const handleToggle = () => {
      setIsLibraryOpen((prev) => !prev);
    };

    window.addEventListener("open-dj-library", handleOpen);
    window.addEventListener("toggle-dj-library", handleToggle);

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl &&
        (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT");
      if (isInput) return;

      if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        setIsLibraryOpen((prev) => !prev);
        if (!isLibraryOpen) setIsOrdersQueueOpen(false);
      } else if (e.key === "q" || e.key === "Q") {
        e.preventDefault();
        setIsOrdersQueueOpen((prev) => !prev);
        if (!isOrdersQueueOpen) setIsLibraryOpen(false);
      } else if (e.key === "Escape") {
        if (isOrdersQueueOpen) {
          setIsOrdersQueueOpen(false);
        } else if (isLibraryOpen) {
          setIsLibraryOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("open-dj-library", handleOpen);
      window.removeEventListener("toggle-dj-library", handleToggle);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isLibraryOpen]);

  // Cálculo de ganancias de crossfader de potencia constante
  const crossfaderGains = calculateCrossfaderGains(crossfaderValue);

  // Si ambas bandejas están sonando simultáneamente, el crossfader aplica la curva de potencia.
  // Si solo una bandeja está activa/reproduciendo, el público escucha esa bandeja al 100% (factor = 1.0)
  // evitando que quede silenciada a 0% por la posición residual del crossfader.
  const isBothPlaying = Boolean(
    (isPlayingA || isPlayingARef.current) && (isPlayingB || isPlayingBRef.current)
  );
  const crossGainA = isBothPlaying
    ? crossfaderGains.gainA
    : (isPlayingB && !isPlayingA ? crossfaderGains.gainA : 1.0);
  const crossGainB = isBothPlaying
    ? crossfaderGains.gainB
    : (isPlayingA && !isPlayingB ? crossfaderGains.gainB : 1.0);

  // Cálculo de volumen efectivo dinámico para YouTube (0 a 100)
  const effectiveVolA = isMasterMuted
    ? 0
    : Math.min(
        100,
        Math.max(
          0,
          Math.round(
            (channelVolA / 100) *
              (gainA / 100) *
              crossGainA *
              (bassKillA ? 0.75 : 1) *
              (masterVolume / 100) *
              100
          )
        )
      );

  const effectiveVolB = isMasterMuted
    ? 0
    : Math.min(
        100,
        Math.max(
          0,
          Math.round(
            (channelVolB / 100) *
              (gainB / 100) *
              crossGainB *
              (bassKillB ? 0.75 : 1) *
              (masterVolume / 100) *
              100
          )
        )
      );

  const effectiveVolARef = useRef(effectiveVolA);
  const effectiveVolBRef = useRef(effectiveVolB);
  effectiveVolARef.current = effectiveVolA;
  effectiveVolBRef.current = effectiveVolB;

  // Enviar comando a iframe de YouTube por postMessage
  const sendPlayerCommand = sendYoutubeCommand;

  const isDeckStillExpectingYoutube = (deckId: "A" | "B" | undefined, vid: string) => {
    if (!deckId) return true;
    if (deckId === "A") {
      return !isEjectedARef.current && deckModeARef.current === "youtube" && activeVideoIdARef.current === vid;
    }
    return !isEjectedBRef.current && deckModeBRef.current === "youtube" && activeVideoIdBRef.current === vid;
  };

  // Cargar video en iframe de forma 100% aislada usando cueVideoById / loadVideoById por postMessage
  const loadVideoIntoIframe = (
    iframe: HTMLIFrameElement | null,
    vid: string,
    volume: number,
    autoPlay: boolean = false,
    deckId?: "A" | "B",
    attempt: number = 0
  ) => {
    if (!isDeckStillExpectingYoutube(deckId, vid)) {
      return;
    }

    const targetIframe =
      iframe ||
      (deckId === "A" ? iframeRefA.current : deckId === "B" ? iframeRefB.current : null);

    if (!targetIframe) {
      // Si el iframe aún no ha terminado de montar en el DOM (arranque en frío), reintentar progresivamente
      if (attempt < 8) {
        setTimeout(() => {
          if (!isDeckStillExpectingYoutube(deckId, vid)) return;
          const retryIframe =
            deckId === "A" ? iframeRefA.current : deckId === "B" ? iframeRefB.current : null;
          loadVideoIntoIframe(retryIframe, vid, volume, autoPlay, deckId, attempt + 1);
        }, 250);
      }
      return;
    }

    // Enviar handshake listening para asegurar que YouTube emita onReady / onStateChange (fin de pista)
    if (deckId && targetIframe.contentWindow) {
      try {
        targetIframe.contentWindow.postMessage(
          JSON.stringify({ event: "listening", id: deckId === "A" ? 1 : 2, channel: "widget" }),
          "*"
        );
      } catch {}
    }

    if (autoPlay) {
      const safeVol = Math.max(volume, 80);
      sendPlayerCommand(targetIframe, "loadVideoById", [vid, 0]);
      sendPlayerCommand(targetIframe, "unMute");
      sendPlayerCommand(targetIframe, "setVolume", [safeVol]);
      sendPlayerCommand(targetIframe, "playVideo");
      sendPlayerCommand(targetIframe, "addEventListener", ["onStateChange"]);
      sendPlayerCommand(targetIframe, "addEventListener", ["onError"]);

      // Ráfaga de retries progresivos para garantizar arranque seguro incluso en arranque en frío de iframe
      [300, 750, 1400, 2300, 3400].forEach((delay, idx) => {
        setTimeout(() => {
          if (!isDeckStillExpectingYoutube(deckId, vid)) return;
          const liveIframe =
            (deckId === "A" ? iframeRefA.current : deckId === "B" ? iframeRefB.current : null) ||
            targetIframe;
          if (!liveIframe) return;
          const isStillPlaying = deckId === "A" ? isPlayingARef.current : deckId === "B" ? isPlayingBRef.current : true;
          const hasStarted = deckId === "A" ? hasPlaybackStartedARef.current : deckId === "B" ? hasPlaybackStartedBRef.current : false;
          if (!isStillPlaying) return;

          if (deckId && liveIframe.contentWindow) {
            try {
              liveIframe.contentWindow.postMessage(
                JSON.stringify({ event: "listening", id: deckId === "A" ? 1 : 2, channel: "widget" }),
                "*"
              );
            } catch {}
          }
          if (!hasStarted && idx <= 2) {
            sendPlayerCommand(liveIframe, "loadVideoById", [vid, 0]);
          }
          sendPlayerCommand(liveIframe, "unMute");
          sendPlayerCommand(liveIframe, "setVolume", [
            Math.max(
              deckId === "A" ? effectiveVolARef.current : deckId === "B" ? effectiveVolBRef.current : safeVol,
              80
            ),
          ]);
          sendPlayerCommand(liveIframe, "playVideo");
          sendPlayerCommand(liveIframe, "addEventListener", ["onStateChange"]);
          sendPlayerCommand(liveIframe, "addEventListener", ["onError"]);
        }, delay);
      });
    } else {
      // Modo CUE (por defecto): Cargar en segundo 0 y pausado esperando PLAY manual del DJ.
      // Nunca enviar seekTo(0, true) aquí porque en YouTube IFrame API puede disparar reproducción de ~1s.
      sendPlayerCommand(targetIframe, "cueVideoById", [vid, 0]);
      sendPlayerCommand(targetIframe, "pauseVideo");
      sendPlayerCommand(targetIframe, "addEventListener", ["onStateChange"]);
      sendPlayerCommand(targetIframe, "addEventListener", ["onError"]);
      setTimeout(() => {
        if (!isDeckStillExpectingYoutube(deckId, vid)) return;
        const isTargetPlayingNow = deckId === "A" ? isPlayingARef.current : isPlayingBRef.current;
        if (targetIframe && !isTargetPlayingNow) {
          sendPlayerCommand(targetIframe, "pauseVideo");
        }
      }, 350);
      setTimeout(() => {
        if (!isDeckStillExpectingYoutube(deckId, vid)) return;
        const isTargetPlayingNow = deckId === "A" ? isPlayingARef.current : isPlayingBRef.current;
        if (targetIframe && !isTargetPlayingNow) {
          sendPlayerCommand(targetIframe, "cueVideoById", [vid, 0]);
          sendPlayerCommand(targetIframe, "pauseVideo");
        }
      }, 650);
    }
  };

  // Extraer video ID de notas o URL de YouTube
  const extractYoutubeId = (str: string | null | undefined): string | null => {
    return extractYoutubeVideoId(str);
  };

  // Clave representativa única de un track para evitar resoluciones y recargas no deseadas
  const getTrackKey = (track: SongRequestData | null, explicitId?: string | null): string | null => {
    if (!track) return null;
    const id = track.id || "";
    const songId = track.song?.id || "";
    const title = track.song?.title || track.customTitle || "";
    const artist = track.song?.artist?.name || track.customArtist || "";
    const ytId = explicitId || track.youtubeVideoId || extractYoutubeId(track.notes) || "";
    return `${id}::${songId}::${title}::${artist}::${ytId}`;
  };

  // Desbloquear audio del navegador (solo envía comandos a bandejas con pista YouTube activa real;
  // si una bandeja está vacía/expulsada, asegura que su iframe quede silenciado).
  const unlockAudioA = () => {
    setAudioUnlocked(true);
    setIsMasterMuted(false);
    webDjEngine.unlock();
    if (iframeRefA.current) {
      if (deckModeARef.current === "youtube" && activeVideoIdARef.current && !isEjectedARef.current) {
        const safeVolA = Math.max(80, effectiveVolARef.current);
        sendPlayerCommand(iframeRefA.current, "unMute");
        sendPlayerCommand(iframeRefA.current, "setVolume", [safeVolA]);
        if (isPlayingARef.current) sendPlayerCommand(iframeRefA.current, "playVideo");
      } else {
        silenceYoutubeIframe(iframeRefA.current);
      }
    }
  };

  const unlockAudioB = () => {
    setAudioUnlocked(true);
    setIsMasterMuted(false);
    webDjEngine.unlock();
    if (iframeRefB.current) {
      if (deckModeBRef.current === "youtube" && activeVideoIdBRef.current && !isEjectedBRef.current) {
        const safeVolB = Math.max(80, effectiveVolBRef.current);
        sendPlayerCommand(iframeRefB.current, "unMute");
        sendPlayerCommand(iframeRefB.current, "setVolume", [safeVolB]);
        if (isPlayingBRef.current) sendPlayerCommand(iframeRefB.current, "playVideo");
      } else {
        silenceYoutubeIframe(iframeRefB.current);
      }
    }
  };

  const unlockAudio = () => {
    setAudioUnlocked(true);
    setIsMasterMuted(false);
    webDjEngine.unlock();
    if (iframeRefA.current) {
      if (deckModeARef.current === "youtube" && activeVideoIdARef.current && !isEjectedARef.current) {
        const safeVolA = Math.max(80, effectiveVolARef.current);
        sendPlayerCommand(iframeRefA.current, "unMute");
        sendPlayerCommand(iframeRefA.current, "setVolume", [safeVolA]);
        if (isPlayingARef.current) sendPlayerCommand(iframeRefA.current, "playVideo");
      } else {
        silenceYoutubeIframe(iframeRefA.current);
      }
    }
    if (iframeRefB.current) {
      if (deckModeBRef.current === "youtube" && activeVideoIdBRef.current && !isEjectedBRef.current) {
        const safeVolB = Math.max(80, effectiveVolBRef.current);
        sendPlayerCommand(iframeRefB.current, "unMute");
        sendPlayerCommand(iframeRefB.current, "setVolume", [safeVolB]);
        if (isPlayingBRef.current) sendPlayerCommand(iframeRefB.current, "playVideo");
      } else {
        silenceYoutubeIframe(iframeRefB.current);
      }
    }
  };

  // Neutralizar secuestro de MediaSession por parte de YouTube para evitar interrupciones entre bandejas
  useEffect(() => {
    if (typeof window !== "undefined" && "mediaSession" in navigator) {
      try {
        Object.defineProperty(navigator.mediaSession, "playbackState", {
          get: () => "playing",
          set: () => {},
          configurable: true,
        });
      } catch {
        // Silencioso si el navegador restringe la modificación
      }
    }
  }, []);

  // Desbloqueo proactivo ante el primer gesto o clic del usuario en la pantalla
  useEffect(() => {
    const handleFirstUserGesture = () => {
      unlockAudio();
      window.removeEventListener("pointerdown", handleFirstUserGesture);
      window.removeEventListener("keydown", handleFirstUserGesture);
    };
    window.addEventListener("pointerdown", handleFirstUserGesture, { once: true });
    window.addEventListener("keydown", handleFirstUserGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", handleFirstUserGesture);
      window.removeEventListener("keydown", handleFirstUserGesture);
    };
  }, []);

  // ==================== SCREEN WAKE LOCK & BACKGROUND AUDIO ANCHOR ====================
  const wakeLockRef = useRef<any>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);

  const startSilentAudioAnchor = () => {
    if (silentAudioRef.current) {
      silentAudioRef.current.play().catch(() => {});
    }
  };

  const requestWakeLock = async () => {
    if (typeof window === "undefined" || !("wakeLock" in navigator)) return;
    try {
      if (document.visibilityState === "visible") {
        wakeLockRef.current = await (navigator as any).wakeLock.request("screen");
      }
    } catch {
      // Silencioso si la batería está baja o ventana no enfocada
    }
  };

  useEffect(() => {
    requestWakeLock();
    startSilentAudioAnchor();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        // El DJ salió de la app (cambió a WhatsApp, minimizó o fue al inicio)
        // 1. Mantener activo el ancla de audio para que el SO no suspenda el proceso
        startSilentAudioAnchor();

        // 2. Anular el auto-pausado forzado por YouTube embebido en segundo plano solo si hay pista YouTube activa
        if (
          isPlayingARef.current &&
          deckModeARef.current === "youtube" &&
          iframeRefA.current &&
          activeVideoIdARef.current &&
          !isEjectedARef.current
        ) {
          setTimeout(() => {
            if (
              isPlayingARef.current &&
              deckModeARef.current === "youtube" &&
              iframeRefA.current &&
              activeVideoIdARef.current &&
              !isEjectedARef.current
            ) {
              sendPlayerCommand(iframeRefA.current, "unMute");
              sendPlayerCommand(iframeRefA.current, "playVideo");
            }
          }, 150);
          setTimeout(() => {
            if (
              isPlayingARef.current &&
              deckModeARef.current === "youtube" &&
              iframeRefA.current &&
              activeVideoIdARef.current &&
              !isEjectedARef.current
            ) {
              sendPlayerCommand(iframeRefA.current, "unMute");
              sendPlayerCommand(iframeRefA.current, "playVideo");
            }
          }, 500);
        }

        if (
          isPlayingBRef.current &&
          deckModeBRef.current === "youtube" &&
          iframeRefB.current &&
          activeVideoIdBRef.current &&
          !isEjectedBRef.current
        ) {
          setTimeout(() => {
            if (
              isPlayingBRef.current &&
              deckModeBRef.current === "youtube" &&
              iframeRefB.current &&
              activeVideoIdBRef.current &&
              !isEjectedBRef.current
            ) {
              sendPlayerCommand(iframeRefB.current, "unMute");
              sendPlayerCommand(iframeRefB.current, "playVideo");
            }
          }, 150);
          setTimeout(() => {
            if (
              isPlayingBRef.current &&
              deckModeBRef.current === "youtube" &&
              iframeRefB.current &&
              activeVideoIdBRef.current &&
              !isEjectedBRef.current
            ) {
              sendPlayerCommand(iframeRefB.current, "unMute");
              sendPlayerCommand(iframeRefB.current, "playVideo");
            }
          }, 500);
        }
      } else {
        // El DJ volvió a la app
        requestWakeLock();
        webDjEngine.unlock();
        startSilentAudioAnchor();

        if (
          isPlayingARef.current &&
          deckModeARef.current === "youtube" &&
          iframeRefA.current &&
          activeVideoIdARef.current &&
          !isEjectedARef.current
        ) {
          const volA = effectiveVolARef.current;
          if (volA === 0) {
            sendPlayerCommand(iframeRefA.current, "mute");
            sendPlayerCommand(iframeRefA.current, "setVolume", [0]);
          } else {
            sendPlayerCommand(iframeRefA.current, "unMute");
            sendPlayerCommand(iframeRefA.current, "setVolume", [volA]);
          }
          sendPlayerCommand(iframeRefA.current, "playVideo");
        } else if (iframeRefA.current && (isEjectedARef.current || deckModeARef.current !== "youtube" || !activeVideoIdARef.current)) {
          silenceYoutubeIframe(iframeRefA.current);
        }

        if (
          isPlayingBRef.current &&
          deckModeBRef.current === "youtube" &&
          iframeRefB.current &&
          activeVideoIdBRef.current &&
          !isEjectedBRef.current
        ) {
          const volB = effectiveVolBRef.current;
          if (volB === 0) {
            sendPlayerCommand(iframeRefB.current, "mute");
            sendPlayerCommand(iframeRefB.current, "setVolume", [0]);
          } else {
            sendPlayerCommand(iframeRefB.current, "unMute");
            sendPlayerCommand(iframeRefB.current, "setVolume", [volB]);
          }
          sendPlayerCommand(iframeRefB.current, "playVideo");
        } else if (iframeRefB.current && (isEjectedBRef.current || deckModeBRef.current !== "youtube" || !activeVideoIdBRef.current)) {
          silenceYoutubeIframe(iframeRefB.current);
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);



  // Conectar elementos de audio nativo al grafo de Web Audio API
  useEffect(() => {
    if (audioRefA.current) {
      webDjEngine.attachAudioElement("A", audioRefA.current);
    }
  }, [audioRefA.current]);

  useEffect(() => {
    if (audioRefB.current) {
      webDjEngine.attachAudioElement("B", audioRefB.current);
    }
  }, [audioRefB.current]);

  // Sincronizar parámetros en tiempo real con Web Audio API
  const channelOnlyVolA = isMasterMuted ? 0 : Math.min(100, Math.round((channelVolA / 100) * (gainA / 100) * 100));
  const channelOnlyVolB = isMasterMuted ? 0 : Math.min(100, Math.round((channelVolB / 100) * (gainB / 100) * 100));

  useEffect(() => {
    webDjEngine.setChannelVolume("A", channelOnlyVolA);
  }, [channelOnlyVolA]);

  useEffect(() => {
    webDjEngine.setChannelVolume("B", channelOnlyVolB);
  }, [channelOnlyVolB]);

  useEffect(() => {
    webDjEngine.setEq("A", eqLowA, eqMidA, eqHiA);
  }, [eqLowA, eqMidA, eqHiA]);

  useEffect(() => {
    webDjEngine.setEq("B", eqLowB, eqMidB, eqHiB);
  }, [eqLowB, eqMidB, eqHiB]);

  useEffect(() => {
    webDjEngine.setBassKill("A", bassKillA);
  }, [bassKillA]);

  useEffect(() => {
    webDjEngine.setBassKill("B", bassKillB);
  }, [bassKillB]);

  useEffect(() => {
    webDjEngine.setCrossfader(crossfaderValue);
  }, [crossfaderValue]);

  useEffect(() => {
    webDjEngine.setMasterVolume(isMasterMuted ? 0 : masterVolume);
  }, [masterVolume, isMasterMuted]);

  // Loop de animación para Vúmetros estéreo en tiempo real (Peak & RMS)
  useEffect(() => {
    let animId: number;
    const tickVuMeters = () => {
      if (isPlayingA || isPlayingB) {
        const aLevels = webDjEngine.getChannelLevels("A");
        const bLevels = webDjEngine.getChannelLevels("B");
        const mLevels = webDjEngine.getMasterLevels();

        // Si es modo YouTube y está reproduciendo, sintetizar actividad de vúmetro en base al volumen
        const finalA = deckModeA === "native" && aLevels.peak > 0
          ? aLevels
          : isPlayingA && effectiveVolA > 0
          ? { peak: (effectiveVolA / 100) * (0.6 + Math.random() * 0.35), rms: (effectiveVolA / 100) * 0.6 }
          : { peak: 0, rms: 0 };

        const finalB = deckModeB === "native" && bLevels.peak > 0
          ? bLevels
          : isPlayingB && effectiveVolB > 0
          ? { peak: (effectiveVolB / 100) * (0.6 + Math.random() * 0.35), rms: (effectiveVolB / 100) * 0.6 }
          : { peak: 0, rms: 0 };

        const finalM = mLevels.peak > 0
          ? mLevels
          : { peak: Math.max(finalA.peak, finalB.peak), rms: Math.max(finalA.rms, finalB.rms) };

        setVuLevelsA(finalA);
        setVuLevelsB(finalB);
        setVuLevelsMaster(finalM);
      } else {
        setVuLevelsA({ peak: 0, rms: 0 });
        setVuLevelsB({ peak: 0, rms: 0 });
        setVuLevelsMaster({ peak: 0, rms: 0 });
      }
      animId = requestAnimationFrame(tickVuMeters);
    };

    animId = requestAnimationFrame(tickVuMeters);
    return () => cancelAnimationFrame(animId);
  }, [isPlayingA, isPlayingB, effectiveVolA, effectiveVolB, deckModeA, deckModeB]);

  // Sincronizar Pitch en audio nativo Web Audio
  useEffect(() => {
    if (deckModeA === "native" && audioRefA.current) {
      const rate = Math.max(0.5, Math.min(2.0, 1 + pitchA / 100));
      audioRefA.current.playbackRate = rate;
      (audioRefA.current as any).preservesPitch = isKeyLockA;
    }
  }, [pitchA, isKeyLockA, deckModeA]);

  useEffect(() => {
    if (deckModeB === "native" && audioRefB.current) {
      const rate = Math.max(0.5, Math.min(2.0, 1 + pitchB / 100));
      audioRefB.current.playbackRate = rate;
      (audioRefB.current as any).preservesPitch = isKeyLockB;
    }
  }, [pitchB, isKeyLockB, deckModeB]);

  // Prepara una bandeja para reproducir medio nativo (MP3/MP4 local o de Biblioteca) silenciando por completo su iframe de YouTube
  const prepareDeckForNativeMedia = (
    deck: "A" | "B",
    url: string,
    title: string,
    isVideo: boolean,
    syntheticTrack: SongRequestData
  ) => {
    if (deck === "A") {
      searchRequestIdA.current++;
      if (watchdogTimerARef.current) {
        clearTimeout(watchdogTimerARef.current);
        watchdogTimerARef.current = null;
      }
      silenceYoutubeIframe(iframeRefA.current);
      activeVideoIdARef.current = null;
      videoIdARef.current = null;
      hasPlaybackStartedARef.current = false;
      setVideoIdA(null);
      setIsLoadingVideoA(false);
      if (localAudioUrlA && localAudioUrlA.startsWith("blob:") && localAudioUrlA !== url) {
        try { URL.revokeObjectURL(localAudioUrlA); } catch {}
      }
      setIsVideoA(isVideo);
      deckModeARef.current = "native";
      setDeckModeA("native");
      setLocalAudioUrlA(url);
      setLocalAudioNameA(title);
      setDeckTrackA(syntheticTrack);
      setManualTrackA(syntheticTrack);
      isEjectedARef.current = false;
      setIsEjectedA(false);
      setPlaybackSecondsA(0);
      playbackSecondsARef.current = 0;
    } else {
      searchRequestIdB.current++;
      if (watchdogTimerBRef.current) {
        clearTimeout(watchdogTimerBRef.current);
        watchdogTimerBRef.current = null;
      }
      silenceYoutubeIframe(iframeRefB.current);
      activeVideoIdBRef.current = null;
      videoIdBRef.current = null;
      hasPlaybackStartedBRef.current = false;
      setVideoIdB(null);
      setIsLoadingVideoB(false);
      if (localAudioUrlB && localAudioUrlB.startsWith("blob:") && localAudioUrlB !== url) {
        try { URL.revokeObjectURL(localAudioUrlB); } catch {}
      }
      setIsVideoB(isVideo);
      deckModeBRef.current = "native";
      setDeckModeB("native");
      setLocalAudioUrlB(url);
      setLocalAudioNameB(title);
      setDeckTrackB(syntheticTrack);
      setManualTrackB(syntheticTrack);
      isEjectedBRef.current = false;
      setIsEjectedB(false);
      setPlaybackSecondsB(0);
      playbackSecondsBRef.current = 0;
    }
  };

  // Controladores de carga de archivos locales MP3 / WAV / MP4 Video
  const handleLoadLocalFileA = (file: File) => {
    if (!file) return;
    const isVideo = file.type.startsWith("video/") || Boolean(file.name.match(/\.(mp4|webm|mov|m4v|mkv|avi)$/i));
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, "");

    const syntheticTrack: SongRequestData = {
      id: `local-a-${Date.now()}`,
      status: "PLAYING",
      customTitle: cleanName,
      customArtist: isVideo ? "Video MP4 (Web Media)" : "Pista Local (Web Audio)",
      notes: null,
      createdAt: new Date().toISOString(),
      table: { id: "local", number: 0, label: "Cabina DJ" },
      guestSession: null,
      song: {
        id: `local-song-${Date.now()}`,
        title: cleanName,
        durationSeconds: 240,
        genre: isVideo ? "Video Musical / VJ" : "DJ Mix",
        bpm: 126,
        key: "8A / Am",
        artist: { name: isVideo ? "Video MP4 (Web Media)" : "Pista Local (Web Audio)" },
      },
    };

    prepareDeckForNativeMedia("A", url, cleanName, isVideo, syntheticTrack);
    isPlayingARef.current = false;
    setIsPlayingA(false);
    webDjEngine.unlock();

    if (audioRefA.current) {
      audioRefA.current.src = url;
      audioRefA.current.currentTime = 0;
      audioRefA.current.pause();
    }

    showFeedback("success", `📁 ${isVideo ? "Video MP4" : "Pista local"} cargada en Deck A: "${cleanName}" (Listo para Play)`);
  };

  const handleLoadLocalFileB = (file: File) => {
    if (!file) return;
    const isVideo = file.type.startsWith("video/") || Boolean(file.name.match(/\.(mp4|webm|mov|m4v|mkv|avi)$/i));
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, "");

    const syntheticTrack: SongRequestData = {
      id: `local-b-${Date.now()}`,
      status: "PLAYING",
      customTitle: cleanName,
      customArtist: isVideo ? "Video MP4 (Web Media)" : "Pista Local (Web Audio)",
      notes: null,
      createdAt: new Date().toISOString(),
      table: { id: "local", number: 0, label: "Cabina DJ" },
      guestSession: null,
      song: {
        id: `local-song-b-${Date.now()}`,
        title: cleanName,
        durationSeconds: 240,
        genre: isVideo ? "Video Musical / VJ" : "DJ Mix",
        bpm: 128,
        key: "9A / Em",
        artist: { name: isVideo ? "Video MP4 (Web Media)" : "Pista Local (Web Audio)" },
      },
    };

    prepareDeckForNativeMedia("B", url, cleanName, isVideo, syntheticTrack);
    isPlayingBRef.current = false;
    setIsPlayingB(false);
    webDjEngine.unlock();

    if (audioRefB.current) {
      audioRefB.current.src = url;
      audioRefB.current.currentTime = 0;
      audioRefB.current.pause();
    }

    showFeedback("success", `📁 ${isVideo ? "Video MP4" : "Pista local"} cargada en Deck B: "${cleanName}" (Listo para Play)`);
  };

  // Helper para generar metadata enriquecida de sincronización con la pantalla de TV
  const getDeckSyncDetails = useCallback(
    (deck: "A" | "B"): PlaybackSyncDetails => {
      if (deck === "A") {
        const title = trackA?.song?.title || trackA?.customTitle || localAudioNameA || "Pista Deck A";
        const artist = trackA?.song?.artist?.name || trackA?.customArtist || "DJ Mix";
        return {
          currentTime: playbackSecondsA,
          duration: trackADuration,
          trackTitle: title,
          trackArtist: artist,
          videoId: videoIdA,
          fileUrl: (trackA?.song as any)?.fileUrl || localAudioUrlA || null,
          isVideo: isVideoA,
        };
      } else {
        const title = trackB?.song?.title || trackB?.customTitle || localAudioNameB || "Pista Deck B";
        const artist = trackB?.song?.artist?.name || trackB?.customArtist || "DJ Mix";
        return {
          currentTime: playbackSecondsB,
          duration: trackBDuration,
          trackTitle: title,
          trackArtist: artist,
          videoId: videoIdB,
          fileUrl: (trackB?.song as any)?.fileUrl || localAudioUrlB || null,
          isVideo: isVideoB,
        };
      }
    },
    [
      trackA,
      trackB,
      localAudioNameA,
      localAudioNameB,
      localAudioUrlA,
      localAudioUrlB,
      playbackSecondsA,
      playbackSecondsB,
      trackADuration,
      trackBDuration,
      videoIdA,
      videoIdB,
      isVideoA,
      isVideoB,
    ]
  );

  // Determinar la bandeja actualmente al aire según reproducción simultánea y posición del crossfader
  const currentOnAirDeck = useMemo<"A" | "B" | null>(() => {
    if (!isPlayingA && !isPlayingB) return null;
    if (isPlayingA && !isPlayingB) return "A";
    if (isPlayingB && !isPlayingA) return "B";
    // Ambas bandejas están reproduciendo al mismo tiempo: la salida al aire está gobernada por el crossfader
    return crossfaderValue > 0 ? "B" : "A";
  }, [isPlayingA, isPlayingB, crossfaderValue]);

  // Estado para el modal de confirmación y selección de categoría al guardar en biblioteca
  const [saveLibraryTrackData, setSaveLibraryTrackData] = useState<SaveToLibraryData | null>(null);
  const [isSaveLibraryModalOpen, setIsSaveLibraryModalOpen] = useState(false);

  // Abrir modal interactivo para guardar en la Biblioteca Musical preguntando categoría
  const handleSaveDeckToLibrary = useCallback(
    (deck: "A" | "B") => {
      const isDeckA = deck === "A";
      const track = isDeckA ? trackA : trackB;
      const videoId = isDeckA ? videoIdA : videoIdB;
      const localName = isDeckA ? localAudioNameA : localAudioNameB;
      const duration = isDeckA ? trackADuration : trackBDuration;
      const bpm = isDeckA ? baseBpmA : baseBpmB;

      if (!track && !videoId && !localName) {
        showFeedback("info", "No hay ninguna pista en la bandeja para guardar.");
        return;
      }

      let rawTitle = track?.song?.title || track?.customTitle || localName || `Pista en Bandeja ${deck}`;
      let rawArtist = track?.song?.artist?.name || track?.customArtist || "";

      // Si el título contiene " - ", intentar separar Artista y Título
      if (!rawArtist && rawTitle.includes(" - ")) {
        const parts = rawTitle.split(" - ");
        rawArtist = parts[0].trim();
        rawTitle = parts.slice(1).join(" - ").trim();
      }

      // Limpiar sufijos típicos de YouTube ("(Official Video)", "[Audio Oficial]", etc.)
      const cleanTitle = rawTitle
        .replace(/\s*[\(\[](official\s*video|audio\s*oficial|video\s*oficial|letra|lyrics|hd|4k|videoclip|video)[\)\]]/gi, "")
        .replace(/\.[^/.]+$/, "") // Quitar extensión si es archivo local
        .trim();

      if (!rawArtist) {
        rawArtist = "Artista Cabina DJ";
      }

      const fileUrl = videoId
        ? `https://www.youtube.com/watch?v=${videoId}`
        : (track?.song as any)?.fileUrl || null;

      // Sugerencia inicial de categoría
      const initialGenre = track?.song?.genre || (isDeckA ? "Cumbia / Cuarteto / Fiesta" : "Reggaeton / Urbano / RKT");

      setSaveLibraryTrackData({
        deckLabel: `Deck ${deck}`,
        title: cleanTitle || rawTitle,
        artistName: rawArtist,
        initialGenre,
        bpm: bpm ? Math.round(bpm) : 124,
        key: track?.song?.key || "8A / Am",
        durationSeconds: duration || 210,
        fileUrl,
        defaultType: "BOTH",
      });
      setIsSaveLibraryModalOpen(true);
    },
    [
      trackA,
      trackB,
      videoIdA,
      videoIdB,
      localAudioNameA,
      localAudioNameB,
      trackADuration,
      trackBDuration,
      baseBpmA,
      baseBpmB,
      showFeedback,
    ]
  );

  const handleSaveLibrarySuccess = (savedSong: any, categoryName: string, alreadyExists: boolean) => {
    if (saveLibraryTrackData?.deckLabel?.includes("Deck A")) {
      setSavedDeckA(true);
    } else if (saveLibraryTrackData?.deckLabel?.includes("Deck B")) {
      setSavedDeckB(true);
    }
  };

  // Play / Pause toggles con soporte dual Web Audio / YouTube y desplazamiento de crossfader
  const togglePlayA = () => {
    webDjEngine.unlock();
    if (isEjectedA || !trackA) return;

    if (deckModeA === "native" && audioRefA.current) {
      if (isPlayingA) {
        audioRefA.current.pause();
        isPlayingARef.current = false;
        setIsPlayingA(false);
        if (isPlayingB) {
          onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
        } else {
          onPlaybackControl?.("PAUSE", "A", getDeckSyncDetails("A"));
        }
      } else {
        audioRefA.current.play().catch(() => {});
        isPlayingARef.current = true;
        setIsPlayingA(true);
        if (isPlayingB) {
          const onAir = crossfaderValue > 0 ? "B" : "A";
          onPlaybackControl?.("PLAY", onAir, getDeckSyncDetails(onAir));
        } else {
          onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
          animateCrossfaderTo(-100, 500);
        }
      }
      return;
    }

    if (isPlayingA) {
      if (watchdogTimerARef.current) {
        clearTimeout(watchdogTimerARef.current);
        watchdogTimerARef.current = null;
      }
      if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "pauseVideo");
      isPlayingARef.current = false;
      setIsPlayingA(false);
      if (isPlayingB) {
        onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
      } else {
        onPlaybackControl?.("PAUSE", "A", getDeckSyncDetails("A"));
      }
    } else {
      if (!isPlayingB && !isPlayingBRef.current) {
        setCrossfaderValue(-100);
      }
      unlockAudioA();
      if (isAutoPlayMode && (deckTrackA || trackA)) {
        startPlaybackWatchdogA(deckTrackA || trackA!, videoIdA);
      }
      if (iframeRefA.current) {
        const safeVolA = isMasterMuted ? 0 : Math.max(80, effectiveVolA);
        sendPlayerCommand(iframeRefA.current, "unMute");
        sendPlayerCommand(iframeRefA.current, "setVolume", [safeVolA]);
        sendPlayerCommand(iframeRefA.current, "playVideo");
      }
      isPlayingARef.current = true;
      setIsPlayingA(true);
      if (isPlayingB) {
        const onAir = crossfaderValue > 0 ? "B" : "A";
        onPlaybackControl?.("PLAY", onAir, getDeckSyncDetails(onAir));
      } else {
        onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
        animateCrossfaderTo(-100, 300);
      }
    }
  };

  const togglePlayB = () => {
    webDjEngine.unlock();
    if (isEjectedB || !trackB) return;

    if (deckModeB === "native" && audioRefB.current) {
      if (isPlayingB) {
        audioRefB.current.pause();
        isPlayingBRef.current = false;
        setIsPlayingB(false);
        if (isPlayingA) {
          onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
        } else {
          onPlaybackControl?.("PAUSE", "B", getDeckSyncDetails("B"));
        }
      } else {
        audioRefB.current.play().catch(() => {});
        isPlayingBRef.current = true;
        setIsPlayingB(true);
        if (isPlayingA) {
          const onAir = crossfaderValue > 0 ? "B" : "A";
          onPlaybackControl?.("PLAY", onAir, getDeckSyncDetails(onAir));
        } else {
          onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
          animateCrossfaderTo(100, 300);
        }
      }
      return;
    }

    if (isPlayingB) {
      if (watchdogTimerBRef.current) {
        clearTimeout(watchdogTimerBRef.current);
        watchdogTimerBRef.current = null;
      }
      if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "pauseVideo");
      isPlayingBRef.current = false;
      setIsPlayingB(false);
      if (isPlayingA) {
        onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
      } else {
        onPlaybackControl?.("PAUSE", "B", getDeckSyncDetails("B"));
      }
    } else {
      if (!isPlayingA && !isPlayingARef.current) {
        setCrossfaderValue(100);
      }
      unlockAudioB();
      if (isAutoPlayMode && (deckTrackB || trackB)) {
        startPlaybackWatchdogB(deckTrackB || trackB!, videoIdB);
      }
      if (iframeRefB.current) {
        const safeVolB = isMasterMuted ? 0 : Math.max(80, effectiveVolB);
        sendPlayerCommand(iframeRefB.current, "unMute");
        sendPlayerCommand(iframeRefB.current, "setVolume", [safeVolB]);
        sendPlayerCommand(iframeRefB.current, "playVideo");
      }
      isPlayingBRef.current = true;
      setIsPlayingB(true);
      if (isPlayingA) {
        const onAir = crossfaderValue > 0 ? "B" : "A";
        onPlaybackControl?.("PLAY", onAir, getDeckSyncDetails(onAir));
      } else {
        onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
        animateCrossfaderTo(100, 300);
      }
    }
  };

  // Atajo de teclado: Espacio para Play / Pausa en la bandeja activa
  useEffect(() => {
    const handleSpaceKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl &&
        (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT");
      if (isInput) return;

      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        if (isPlayingA) {
          togglePlayA();
        } else if (isPlayingB) {
          togglePlayB();
        } else {
          if (crossfaderValue <= 0 && trackA) {
            togglePlayA();
          } else if (trackB) {
            togglePlayB();
          } else if (trackA) {
            togglePlayA();
          }
        }
      }
    };

    window.addEventListener("keydown", handleSpaceKeyDown);
    return () => window.removeEventListener("keydown", handleSpaceKeyDown);
  }, [isPlayingA, isPlayingB, trackA, trackB, crossfaderValue, togglePlayA, togglePlayB]);

  // Actualizar metadatos de MediaSession según la pista al aire
  useEffect(() => {
    if (typeof window === "undefined" || !("mediaSession" in navigator)) return;
    try {
      const activeDeck = currentOnAirDeck || (trackA ? "A" : "B");
      const activeTrack = activeDeck === "A" ? trackA : trackB;
      const title = activeTrack?.song?.title || activeTrack?.customTitle || "Vidjs DJ Live Session";
      const artist = activeTrack?.song?.artist?.name || activeTrack?.customArtist || "Vidjs DJ";

      if ("MediaMetadata" in window) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album: "Vidjs Night Experience OS",
          artwork: [
            { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
          ],
        });
      }
    } catch {}
  }, [trackA, trackB, currentOnAirDeck]);

  // Handlers globales de MediaSession (Registrados 1 sola vez en el montaje, blindados contra interrupciones entre bandejas)
  useEffect(() => {
    if (typeof window === "undefined" || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (isClearingDeckRef.current) return;
        webDjEngine.unlock();
        startSilentAudioAnchor();
        if (
          isPlayingARef.current &&
          deckModeARef.current === "youtube" &&
          iframeRefA.current &&
          activeVideoIdARef.current &&
          !isEjectedARef.current
        ) {
          sendPlayerCommand(iframeRefA.current, "playVideo");
        }
        if (
          isPlayingBRef.current &&
          deckModeBRef.current === "youtube" &&
          iframeRefB.current &&
          activeVideoIdBRef.current &&
          !isEjectedBRef.current
        ) {
          sendPlayerCommand(iframeRefB.current, "playVideo");
        }
        try {
          navigator.mediaSession.playbackState = "playing";
        } catch {}
      });

      navigator.mediaSession.setActionHandler("pause", () => {
        // En una cabina DJ profesional, NUNCA pausar una bandeja si la otra se está limpiando o si ambas están en mezcla
        if (isClearingDeckRef.current) return;
        if (isPlayingARef.current && isPlayingBRef.current) {
          return;
        }
        if (isPlayingARef.current && !isPlayingBRef.current && !isEjectedARef.current) {
          if (deckModeARef.current === "native" && audioRefA.current) {
            audioRefA.current.pause();
          } else if (iframeRefA.current) {
            sendPlayerCommand(iframeRefA.current, "pauseVideo");
          }
          isPlayingARef.current = false;
          setIsPlayingA(false);
        } else if (isPlayingBRef.current && !isPlayingARef.current && !isEjectedBRef.current) {
          if (deckModeBRef.current === "native" && audioRefB.current) {
            audioRefB.current.pause();
          } else if (iframeRefB.current) {
            sendPlayerCommand(iframeRefB.current, "pauseVideo");
          }
          isPlayingBRef.current = false;
          setIsPlayingB(false);
        }
        try {
          navigator.mediaSession.playbackState = "paused";
        } catch {}
      });
    } catch {}

    return () => {
      try {
        if (typeof window !== "undefined" && "mediaSession" in navigator) {
          navigator.mediaSession.setActionHandler("play", null);
          navigator.mediaSession.setActionHandler("pause", null);
        }
      } catch {}
    };
  }, []);

  // Sincronización reactiva del estado global de reproducción con la pantalla de TV
  const prevOnAirDeckRef = useRef<"A" | "B" | null>(null);
  useEffect(() => {
    if (isClearingDeckRef.current) return;
    if (currentOnAirDeck !== prevOnAirDeckRef.current) {
      const prevDeck = prevOnAirDeckRef.current;
      prevOnAirDeckRef.current = currentOnAirDeck;
      if (currentOnAirDeck) {
        onPlaybackControl?.("PLAY", currentOnAirDeck, getDeckSyncDetails(currentOnAirDeck));
      } else {
        const deckToPause = prevDeck || (!isPlayingA && isPlayingB ? "B" : "A");
        onPlaybackControl?.("PAUSE", deckToPause, getDeckSyncDetails(deckToPause));
      }
    }
  }, [currentOnAirDeck, onPlaybackControl, getDeckSyncDetails, isPlayingA, isPlayingB]);

  // Formato mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  // Formato restante -mm:ss
  const formatRemaining = (current: number, total: number) => {
    const rem = Math.max(0, total - current);
    return `-${formatTime(rem)}`;
  };

  // Temporizador Deck A (Resistente a segundo plano mediante delta Date.now)
  const lastTickARef = useRef(Date.now());
  useEffect(() => {
    if (!isPlayingA) return;
    lastTickARef.current = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const elapsedSeconds = Math.max(1, Math.round((now - lastTickARef.current) / 1000));
      lastTickARef.current = now;

      setPlaybackSecondsA((prev) => {
        const next = prev + elapsedSeconds;
        if (activeLoopA !== null && next >= cuePointA + activeLoopA * 2) {
          return cuePointA;
        }

        // Si hay reproductor de YouTube o Audio HTML5 activo, el audio corre en tiempo real
        // y NO se corta por este timer artificial. Se permite que se ejecute TODA la canción completa.
        const hasRealPlayerA = Boolean(videoIdA) || (deckModeA === "native" && Boolean(audioRefA.current?.src));
        if (!hasRealPlayerA) {
          const effectiveDurationA = Math.max(30, trackADuration);
          if (next >= effectiveDurationA) {
            handleDeckAEndedRef.current?.();
            return effectiveDurationA;
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isPlayingA, trackADuration, activeLoopA, cuePointA, videoIdA, deckModeA]);

  // Temporizador Deck B (Resistente a segundo plano mediante delta Date.now)
  const lastTickBRef = useRef(Date.now());
  useEffect(() => {
    if (!isPlayingB) return;
    lastTickBRef.current = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const elapsedSeconds = Math.max(1, Math.round((now - lastTickBRef.current) / 1000));
      lastTickBRef.current = now;

      setPlaybackSecondsB((prev) => {
        const next = prev + elapsedSeconds;
        if (activeLoopB !== null && next >= cuePointB + activeLoopB * 2) {
          return cuePointB;
        }

        // Si hay reproductor de YouTube o Audio HTML5 activo, el audio corre en tiempo real
        // y NO se corta por este timer artificial. Se permite que se ejecute TODA la canción completa.
        const hasRealPlayerB = Boolean(videoIdB) || (deckModeB === "native" && Boolean(audioRefB.current?.src));
        if (!hasRealPlayerB) {
          const effectiveDurationB = Math.max(30, trackBDuration);
          if (next >= effectiveDurationB) {
            handleDeckBEndedRef.current?.();
            return effectiveDurationB;
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isPlayingB, trackBDuration, activeLoopB, cuePointB, videoIdB, deckModeB]);

  // Metrónomo visual de compás (Phase Beat 1-2-3-4)
  useEffect(() => {
    if (!isPlayingA && !isPlayingB) return;
    const intervalMs = Math.round(60000 / (effectiveBpmA || 124));
    const beatTimer = setInterval(() => {
      setBeatPhase((prev) => (prev % 4) + 1);
    }, intervalMs);
    return () => clearInterval(beatTimer);
  }, [isPlayingA, isPlayingB, effectiveBpmA]);

  // Sincronizar BPM con botón SYNC en Deck B
  const handleSyncDeckB = (arg?: unknown) => {
    if (!trackB) return;
    const playSound = typeof arg === "boolean" ? arg : true;
    // Calcular el porcentaje de pitch necesario para igualar el BPM de Deck A
    const neededPitch = ((effectiveBpmA / baseBpmB) - 1) * 100;
    const clampedPitch = Math.max(-16, Math.min(16, neededPitch));
    setPitchB(Number(clampedPitch.toFixed(2)));
    setIsSyncedB(true);
    if (playSound) {
      djSoundEffects.playBeatSyncTone();
    }
    showFeedback("success", `⚡ Deck B sincronizado a ${effectiveBpmA} BPM`);
  };

  // Sincronizar BPM con botón SYNC en Deck A
  const handleSyncDeckA = (arg?: unknown) => {
    if (!trackA) return;
    const playSound = typeof arg === "boolean" ? arg : true;
    const neededPitch = ((effectiveBpmB / baseBpmA) - 1) * 100;
    const clampedPitch = Math.max(-16, Math.min(16, neededPitch));
    setPitchA(Number(clampedPitch.toFixed(2)));
    if (playSound) {
      djSoundEffects.playBeatSyncTone();
    }
    showFeedback("success", `⚡ Deck A sincronizado a ${effectiveBpmB} BPM`);
  };

  // Refs para recordar la pista activa y evitar recargas o reinicios no deseados entre bandejas
  const prevServerCurrentPlayingIdRef = useRef<string | null>(currentPlaying?.id || null);
  const prevCurrentPlayingIdRef = useRef<string | null>(currentPlaying?.id || null);
  const prevTrackAKeyRef = useRef<string | null>(null);
  const prevTrackBKeyRef = useRef<string | null>(null);
  const activeVideoIdARef = useRef<string | null>(null);
  const activeVideoIdBRef = useRef<string | null>(null);
  const activeTrackReqIdARef = useRef<string | null>(null);
  const activeTrackReqIdBRef = useRef<string | null>(null);
  const activeQueueEntryIdARef = useRef<string | null>(null);
  const activeQueueEntryIdBRef = useRef<string | null>(null);
  const lastFinishedDeckRef = useRef<"A" | "B" | null>(null);

  // Watchdog de reproducción real y detección de fallos de YouTube
  const onNextTrackRef = useRef(onNextTrack);
  useEffect(() => {
    onNextTrackRef.current = onNextTrack;
  }, [onNextTrack]);

  const showFeedbackRef = useRef(showFeedback);
  useEffect(() => {
    showFeedbackRef.current = showFeedback;
  }, [showFeedback]);

  const hasPlaybackStartedARef = useRef(false);
  const hasPlaybackStartedBRef = useRef(false);
  const deckTrackALoadedTimeRef = useRef(0);
  const deckTrackBLoadedTimeRef = useRef(0);
  const watchdogTimerARef = useRef<NodeJS.Timeout | null>(null);
  const watchdogTimerBRef = useRef<NodeJS.Timeout | null>(null);
  const lastSkippedTrackIdRef = useRef<string | null>(null);
  const handleClearDeckARef = useRef<(isAuto?: boolean) => void>(() => {});
  const handleClearDeckBRef = useRef<(isAuto?: boolean) => void>(() => {});

  // Helper para saltar tema automáticamente si el video no reproduce o tiene restricciones (Solo en modo Auto-Play)
  const triggerAutoSkipOnStall = useCallback((deckId: "A" | "B", trackTitle: string, trackId: string, reasonText?: string) => {
    // Si NO está en modo Auto-Play, NUNCA borrar la pista de la cabina (el DJ tiene control manual)
    if (!isAutoPlayMode) {
      console.warn(`[DJ Watchdog] Deck ${deckId}: "${trackTitle}" ${reasonText || "aviso"}. Modo manual activo, no se borra la pista.`);
      showFeedbackRef.current("error", `⚠️ "${trackTitle}": ${reasonText || "Error en YouTube"}`);
      return;
    }

    // Salvaguarda crítica: Si la bandeja ya está reproduciendo audio en vivo (hasStarted o segundos > 2), NUNCA borrar la pista
    const hasStarted = deckId === "A" ? hasPlaybackStartedARef.current : hasPlaybackStartedBRef.current;
    const currentSeconds = deckId === "A" ? playbackSecondsARef.current : playbackSecondsBRef.current;
    if (hasStarted || currentSeconds > 2) {
      console.warn(`[DJ Watchdog] Deck ${deckId}: "${trackTitle}" ya tiene reproducción en curso (${currentSeconds}s). Abortando auto-skip.`);
      return;
    }

    if (lastSkippedTrackIdRef.current === trackId) return;
    lastSkippedTrackIdRef.current = trackId;

    if (watchdogTimerARef.current) {
      clearTimeout(watchdogTimerARef.current);
      watchdogTimerARef.current = null;
    }
    if (watchdogTimerBRef.current) {
      clearTimeout(watchdogTimerBRef.current);
      watchdogTimerBRef.current = null;
    }

    // Vaciar y expulsar de inmediato la bandeja fallida para dejarla libre y disponible para el siguiente tema
    if (deckId === "A") {
      handleClearDeckARef.current?.(true);
    } else {
      handleClearDeckBRef.current?.(true);
    }

    const detail = reasonText || "no emitió audio o no reprodujo en YouTube";
    console.warn(`[DJ Watchdog] Deck ${deckId}: "${trackTitle}" ${detail}. Saltando al siguiente tema...`);
    showFeedbackRef.current(
      "error",
      `⚠️ "${trackTitle}" ${detail}. Saltando automáticamente al siguiente tema de la cola...`
    );

    // Avanzar inmediatamente al siguiente tema: priorizar pedidos de clientes, si no hay cola continuar con Biblioteca
    if (queueRef.current.length > 0) {
      onNextTrackRef.current();
    } else if (autoLibraryEnabledRef.current && autoLibrarySongsRef.current.length > 0) {
      playNextAutoLibraryRef.current(deckId === "A" ? "B" : "A");
    } else {
      onNextTrackRef.current();
    }

    // Restablecer el flag de salto tras 2.5s para no bloquear subsiguientes saltos si otra pista consecutiva falla
    setTimeout(() => {
      if (lastSkippedTrackIdRef.current === trackId) {
        lastSkippedTrackIdRef.current = null;
      }
    }, 2500);
  }, [isAutoPlayMode]);

  // Iniciar watchdog al solicitar reproducción en Deck A
  const startPlaybackWatchdogA = useCallback((track: SongRequestData, vid: string | null) => {
    if (!isAutoPlayMode) return;
    hasPlaybackStartedARef.current = false;
    if (watchdogTimerARef.current) {
      clearTimeout(watchdogTimerARef.current);
      watchdogTimerARef.current = null;
    }
    const trackId = track.id || vid || "track-a";
    const title = track.song?.title || track.customTitle || "Canción";

    // Dar tiempo suficiente (15 segundos) para que YouTube resuelva DNS, SSL, buffering y anuncios sin falsos positivos
    watchdogTimerARef.current = setTimeout(() => {
      if (isAutoPlayMode && isPlayingARef.current && !hasPlaybackStartedARef.current) {
        triggerAutoSkipOnStall("A", title, trackId, "no inició reproducción tras el tiempo límite");
      }
    }, 15000);
  }, [triggerAutoSkipOnStall, isAutoPlayMode]);

  // Iniciar watchdog al solicitar reproducción en Deck B
  const startPlaybackWatchdogB = useCallback((track: SongRequestData, vid: string | null) => {
    if (!isAutoPlayMode) return;
    hasPlaybackStartedBRef.current = false;
    if (watchdogTimerBRef.current) {
      clearTimeout(watchdogTimerBRef.current);
      watchdogTimerBRef.current = null;
    }
    const trackId = track.id || vid || "track-b";
    const title = track.song?.title || track.customTitle || "Canción";

    // Dar tiempo suficiente (15 segundos) para que YouTube resuelva DNS, SSL, buffering y anuncios sin falsos positivos
    watchdogTimerBRef.current = setTimeout(() => {
      if (isAutoPlayMode && isPlayingBRef.current && !hasPlaybackStartedBRef.current) {
        triggerAutoSkipOnStall("B", title, trackId, "no inició reproducción tras el tiempo límite");
      }
    }, 15000);
  }, [triggerAutoSkipOnStall, isAutoPlayMode]);

  // Cleanup de timers al desmontar
  useEffect(() => {
    return () => {
      if (watchdogTimerARef.current) clearTimeout(watchdogTimerARef.current);
      if (watchdogTimerBRef.current) clearTimeout(watchdogTimerBRef.current);
    };
  }, []);

  // Cargar pista en DECK A de forma completamente aislada
  const loadTrackIntoDeckA = async (
    track: SongRequestData,
    explicitVideoId?: string | null,
    queueEntryId?: string | null,
    force: boolean = false,
    autoPlay: boolean = false
  ) => {
    // Si se está limpiando una bandeja, descartar cargas automáticas en segundo plano
    if (isClearingDeckRef.current) {
      return;
    }

    // Si Deck A ya está reproduciendo, NUNCA permitir que una carga automática reinicie o interrumpa la reproducción
    if ((isPlayingARef.current || isPlayingA) && !force) {
      return;
    }

    const directId =
      explicitVideoId ||
      track.youtubeVideoId ||
      extractYoutubeId(track.notes);
    const trackKey = getTrackKey(track, directId);

    // Si ya está montada en Deck A o sonando con el mismo tema, NUNCA reiniciar ni interrumpir
    if (isPlayingARef.current || isPlayingA) {
      if (
        deckTrackA?.id === track.id ||
        activeTrackReqIdARef.current === track.id ||
        prevTrackAKeyRef.current === trackKey ||
        (directId && activeVideoIdARef.current === directId)
      ) {
        return;
      }
    }

    searchRequestIdA.current++;
    const reqId = searchRequestIdA.current;

    // Solo pausar si NO vamos a reproducir de inmediato
    if (!autoPlay && iframeRefA.current) {
      sendPlayerCommand(iframeRefA.current, "pauseVideo");
    }

    // Salvaguarda absoluta: Asegurar que si Deck B está sonando en vivo (ref real), continúe al aire sin pestañear
    if (isPlayingBRef.current) {
      setIsPlayingB(true);
      if (deckModeBRef.current === "youtube" && activeVideoIdBRef.current && !isEjectedBRef.current && iframeRefB.current) {
        sendPlayerCommand(iframeRefB.current, "playVideo");
      }
    }
    // Silenciar cualquier YouTube anterior de Deck A hasta que la nueva pista esté lista
    silenceYoutubeIframe(iframeRefA.current);
    deckModeARef.current = "youtube";
    setDeckModeA("youtube");
    resetNativeMediaElement(audioRefA.current, localAudioUrlA);
    setLocalAudioUrlA(null);
    setLocalAudioNameA(null);
    prevTrackAKeyRef.current = trackKey;
    activeTrackReqIdARef.current = track.id;
    activeQueueEntryIdARef.current = queueEntryId || null;
    activeVideoIdARef.current = null;
    videoIdARef.current = null;
    deckTrackALoadedTimeRef.current = Date.now();
    setPlaybackSecondsA(0);
    playbackSecondsARef.current = 0;
    setActiveLoopA(null);
    isEjectedARef.current = false;
    setIsEjectedA(false);
    setDeckTrackA(track);
    setManualTrackA(track);

    // Cancelar cualquier watchdog previo en esta bandeja para proteger la nueva pista
    if (watchdogTimerARef.current) {
      clearTimeout(watchdogTimerARef.current);
      watchdogTimerARef.current = null;
    }
    hasPlaybackStartedARef.current = false;

    // Determinamos si es seguro hacer autoPlay usando la ref en tiempo real (evita estado obsoleto tras fin de pista)
    const canAutoPlay = Boolean(autoPlay && !isPlayingBRef.current);

    if (directId) {
      activeVideoIdARef.current = directId;
      setVideoIdA(directId);
      setIsLoadingVideoA(false);
      if (canAutoPlay) {
        setIsPlayingA(true);
        isPlayingARef.current = true;
        setCrossfaderValue(-100);
        unlockAudioA();
        loadVideoIntoIframe(iframeRefA.current, directId, effectiveVolA || 80, true, "A");
        startPlaybackWatchdogA(track, directId);
        onPlaybackControl?.("PLAY", "A", {
          currentTime: 0,
          duration: track.song?.durationSeconds || 0,
          trackTitle: track.song?.title || track.customTitle || "Pista Deck A",
          trackArtist: track.song?.artist?.name || track.customArtist || "DJ Mix",
          videoId: directId,
          isVideo: true,
        });
        showFeedback("success", `▶ ¡Reproduciendo en vivo en Deck A! "${track.song?.title || track.customTitle}"`);
      } else {
        isPlayingARef.current = false;
        setIsPlayingA(false);
        loadVideoIntoIframe(iframeRefA.current, directId, effectiveVolA, false, "A");
        showFeedback("success", `🎬 Cargado "${track.song?.title || track.customTitle}" en Deck A (Listo para Play)`);
      }
      return;
    }

    const title = track.song?.title || track.customTitle || "";
    const artist = track.song?.artist?.name || track.customArtist || "";
    const query = `${title} ${artist}`.trim();

    if (!query) {
      setIsLoadingVideoA(false);
      return;
    }

    setIsLoadingVideoA(true);
    try {
      const res = await fetch(`/api/v1/karaoke/search?q=${encodeURIComponent(query)}&isKaraoke=false`);
      const data = await res.json();
      if (searchRequestIdA.current === reqId) {
        if (data.success && data.data?.results?.length > 0) {
          const resolvedId = data.data.results[0].id;
          activeVideoIdARef.current = resolvedId;
          setVideoIdA(resolvedId);
          if (canAutoPlay && !isPlayingBRef.current) {
            setIsPlayingA(true);
          if (isPlayingB || isPlayingBRef.current) {
            isPlayingBRef.current = false;
            setIsPlayingB(false);
            if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "pauseVideo");
            if (audioRefB.current) audioRefB.current.pause();
          }
            isPlayingARef.current = true;
            setCrossfaderValue(-100);
            unlockAudioA();
            loadVideoIntoIframe(iframeRefA.current, resolvedId, effectiveVolA || 80, true, "A");
            startPlaybackWatchdogA(track, resolvedId);
            onPlaybackControl?.("PLAY", "A", {
              currentTime: 0,
              duration: track.song?.durationSeconds || 0,
              trackTitle: track.song?.title || track.customTitle || "Pista Deck A",
              trackArtist: track.song?.artist?.name || track.customArtist || "DJ Mix",
              videoId: resolvedId,
              isVideo: true,
            });
            showFeedback("success", `▶ ¡Reproduciendo en vivo en Deck A! "${track.song?.title || track.customTitle}"`);
          } else {
            isPlayingARef.current = false;
            setIsPlayingA(false);
            loadVideoIntoIframe(iframeRefA.current, resolvedId, effectiveVolA, false, "A");
            showFeedback("success", `🎬 Cargado "${track.song?.title || track.customTitle}" en Deck A (Listo para Play)`);
          }
        } else {
          showFeedback("error", `No se encontró audio en YouTube para "${title}"`);
          if (canAutoPlay) {
            triggerAutoSkipOnStall("A", title, track.id, "no tiene audio disponible en YouTube");
          }
        }
      }
    } catch {
      if (searchRequestIdA.current === reqId) {
        showFeedback("error", "Error buscando audio para Deck A");
        if (canAutoPlay) {
          triggerAutoSkipOnStall("A", title, track.id, "falló en la búsqueda de audio");
        }
      }
    } finally {
      if (searchRequestIdA.current === reqId) {
        setIsLoadingVideoA(false);
      }
    }
  };

  // Cargar pista en DECK B de forma completamente aislada
  const loadTrackIntoDeckB = async (
    track: SongRequestData,
    queueEntryId?: string | null,
    explicitVideoId?: string | null,
    force: boolean = false,
    autoPlay: boolean = false
  ) => {
    // Si se está limpiando una bandeja, descartar cargas automáticas en segundo plano
    if (isClearingDeckRef.current) {
      return;
    }

    // Si Deck B ya está reproduciendo, NUNCA permitir que una carga automática reinicie o interrumpa la reproducción
    if ((isPlayingBRef.current || isPlayingB) && !force) {
      return;
    }

    const directId =
      explicitVideoId ||
      track.youtubeVideoId ||
      extractYoutubeId(track.notes);
    const trackKey = getTrackKey(track, directId);

    // Si ya está montada en Deck B o sonando con el mismo tema, NUNCA reiniciar ni interrumpir
    if (isPlayingBRef.current || isPlayingB) {
      if (
        deckTrackB?.id === track.id ||
        activeTrackReqIdBRef.current === track.id ||
        prevTrackBKeyRef.current === trackKey ||
        (directId && activeVideoIdBRef.current === directId)
      ) {
        return;
      }
    }

    searchRequestIdB.current++;
    const reqId = searchRequestIdB.current;

    // Solo pausar si NO vamos a reproducir de inmediato
    if (!autoPlay && iframeRefB.current) {
      sendPlayerCommand(iframeRefB.current, "pauseVideo");
    }

    // Salvaguarda absoluta: Asegurar que si Deck A está sonando en vivo (ref real), continúe al aire sin pestañear
    if (isPlayingARef.current) {
      setIsPlayingA(true);
      if (deckModeARef.current === "youtube" && activeVideoIdARef.current && !isEjectedARef.current && iframeRefA.current) {
        sendPlayerCommand(iframeRefA.current, "playVideo");
      }
    }
    // Silenciar cualquier YouTube anterior de Deck B hasta que la nueva pista esté lista
    silenceYoutubeIframe(iframeRefB.current);
    deckModeBRef.current = "youtube";
    setDeckModeB("youtube");
    resetNativeMediaElement(audioRefB.current, localAudioUrlB);
    setLocalAudioUrlB(null);
    setLocalAudioNameB(null);
    activeTrackReqIdBRef.current = track.id;
    activeQueueEntryIdBRef.current = queueEntryId || null;
    prevTrackBKeyRef.current = trackKey;
    activeVideoIdBRef.current = null;
    videoIdBRef.current = null;
    deckTrackBLoadedTimeRef.current = Date.now();
    setPlaybackSecondsB(0);
    playbackSecondsBRef.current = 0;
    setActiveLoopB(null);
    isEjectedBRef.current = false;
    setIsEjectedB(false);
    setDeckTrackB(track);
    setDeckQueueEntryIdB(queueEntryId || null);

    if (queueEntryId) {
      setSelectedQueueIdB(queueEntryId);
      setManualTrackB(null);
    } else {
      setSelectedQueueIdB(null);
      setManualTrackB(track);
    }

    // Cancelar cualquier watchdog previo en esta bandeja para proteger la nueva pista
    if (watchdogTimerBRef.current) {
      clearTimeout(watchdogTimerBRef.current);
      watchdogTimerBRef.current = null;
    }
    hasPlaybackStartedBRef.current = false;

    const canAutoPlay = Boolean(autoPlay && !isPlayingARef.current);

    if (directId) {
      activeVideoIdBRef.current = directId;
      setVideoIdB(directId);
      setIsLoadingVideoB(false);
      if (canAutoPlay) {
        setIsPlayingB(true);
        isPlayingBRef.current = true;
        setCrossfaderValue(100);
        unlockAudioB();
        loadVideoIntoIframe(iframeRefB.current, directId, effectiveVolB || 80, true, "B");
        startPlaybackWatchdogB(track, directId);
        onPlaybackControl?.("PLAY", "B", {
          currentTime: 0,
          duration: track.song?.durationSeconds || 0,
          trackTitle: track.song?.title || track.customTitle || "Pista Deck B",
          trackArtist: track.song?.artist?.name || track.customArtist || "DJ Mix",
          videoId: directId,
          isVideo: true,
        });
        showFeedback("success", `▶ ¡Reproduciendo en vivo en Deck B! "${track.song?.title || track.customTitle}"`);
      } else {
        isPlayingBRef.current = false;
        setIsPlayingB(false);
        loadVideoIntoIframe(iframeRefB.current, directId, effectiveVolB, false, "B");
        showFeedback("success", `🎬 Cargado "${track.song?.title || track.customTitle}" en Deck B (Listo para Play)`);
      }
      return;
    }

    const title = track.song?.title || track.customTitle || "";
    const artist = track.song?.artist?.name || track.customArtist || "";
    const query = `${title} ${artist}`.trim();

    if (!query) {
      setIsLoadingVideoB(false);
      return;
    }

    setIsLoadingVideoB(true);
    try {
      const res = await fetch(`/api/v1/karaoke/search?q=${encodeURIComponent(query)}&isKaraoke=false`);
      const data = await res.json();
      if (searchRequestIdB.current === reqId) {
        if (data.success && data.data?.results?.length > 0) {
          const resolvedId = data.data.results[0].id;
          activeVideoIdBRef.current = resolvedId;
          setVideoIdB(resolvedId);
          if (canAutoPlay && !isPlayingARef.current) {
            setIsPlayingB(true);
          if (isPlayingA || isPlayingARef.current) {
            isPlayingARef.current = false;
            setIsPlayingA(false);
            if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "pauseVideo");
            if (audioRefA.current) audioRefA.current.pause();
          }
            isPlayingBRef.current = true;
            setCrossfaderValue(100);
            unlockAudioB();
            loadVideoIntoIframe(iframeRefB.current, resolvedId, effectiveVolB || 80, true, "B");
            startPlaybackWatchdogB(track, resolvedId);
            onPlaybackControl?.("PLAY", "B", {
              currentTime: 0,
              duration: track.song?.durationSeconds || 0,
              trackTitle: track.song?.title || track.customTitle || "Pista Deck B",
              trackArtist: track.song?.artist?.name || track.customArtist || "DJ Mix",
              videoId: resolvedId,
              isVideo: true,
            });
            showFeedback("success", `▶ ¡Reproduciendo en vivo en Deck B! "${track.song?.title || track.customTitle}"`);
          } else {
            isPlayingBRef.current = false;
            setIsPlayingB(false);
            loadVideoIntoIframe(iframeRefB.current, resolvedId, effectiveVolB, false, "B");
            showFeedback("success", `🎬 Cargado "${track.song?.title || track.customTitle}" en Deck B (Listo para Play)`);
          }
        } else {
          showFeedback("error", `No se encontró audio en YouTube para "${title}"`);
          if (canAutoPlay) {
            triggerAutoSkipOnStall("B", title, track.id, "no tiene audio disponible en YouTube");
          }
        }
      }
    } catch {
      if (searchRequestIdB.current === reqId) {
        showFeedback("error", "Error buscando audio para Deck B");
        if (canAutoPlay) {
          triggerAutoSkipOnStall("B", title, track.id, "falló en la búsqueda de audio");
        }
      }
    } finally {
      if (searchRequestIdB.current === reqId) {
        setIsLoadingVideoB(false);
      }
    }
  };

  // Limpiar / Expulsar pista de DECK A (Aislamiento Total: Deck B NUNCA es afectada)
  const handleClearDeckA = useCallback((isAuto: boolean = false) => {
    isClearingDeckRef.current = !isAuto;
    if (!isAuto) {
      setTimeout(() => {
        isClearingDeckRef.current = false;
      }, 3000);
    } else {
      setTimeout(() => {
        isClearingDeckRef.current = false;
      }, 50);
    }

    searchRequestIdA.current++;
    isPlayingARef.current = false;
    isEjectedARef.current = true;
    prevTrackAKeyRef.current = null;
    activeVideoIdARef.current = null;
    videoIdARef.current = null;
    activeTrackReqIdARef.current = null;
    activeQueueEntryIdARef.current = null;
    hasPlaybackStartedARef.current = false;
    deckTrackALoadedTimeRef.current = 0;
    playbackSecondsARef.current = 0;

    if (watchdogTimerARef.current) {
      clearTimeout(watchdogTimerARef.current);
      watchdogTimerARef.current = null;
    }

    // Silenciar, pausar y detener por completo ambos motores (iframe YouTube + media nativo) sin seekTo(0)
    // para evitar el reinicio fantasma de ~1 segundo al finalizar o borrar la pista.
    silenceYoutubeIframe(iframeRefA.current);
    [150, 450].forEach((delay) => {
      setTimeout(() => {
        if (isEjectedARef.current || !activeVideoIdARef.current || deckModeARef.current !== "youtube") {
          silenceYoutubeIframe(iframeRefA.current);
        }
      }, delay);
    });

    resetNativeMediaElement(audioRefA.current, localAudioUrlA);
    setLocalAudioUrlA(null);
    setLocalAudioNameA(null);

    // El iframe permanece vivo en el DOM (Opción 1), silenciado y oculto tras el HUD de bandeja vacía
    setVideoIdA(null);
    setIsEjectedA(true);
    setDeckTrackA(null);
    setManualTrackA(null);
    setIsPlayingA(false);
    setPlaybackSecondsA(0);
    setActiveLoopA(null);
    setIsLoadingVideoA(false);
    setIsVideoA(false);

    // Salvaguarda absoluta: Asegurar que si Deck B está sonando en vivo (ref real), continúe al aire sin pestañear
    if (isPlayingBRef.current) {
      setIsPlayingB(true);
      if (deckModeBRef.current === "youtube" && activeVideoIdBRef.current && !isEjectedBRef.current && iframeRefB.current) {
        sendPlayerCommand(iframeRefB.current, "playVideo");
      }
    } else if (!isAuto) {
      onPlaybackControl?.("ENDED", "A");
    }
  }, [localAudioUrlA, onPlaybackControl]);

  // Limpiar / Expulsar pista de DECK B (Aislamiento Total: Deck A NUNCA es afectada)
  const handleClearDeckB = useCallback((isAuto: boolean = false) => {
    isClearingDeckRef.current = !isAuto;
    if (!isAuto) {
      setTimeout(() => {
        isClearingDeckRef.current = false;
      }, 3000);
    } else {
      setTimeout(() => {
        isClearingDeckRef.current = false;
      }, 50);
    }

    searchRequestIdB.current++;
    isPlayingBRef.current = false;
    isEjectedBRef.current = true;
    prevTrackBKeyRef.current = null;
    activeVideoIdBRef.current = null;
    videoIdBRef.current = null;
    activeTrackReqIdBRef.current = null;
    activeQueueEntryIdBRef.current = null;
    hasPlaybackStartedBRef.current = false;
    deckTrackBLoadedTimeRef.current = 0;
    playbackSecondsBRef.current = 0;

    if (watchdogTimerBRef.current) {
      clearTimeout(watchdogTimerBRef.current);
      watchdogTimerBRef.current = null;
    }

    // Silenciar, pausar y detener por completo ambos motores (iframe YouTube + media nativo) sin seekTo(0)
    // para evitar el reinicio fantasma de ~1 segundo al finalizar o borrar la pista.
    silenceYoutubeIframe(iframeRefB.current);
    [150, 450].forEach((delay) => {
      setTimeout(() => {
        if (isEjectedBRef.current || !activeVideoIdBRef.current || deckModeBRef.current !== "youtube") {
          silenceYoutubeIframe(iframeRefB.current);
        }
      }, delay);
    });

    resetNativeMediaElement(audioRefB.current, localAudioUrlB);
    setLocalAudioUrlB(null);
    setLocalAudioNameB(null);

    // El iframe permanece vivo en el DOM (Opción 1), silenciado y oculto tras el HUD de bandeja vacía
    setVideoIdB(null);
    setIsEjectedB(true);
    setDeckTrackB(null);
    setDeckQueueEntryIdB(null);
    setManualTrackB(null);
    setSelectedQueueIdB("EMPTY");
    setIsPlayingB(false);
    setPlaybackSecondsB(0);
    setActiveLoopB(null);
    setIsLoadingVideoB(false);
    setIsVideoB(false);
    setIsSyncedB(false);

    // Salvaguarda absoluta: Asegurar que si Deck A está sonando en vivo (ref real), continúe al aire sin pestañear
    if (isPlayingARef.current) {
      setIsPlayingA(true);
      if (deckModeARef.current === "youtube" && activeVideoIdARef.current && !isEjectedARef.current && iframeRefA.current) {
        sendPlayerCommand(iframeRefA.current, "playVideo");
      }
    } else if (!isAuto) {
      onPlaybackControl?.("ENDED", "B");
    }
  }, [localAudioUrlB, onPlaybackControl]);

  useEffect(() => {
    handleClearDeckARef.current = handleClearDeckA;
  }, [handleClearDeckA]);

  useEffect(() => {
    handleClearDeckBRef.current = handleClearDeckB;
  }, [handleClearDeckB]);

  // Limpieza total delegada para Bandeja A
  const handleClearVideoOnlyA = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    handleClearDeckA(false);
    showFeedback("info", "⏹ Bandeja A vaciada / Pista expulsada");
  };

  // Limpieza total delegada para Bandeja B
  const handleClearVideoOnlyB = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    handleClearDeckB(false);
    showFeedback("info", "⏹ Bandeja B vaciada / Pista expulsada");
  };

  // Manejador automático de fin de pista en DECK A
  const handleDeckAEnded = useCallback(() => {
    if (isEndingARef.current) return;
    isEndingARef.current = true;
    setTimeout(() => {
      isEndingARef.current = false;
    }, 2000);

    isPlayingARef.current = false;
    setIsPlayingA(false);
    if (audioRefA.current) {
      audioRefA.current.pause();
    }
    if (iframeRefA.current) {
      silenceYoutubeIframe(iframeRefA.current);
    }

    lastFinishedDeckRef.current = "A";

    // Si Deck B ya está en reproducción, mantenerlo al aire y direccionar el crossfader hacia Deck B
    const bAlreadyPlaying = isPlayingBRef.current;
    if (bAlreadyPlaying) {
      animateCrossfaderTo(100, 600);
      onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
      setEngancheDirection("B_TO_A");
      showFeedback("info", "🔄 Fin de pista Deck A. Bandeja limpia ➔ Crossfader en Deck B.");
    } else {
      onPlaybackControl?.("ENDED", "A", getDeckSyncDetails("A"));
      showFeedback("info", "🏁 Pista de Deck A finalizada. Limpiando bandeja...");
    }

    // Vaciar y limpiar siempre la bandeja Deck A al finalizar para que no quede estancada
    handleClearDeckA(true);

    // En modo Auto-Play o Auto-Biblioteca activado: PRIORIZAR pedidos de clientes; si la cola está vacía, continuar desde Biblioteca en Deck B
    if (!bAlreadyPlaying && (isAutoPlayMode || autoLibraryEnabledRef.current)) {
      const otherTrack = trackB || deckTrackB;
      const otherIsClientRequest = Boolean(otherTrack && otherTrack.table?.id !== "library");
      const hasClientQueue = queueRef.current.length > 0;
      const hasPendingClients = isAutoPlayMode && pendingRequestsRef.current.length > 0;

      if (otherIsClientRequest && otherTrack) {
        // Prioridad 1A: Ya hay un pedido de cliente montado en Deck B -> Enganche suave y reproducción inmediata
        unlockAudioB();
        setIsPlayingB(true);
        isPlayingBRef.current = true;
        if (deckModeB === "native" && audioRefB.current) {
          audioRefB.current.play().catch(() => {});
        } else if (iframeRefB.current) {
          sendPlayerCommand(iframeRefB.current, "unMute");
          sendPlayerCommand(iframeRefB.current, "setVolume", [Math.max(80, effectiveVolBRef.current || 80)]);
          sendPlayerCommand(iframeRefB.current, "playVideo");
        }
        animateCrossfaderTo(100, 500);
        setEngancheDirection("B_TO_A");
        showFeedback("success", `🔥 Pedido de cliente ➔ Deck B: "${otherTrack.song?.title || otherTrack.customTitle || "Siguiente Pista"}"`);
      } else if (hasClientQueue) {
        // Prioridad 1B: Hay pedidos de clientes esperando en la cola -> reproducir el pedido primero
        if (!nextTurnMode || nextTurnMode === "DISABLED") {
          onNextTrackRef.current?.();
        }
      } else if (hasPendingClients && onAcceptRequestRef.current) {
        // Prioridad 1C: Hay una solicitud pendiente de cliente -> aceptarla y darle paso
        const nextPending = pendingRequestsRef.current[0];
        Promise.resolve(onAcceptRequestRef.current(nextPending.id)).then(() => {
          setTimeout(() => onNextTrackRef.current?.(), 400);
        });
      } else if (otherTrack) {
        // Prioridad 2A: No hay pedidos de clientes, pero hay pista lista en Deck B -> reproducir de inmediato
        unlockAudioB();
        setIsPlayingB(true);
        isPlayingBRef.current = true;
        if (deckModeB === "native" && audioRefB.current) {
          audioRefB.current.play().catch(() => {});
        } else if (iframeRefB.current) {
          sendPlayerCommand(iframeRefB.current, "unMute");
          sendPlayerCommand(iframeRefB.current, "setVolume", [Math.max(80, effectiveVolBRef.current || 80)]);
          sendPlayerCommand(iframeRefB.current, "playVideo");
        }
        animateCrossfaderTo(100, 500);
        setEngancheDirection("B_TO_A");
        showFeedback("success", `🎧 Enganche automático ➔ Deck B: "${otherTrack.song?.title || otherTrack.customTitle || "Siguiente Pista"}"`);
      } else {
        // Prioridad 2B: Cola vacía -> continuar automáticamente desde Biblioteca (Aleatorio o Género) en Deck B
        if (autoLibraryEnabledRef.current && autoLibrarySongsRef.current.length > 0) {
          // Si la pista que terminó era un pedido de cliente en el servidor, liberarlo en segundo plano
          if (currentPlaying) {
            onNextTrackRef.current?.();
          }
          animateCrossfaderTo(100, 400);
          playNextAutoLibraryRef.current("B");
        } else if (isAutoPlayMode && (!nextTurnMode || nextTurnMode === "DISABLED")) {
          onNextTrackRef.current?.();
        }
      }
    }
  }, [
    isPlayingB,
    deckModeA,
    onPlaybackControl,
    getDeckSyncDetails,
    showFeedback,
    isAutoPlayMode,
    nextTurnMode,
    handleClearDeckA,
    trackB,
    deckTrackB,
    animateCrossfaderTo,
  ]);

  // Manejador automático de fin de pista en DECK B
  const handleDeckBEnded = useCallback(() => {
    if (isEndingBRef.current) return;
    isEndingBRef.current = true;
    setTimeout(() => {
      isEndingBRef.current = false;
    }, 2000);

    isPlayingBRef.current = false;
    setIsPlayingB(false);
    if (audioRefB.current) {
      audioRefB.current.pause();
    }
    if (iframeRefB.current) {
      silenceYoutubeIframe(iframeRefB.current);
    }

    lastFinishedDeckRef.current = "B";

    // Si Deck A ya está en reproducción, mantenerlo al aire y direccionar el crossfader hacia Deck A
    const aAlreadyPlaying = isPlayingARef.current;
    if (aAlreadyPlaying) {
      animateCrossfaderTo(-100, 600);
      onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
      setEngancheDirection("A_TO_B");
      showFeedback("info", "🔄 Fin de pista Deck B. Bandeja limpia ➔ Crossfader en Deck A.");
    } else {
      onPlaybackControl?.("ENDED", "B", getDeckSyncDetails("B"));
      showFeedback("info", "🏁 Pista de Deck B finalizada. Limpiando bandeja...");
    }

    // Vaciar y limpiar siempre la bandeja Deck B al finalizar para que no quede estancada
    handleClearDeckB(true);

    // En modo Auto-Play o Auto-Biblioteca activado: PRIORIZAR pedidos de clientes; si la cola está vacía, continuar desde Biblioteca en Deck A
    if (!aAlreadyPlaying && (isAutoPlayMode || autoLibraryEnabledRef.current)) {
      const otherTrack = trackA || deckTrackA;
      const otherIsClientRequest = Boolean(otherTrack && otherTrack.table?.id !== "library");
      const hasClientQueue = queueRef.current.length > 0;
      const hasPendingClients = isAutoPlayMode && pendingRequestsRef.current.length > 0;

      if (otherIsClientRequest && otherTrack) {
        // Prioridad 1A: Ya hay un pedido de cliente montado en Deck A -> Enganche suave y reproducción inmediata
        unlockAudioA();
        setIsPlayingA(true);
        isPlayingARef.current = true;
        if (deckModeA === "native" && audioRefA.current) {
          audioRefA.current.play().catch(() => {});
        } else if (iframeRefA.current) {
          sendPlayerCommand(iframeRefA.current, "unMute");
          sendPlayerCommand(iframeRefA.current, "setVolume", [Math.max(80, effectiveVolARef.current || 80)]);
          sendPlayerCommand(iframeRefA.current, "playVideo");
        }
        animateCrossfaderTo(-100, 500);
        setEngancheDirection("A_TO_B");
        showFeedback("success", `🔥 Pedido de cliente ➔ Deck A: "${otherTrack.song?.title || otherTrack.customTitle || "Siguiente Pista"}"`);
      } else if (hasClientQueue) {
        // Prioridad 1B: Hay pedidos de clientes esperando en la cola -> reproducir el pedido primero
        if (!nextTurnMode || nextTurnMode === "DISABLED") {
          onNextTrackRef.current?.();
        }
      } else if (hasPendingClients && onAcceptRequestRef.current) {
        // Prioridad 1C: Hay una solicitud pendiente de cliente -> aceptarla y darle paso
        const nextPending = pendingRequestsRef.current[0];
        Promise.resolve(onAcceptRequestRef.current(nextPending.id)).then(() => {
          setTimeout(() => onNextTrackRef.current?.(), 400);
        });
      } else if (otherTrack) {
        // Prioridad 2A: No hay pedidos de clientes, pero hay pista lista en Deck A -> reproducir de inmediato
        unlockAudioA();
        setIsPlayingA(true);
        isPlayingARef.current = true;
        if (deckModeA === "native" && audioRefA.current) {
          audioRefA.current.play().catch(() => {});
        } else if (iframeRefA.current) {
          sendPlayerCommand(iframeRefA.current, "unMute");
          sendPlayerCommand(iframeRefA.current, "setVolume", [Math.max(80, effectiveVolARef.current || 80)]);
          sendPlayerCommand(iframeRefA.current, "playVideo");
        }
        animateCrossfaderTo(-100, 500);
        setEngancheDirection("A_TO_B");
        showFeedback("success", `🎧 Enganche automático ➔ Deck A: "${otherTrack.song?.title || otherTrack.customTitle || "Siguiente Pista"}"`);
      } else {
        // Prioridad 2B: Cola vacía -> continuar automáticamente desde Biblioteca (Aleatorio o Género) en Deck A
        if (autoLibraryEnabledRef.current && autoLibrarySongsRef.current.length > 0) {
          // Si la pista que terminó era un pedido de cliente en el servidor, liberarlo en segundo plano
          if (currentPlaying) {
            onNextTrackRef.current?.();
          }
          animateCrossfaderTo(-100, 400);
          playNextAutoLibraryRef.current("A");
        } else if (isAutoPlayMode && (!nextTurnMode || nextTurnMode === "DISABLED")) {
          onNextTrackRef.current?.();
        }
      }
    }
  }, [
    isPlayingA,
    deckModeB,
    onPlaybackControl,
    getDeckSyncDetails,
    showFeedback,
    isAutoPlayMode,
    nextTurnMode,
    handleClearDeckB,
    trackA,
    deckTrackA,
    animateCrossfaderTo,
  ]);

  useEffect(() => {
    handleDeckAEndedRef.current = handleDeckAEnded;
  }, [handleDeckAEnded]);

  useEffect(() => {
    handleDeckBEndedRef.current = handleDeckBEnded;
  }, [handleDeckBEnded]);

  // Listener robusto de eventos postMessage de YouTube: onReady, onStateChange, onError y sincronización de tiempo
  useEffect(() => {
    const handleWindowMessage = (event: MessageEvent) => {
      if (!event.data) return;
      let data: any;
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }

      if (!data || typeof data !== "object") return;

      const winA = iframeRefA.current?.contentWindow;
      const winB = iframeRefB.current?.contentWindow;

      let deck: "A" | "B" | null = null;
      if (winA && event.source === winA) {
        deck = "A";
      } else if (winB && event.source === winB) {
        deck = "B";
      } else if (data.id === 1 || data.id === "1" || data.widgetid === 1 || data.widgetid === "1") {
        deck = "A";
      } else if (data.id === 2 || data.id === "2" || data.widgetid === 2 || data.widgetid === "2") {
        deck = "B";
      }

      if (!deck) return;

      // 1. Handshake inicial onReady / initialDelivery: Si la bandeja debía sonar, disparar arranque inmediato
      if (data.event === "onReady" || data.event === "initialDelivery") {
        const targetIframe = deck === "A" ? iframeRefA.current : iframeRefB.current;
        const isTargetPlaying = deck === "A" ? isPlayingARef.current : isPlayingBRef.current;
        const isTargetEjected = deck === "A" ? isEjectedARef.current : isEjectedBRef.current;
        const targetDeckMode = deck === "A" ? deckModeARef.current : deckModeBRef.current;
        const activeVid = deck === "A" ? activeVideoIdARef.current : activeVideoIdBRef.current;
        const hasStarted = deck === "A" ? hasPlaybackStartedARef.current : hasPlaybackStartedBRef.current;
        const effectiveVol = deck === "A" ? (effectiveVolARef.current || 80) : (effectiveVolBRef.current || 80);

        if (targetIframe) {
          sendPlayerCommand(targetIframe, "addEventListener", ["onStateChange"]);
          sendPlayerCommand(targetIframe, "addEventListener", ["onError"]);
          if (isTargetPlaying && !isTargetEjected && targetDeckMode === "youtube" && activeVid) {
            if (!hasStarted) {
              sendPlayerCommand(targetIframe, "loadVideoById", [activeVid, 0]);
            }
            sendPlayerCommand(targetIframe, "unMute");
            sendPlayerCommand(targetIframe, "setVolume", [Math.max(effectiveVol, 80)]);
            sendPlayerCommand(targetIframe, "playVideo");
          } else if (isTargetEjected || targetDeckMode !== "youtube" || !activeVid) {
            silenceYoutubeIframe(targetIframe);
          }
        }
      }

      // 2. Extraer playerState
      let playerState: number | null = null;
      if (data.event === "onStateChange" && typeof data.info === "number") {
        playerState = data.info;
      } else if (data.info && typeof data.info.playerState === "number") {
        playerState = data.info.playerState;
      }

      const isTargetEjected = deck === "A" ? isEjectedARef.current : isEjectedBRef.current;
      const targetDeckMode = deck === "A" ? deckModeARef.current : deckModeBRef.current;
      const activeVid = deck === "A" ? activeVideoIdARef.current : activeVideoIdBRef.current;
      const isTargetPlaying = deck === "A" ? isPlayingARef.current : isPlayingBRef.current;
      const targetIframe = deck === "A" ? iframeRefA.current : iframeRefB.current;

      // Confirmación de que el video está reproduciendo o cargando chunks (playerState === 1 jugando, playerState === 3 buffering)
      if (playerState === 1 || playerState === 3) {
        // Si la bandeja está expulsada, vacía o en modo nativo, cortar inmediatamente cualquier reproducción fantasma en segundo plano
        if (isTargetEjected || targetDeckMode !== "youtube" || !activeVid) {
          silenceYoutubeIframe(targetIframe);
          return;
        }
        // Si la bandeja está pausada explícitamente por el DJ, no desmutear ni re-activar
        if (!isTargetPlaying) {
          if (playerState === 1) {
            sendPlayerCommand(targetIframe, "pauseVideo");
          }
          return;
        }

        if (deck === "A") {
          hasPlaybackStartedARef.current = true;
          if (watchdogTimerARef.current) {
            clearTimeout(watchdogTimerARef.current);
            watchdogTimerARef.current = null;
          }
          if (playerState === 1) {
            sendPlayerCommand(iframeRefA.current, "unMute");
            sendPlayerCommand(iframeRefA.current, "setVolume", [effectiveVolARef.current || 80]);
          }
        } else {
          hasPlaybackStartedBRef.current = true;
          if (watchdogTimerBRef.current) {
            clearTimeout(watchdogTimerBRef.current);
            watchdogTimerBRef.current = null;
          }
          if (playerState === 1) {
            sendPlayerCommand(iframeRefB.current, "unMute");
            sendPlayerCommand(iframeRefB.current, "setVolume", [effectiveVolBRef.current || 80]);
          }
        }
      }

      // 3. Detección proactiva de errores de YouTube (101/150 bloqueo de derechos, 100 no existe, 2/5 enlace inválido)
      let errorCode: number | null = null;
      if (data.event === "onError") {
        if (typeof data.info === "number" && data.info > 0) {
          errorCode = data.info;
        } else if (typeof data.info?.errorCode === "number" && data.info.errorCode > 0) {
          errorCode = data.info.errorCode;
        } else if (typeof data.info?.error === "number" && data.info.error > 0) {
          errorCode = data.info.error;
        }
      }

      if (errorCode !== null && errorCode > 0) {
        const currentTrack = deck === "A" ? (deckTrackA || trackA) : (deckTrackB || trackB);
        const title = currentTrack?.song?.title || currentTrack?.customTitle || "Canción";
        const trackKey = currentTrack?.id || (deck === "A" ? activeVideoIdARef.current : activeVideoIdBRef.current) || deck;

        let reason = "no permite reproducción en YouTube";
        if (errorCode === 101 || errorCode === 150) {
          reason = "tiene restringida la reproducción externa por derechos de autor (Error 150)";
        } else if (errorCode === 100) {
          reason = "fue eliminado o es privado en YouTube (Error 100)";
        } else if (errorCode === 2) {
          reason = "tiene un enlace o ID no válido (Error 2)";
        } else if (errorCode === 5) {
          reason = "no puede reproducirse en el reproductor HTML5 (Error 5)";
        }

        triggerAutoSkipOnStall(deck, title, trackKey, reason);
        return;
      }

      // 4. Sincronización continua de tiempo real y duración si YouTube entrega datos
      if (!isTargetEjected && targetDeckMode === "youtube" && activeVid) {
        if (typeof data.info?.duration === "number" && data.info.duration > 0) {
          const d = Math.floor(data.info.duration);
          if (deck === "A") {
            setRealDurationA(d);
          } else {
            setRealDurationB(d);
          }
        }

        if (isTargetPlaying && typeof data.info?.currentTime === "number" && data.info.currentTime > 0) {
          if (deck === "A") {
            hasPlaybackStartedARef.current = true;
            if (watchdogTimerARef.current) {
              clearTimeout(watchdogTimerARef.current);
              watchdogTimerARef.current = null;
            }
            setPlaybackSecondsA(Math.floor(data.info.currentTime));
          } else {
            hasPlaybackStartedBRef.current = true;
            if (watchdogTimerBRef.current) {
              clearTimeout(watchdogTimerBRef.current);
              watchdogTimerBRef.current = null;
            }
            setPlaybackSecondsB(Math.floor(data.info.currentTime));
          }
        }
      }

      // 5. Fin normal de la canción (playerState === 0)
      if (playerState === 0) {
        if (isClearingDeckRef.current) return;
        // Si la bandeja ya fue vaciada, expulsada, pausada o está en modo nativo, NUNCA reanudar con playVideo
        if (isTargetEjected || targetDeckMode !== "youtube" || !activeVid || !isTargetPlaying) {
          return;
        }

        const currentSeconds = deck === "A" ? playbackSecondsARef.current : playbackSecondsBRef.current;
        const currentDuration = deck === "A" ? Math.max(30, trackADuration) : Math.max(30, trackBDuration);
        const loadedTime = deck === "A" ? deckTrackALoadedTimeRef.current : deckTrackBLoadedTimeRef.current;
        const timeSinceLoaded = loadedTime > 0 ? Date.now() - loadedTime : 999999;
        const isNearEnd = currentDuration > 0 && currentSeconds >= currentDuration - 10;

        // Salvaguarda: Una canción NUNCA finaliza legítimamente en menos de 20 segundos de haber sido montada o reproducida
        // (salvo que el DJ haya saltado manualmente cerca del final).
        if (!isNearEnd && (timeSinceLoaded < 20000 || (currentSeconds < 20 && currentSeconds < currentDuration - 5))) {
          console.warn(`[DJ Console] Ignorando playerState === 0 prematuro (montada hace ${Math.round(timeSinceLoaded / 1000)}s, ${currentSeconds}s de reproducción) en Deck ${deck}. Reanudando reproducción...`);
          if (targetIframe) {
            sendPlayerCommand(targetIframe, "playVideo");
          }
          return;
        }

        if (deck === "A") {
          handleDeckAEndedRef.current?.();
        } else {
          handleDeckBEndedRef.current?.();
        }
      }
    };

    window.addEventListener("message", handleWindowMessage);
    return () => {
      window.removeEventListener("message", handleWindowMessage);
    };
  }, [trackADuration, trackBDuration, triggerAutoSkipOnStall, deckTrackA, deckTrackB, trackA, trackB]);

  // Carga inicial no reactiva: Solo monta el tema que ya esté al aire si la bandeja A está vacía
  const initialLoadedA = useRef(false);

  useEffect(() => {
    if (!initialLoadedA.current && currentPlaying?.songRequest && !isEjectedA && !deckTrackA) {
      initialLoadedA.current = true;
      loadTrackIntoDeckA(currentPlaying.songRequest, currentPlaying.youtubeVideoId, currentPlaying.id, false, isAutoPlayMode);
    }
  }, [currentPlaying?.id, isEjectedA, isAutoPlayMode]);

  // Función para determinar inteligentemente cuál bandeja está libre para recibir la pista
  const determineFreeDeck = (requested?: "AUTO" | "A" | "B"): "A" | "B" => {
    if (requested === "A") return "A";
    if (requested === "B") return "B";

    const isAEmpty = !trackA || isEjectedA;
    const isBEmpty = !trackB || isEjectedB;

    // 1. Si alguna bandeja está reproduciendo, la OTRA es la única libre
    if ((isPlayingA || isPlayingARef.current) && !(isPlayingB || isPlayingBRef.current)) return "B";
    if ((isPlayingB || isPlayingBRef.current) && !(isPlayingA || isPlayingARef.current)) return "A";

    // 2. Si alguna bandeja está completamente vacía (sin pista o expulsada)
    if (isAEmpty && !isBEmpty) return "A";
    if (isBEmpty && !isAEmpty) return "B";
    if (isAEmpty && isBEmpty) return "A";

    // 3. Si ambas están sonando o ambas en pausa: según hacia dónde esté inclinado el crossfader
    // Si el crossfader favorece A (< 0), el público escucha A -> montar en B
    if (crossfaderValue < 0) return "B";
    // Si el crossfader favorece B (> 0), el público escucha B -> montar en A
    if (crossfaderValue > 0) return "A";

    // 4. Por defecto: si Deck A tiene pista, montar en B; si no, en A
    return trackA ? "B" : "A";
  };

  const lastHandledLoadTimestamp = useRef<number>(0);

  // Carga reactiva inmediata disparada desde la cola de reproducción del DJ
  useEffect(() => {
    if (!pendingDeckLoad || pendingDeckLoad.timestamp === lastHandledLoadTimestamp.current) return;
    lastHandledLoadTimestamp.current = pendingDeckLoad.timestamp;

    const { entry, targetDeck = "AUTO", autoPlay: requestedAutoPlay } = pendingDeckLoad;

    const resolvedTarget = determineFreeDeck(targetDeck);
    const title = entry.songRequest.song?.title || entry.songRequest.customTitle || "Tema";
    const tableLabel = entry.songRequest.table?.label ? ` (${entry.songRequest.table.label})` : "";

    const shouldAutoPlay =
      requestedAutoPlay === true ||
      (Boolean(isAutoPlayMode) && !isPlayingA && !isPlayingB && !isPlayingARef.current && !isPlayingBRef.current);

    if (resolvedTarget === "A") {
      if (!isPlayingARef.current && !isPlayingA) {
        loadTrackIntoDeckA(entry.songRequest, entry.youtubeVideoId, entry.id, false, shouldAutoPlay);
        if (!shouldAutoPlay) {
          showFeedback("success", `🎧 Cargada en Bandeja A: "${title}"${tableLabel} (Listo para Play)`);
        }
      }
    } else {
      if (!isPlayingBRef.current && !isPlayingB) {
        loadTrackIntoDeckB(entry.songRequest, entry.id, entry.youtubeVideoId, false, shouldAutoPlay);
        if (!shouldAutoPlay) {
          showFeedback("success", `🎧 Cargada en Bandeja B: "${title}"${tableLabel} (Listo para Play)`);
        }
      }
    }

    if (onDeckLoaded) onDeckLoaded();
  }, [pendingDeckLoad, isPlayingA, isPlayingB, isAutoPlayMode]);

  // Avance de tema del servidor / Sincronización cuando entra un nuevo tema al aire
  useEffect(() => {
    if (isClearingDeckRef.current) return;
    const currentId = currentPlaying?.id || null;
    if (!currentId) {
      prevServerCurrentPlayingIdRef.current = null;
      // NUNCA vaciar ni interrumpir bandejas que estén en reproducción activa
      return;
    }

    if (currentId && currentId !== prevServerCurrentPlayingIdRef.current) {
      prevServerCurrentPlayingIdRef.current = currentId;

      if (!currentPlaying?.songRequest) return;

      const currentReqId = currentPlaying.songRequest.id;
      const currentEntryId = currentPlaying.id;
      const title = currentPlaying.songRequest.song?.title || currentPlaying.songRequest.customTitle || "Tema";
      const tableLabel = currentPlaying.songRequest.table?.label ? ` (${currentPlaying.songRequest.table.label})` : "";

      // Verificar si la pista ya está cargada en alguna de las bandejas
      const isAlreadyInA =
        trackA?.id === currentReqId ||
        deckTrackA?.id === currentReqId ||
        activeTrackReqIdARef.current === currentReqId ||
        activeQueueEntryIdARef.current === currentEntryId ||
        videoIdA === currentPlaying.youtubeVideoId ||
        (Boolean(currentPlaying.youtubeVideoId) && activeVideoIdARef.current === currentPlaying.youtubeVideoId);

      const isAlreadyInB =
        trackB?.id === currentReqId ||
        deckTrackB?.id === currentReqId ||
        deckQueueEntryIdB === currentEntryId ||
        selectedQueueIdB === currentEntryId ||
        activeTrackReqIdBRef.current === currentReqId ||
        activeQueueEntryIdBRef.current === currentEntryId ||
        videoIdB === currentPlaying.youtubeVideoId ||
        (Boolean(currentPlaying.youtubeVideoId) && activeVideoIdBRef.current === currentPlaying.youtubeVideoId);

      // Si ya está en Bandeja A y está en pausa mientras el modo Auto-Play está activo:
      if (isAlreadyInA) {
        if (!isPlayingA && !isPlayingARef.current) {
          unlockAudioA();
          setCrossfaderValue(-100);
          if (iframeRefA.current) {
            sendPlayerCommand(iframeRefA.current, "unMute");
            sendPlayerCommand(iframeRefA.current, "setVolume", [Math.max(80, effectiveVolA)]);
            sendPlayerCommand(iframeRefA.current, "playVideo");
          }
          isPlayingARef.current = true;
          setIsPlayingA(true);
          if (isPlayingB || isPlayingBRef.current) {
            isPlayingBRef.current = false;
            setIsPlayingB(false);
            if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "pauseVideo");
            if (audioRefB.current) audioRefB.current.pause();
          }
          onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
          showFeedback("success", `▶ ¡Reproduciendo en Deck A! "${title}"`);
        }
        return;
      }

      // Si ya está en Bandeja B y está en pausa mientras el modo Auto-Play está activo:
      if (isAlreadyInB) {
        if (!isPlayingB && !isPlayingBRef.current) {
          unlockAudioB();
          setCrossfaderValue(100);
          if (iframeRefB.current) {
            sendPlayerCommand(iframeRefB.current, "unMute");
            sendPlayerCommand(iframeRefB.current, "setVolume", [Math.max(80, effectiveVolB)]);
            sendPlayerCommand(iframeRefB.current, "playVideo");
          }
          isPlayingBRef.current = true;
          setIsPlayingB(true);
          if (isPlayingA || isPlayingARef.current) {
            isPlayingARef.current = false;
            setIsPlayingA(false);
            if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "pauseVideo");
            if (audioRefA.current) audioRefA.current.pause();
          }
          onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
          showFeedback("success", `▶ ¡Reproduciendo en Deck B! "${title}"`);
        }
        return;
      }

      // Solo montar en una bandeja que esté verdaderamente libre (sin tema y sin reproducción activa)
      // NUNCA vaciar ni interrumpir ninguna bandeja que tenga tema o esté sonando en vivo
      const isAOccupied = Boolean(trackA) || Boolean(deckTrackA) || isPlayingA || isPlayingARef.current || Boolean(activeVideoIdARef.current);
      const isBOccupied = Boolean(trackB) || Boolean(deckTrackB) || isPlayingB || isPlayingBRef.current || Boolean(activeVideoIdBRef.current);

      const shouldAutoPlay = Boolean(isAutoPlayMode) && !isPlayingA && !isPlayingB && !isPlayingARef.current && !isPlayingBRef.current;

      if (!isAOccupied && !isBOccupied) {
        // Ambas bandejas libres: alternar inteligentemente hacia la bandeja opuesta a la que acabó de terminar
        const targetDeck = lastFinishedDeckRef.current === "A" ? "B" : "A";
        if (targetDeck === "B") {
          loadTrackIntoDeckB(currentPlaying.songRequest, currentPlaying.id, currentPlaying.youtubeVideoId, false, shouldAutoPlay);
          if (!shouldAutoPlay) {
            showFeedback("info", `🎧 Montada en Bandeja B: "${title}"${tableLabel} (Listo para Play)`);
          }
        } else {
          loadTrackIntoDeckA(currentPlaying.songRequest, currentPlaying.youtubeVideoId, currentPlaying.id, false, shouldAutoPlay);
          if (!shouldAutoPlay) {
            showFeedback("info", `🎧 Montada en Bandeja A: "${title}"${tableLabel} (Listo para Play)`);
          }
        }
      } else if (!isAOccupied && !isPlayingARef.current) {
        loadTrackIntoDeckA(currentPlaying.songRequest, currentPlaying.youtubeVideoId, currentPlaying.id, false, shouldAutoPlay);
        if (!shouldAutoPlay) {
          showFeedback("info", `🎧 Montada en Bandeja A: "${title}"${tableLabel} (Listo para Play)`);
        }
      } else if (!isBOccupied && !isPlayingBRef.current) {
        loadTrackIntoDeckB(currentPlaying.songRequest, currentPlaying.id, currentPlaying.youtubeVideoId, false, shouldAutoPlay);
        if (!shouldAutoPlay) {
          showFeedback("info", `🎧 Montada en Bandeja B: "${title}"${tableLabel} (Listo para Play)`);
        }
      }
    }
  }, [currentPlaying?.id, trackA?.id, trackB?.id, isPlayingA, isPlayingB, isAutoPlayMode]);

  // Detección inteligente de dirección para Auto-Enganche según la bandeja que está al aire
  useEffect(() => {
    if (isEnganchando) return;
    if (isPlayingA && !isPlayingB && crossfaderValue <= 0) {
      setEngancheDirection("A_TO_B");
    } else if (isPlayingB && !isPlayingA && crossfaderValue >= 0) {
      setEngancheDirection("B_TO_A");
    }
  }, [isPlayingA, isPlayingB, crossfaderValue, isEnganchando]);

  // Sincronización de volumen y mute en Deck A
  useEffect(() => {
    if (videoIdA && !isEjectedA && deckModeA === "youtube" && iframeRefA.current) {
      if (isMasterMuted || channelVolA === 0 || masterVolume === 0) {
        sendPlayerCommand(iframeRefA.current, "mute");
        sendPlayerCommand(iframeRefA.current, "setVolume", [0]);
      } else {
        sendPlayerCommand(iframeRefA.current, "unMute");
        sendPlayerCommand(iframeRefA.current, "setVolume", [Math.max(1, effectiveVolA)]);
      }
    }
  }, [effectiveVolA, videoIdA, isEjectedA, deckModeA, isMasterMuted, channelVolA, masterVolume]);

  // Sincronización de volumen y mute en Deck B
  useEffect(() => {
    if (videoIdB && !isEjectedB && deckModeB === "youtube" && iframeRefB.current) {
      if (isMasterMuted || channelVolB === 0 || masterVolume === 0) {
        sendPlayerCommand(iframeRefB.current, "mute");
        sendPlayerCommand(iframeRefB.current, "setVolume", [0]);
      } else {
        sendPlayerCommand(iframeRefB.current, "unMute");
        sendPlayerCommand(iframeRefB.current, "setVolume", [Math.max(1, effectiveVolB)]);
      }
    }
  }, [effectiveVolB, videoIdB, isEjectedB, deckModeB, isMasterMuted, channelVolB, masterVolume]);

  // Sincronización de Play/Pausa en Deck A (Estricta y aislada: sin dependencias espurias de volumen)
  useEffect(() => {
    if (!videoIdA || isEjectedA || deckModeA !== "youtube" || !iframeRefA.current) return;
    if (isPlayingA) {
      sendPlayerCommand(iframeRefA.current, "playVideo");
    } else {
      sendPlayerCommand(iframeRefA.current, "pauseVideo");
    }
  }, [isPlayingA, videoIdA, isEjectedA, deckModeA]);

  // Sincronización de Play/Pausa en Deck B (Estricta y aislada: sin dependencias espurias de volumen)
  useEffect(() => {
    if (!videoIdB || isEjectedB || deckModeB !== "youtube" || !iframeRefB.current) return;
    if (isPlayingB) {
      sendPlayerCommand(iframeRefB.current, "playVideo");
    } else {
      sendPlayerCommand(iframeRefB.current, "pauseVideo");
    }
  }, [isPlayingB, videoIdB, isEjectedB, deckModeB]);

  // Sincronización de Pitch Fader (Playback Rate)
  useEffect(() => {
    if (!videoIdA || !iframeRefA.current) return;
    const rate = Math.max(0.5, Math.min(2.0, Number((1 + pitchA / 100).toFixed(2))));
    sendPlayerCommand(iframeRefA.current, "setPlaybackRate", [rate]);
  }, [pitchA, videoIdA]);

  useEffect(() => {
    if (!videoIdB || !iframeRefB.current) return;
    const rate = Math.max(0.5, Math.min(2.0, Number((1 + pitchB / 100).toFixed(2))));
    sendPlayerCommand(iframeRefB.current, "setPlaybackRate", [rate]);
  }, [pitchB, videoIdB]);

  // Búsqueda en YouTube o carga directa de URL para Deck A
  const handleSearchYtA = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    // Carga directa si es URL o ID de YouTube
    const directId = extractYoutubeId(trimmed);
    if (directId) {
      setIsSearchingA(true);
      fetch(`/api/v1/karaoke/search?q=${encodeURIComponent(directId)}&isKaraoke=false`)
        .then((r) => r.json())
        .then((data) => {
          const first = data.data?.results?.[0];
          const title = first?.parsedTitle || first?.title || "Video de YouTube";
          const artist = first?.parsedArtist || first?.channelTitle || "Enlace Directo";
          loadTrackIntoDeckA(
            {
              id: `yt-${directId}`,
              status: "MANUAL",
              customTitle: title,
              customArtist: artist,
              notes: `https://www.youtube.com/watch?v=${directId}`,
              createdAt: new Date().toISOString(),
              table: { id: "dj-booth", number: 0, label: "Cabina DJ" },
              guestSession: null,
              song: {
                id: `yt-${directId}`,
                title,
                durationSeconds: 210,
                genre: "YouTube",
                bpm: 124,
                key: "8A / Am",
                artist: { name: artist },
              },
              youtubeVideoId: directId,
            },
            directId,
            null,
            true
          );
        })
        .catch(() => {
          loadTrackIntoDeckA(
            {
              id: `yt-${directId}`,
              status: "MANUAL",
              customTitle: "Video de YouTube",
              customArtist: "Enlace Directo",
              notes: `https://www.youtube.com/watch?v=${directId}`,
              createdAt: new Date().toISOString(),
              table: { id: "dj-booth", number: 0, label: "Cabina DJ" },
              guestSession: null,
              song: {
                id: `yt-${directId}`,
                title: "Video de YouTube",
                durationSeconds: 210,
                genre: "YouTube",
                bpm: 124,
                key: "8A / Am",
                artist: { name: "Enlace Directo" },
              },
              youtubeVideoId: directId,
            },
            directId,
            null,
            true
          );
        })
        .finally(() => {
          setIsSearchingA(false);
          setIsSelectorOpenA(false);
          setSearchQueryA("");
          setSearchResultsA([]);
        });
      return;
    }

    setIsSearchingA(true);
    try {
      const res = await fetch(`/api/v1/karaoke/search?q=${encodeURIComponent(trimmed)}&isKaraoke=false`);
      const data = await res.json();
      if (data.success) {
        setSearchResultsA(data.data?.results || []);
      }
    } catch {
      showFeedback("error", "Error buscando en YouTube");
    } finally {
      setIsSearchingA(false);
    }
  };

  // Búsqueda en YouTube o carga directa de URL para Deck B
  const handleSearchYtB = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    const directId = extractYoutubeId(trimmed);
    if (directId) {
      setIsSearchingB(true);
      fetch(`/api/v1/karaoke/search?q=${encodeURIComponent(directId)}&isKaraoke=false`)
        .then((r) => r.json())
        .then((data) => {
          const first = data.data?.results?.[0];
          const title = first?.parsedTitle || first?.title || "Video de YouTube";
          const artist = first?.parsedArtist || first?.channelTitle || "Enlace Directo";
          loadTrackIntoDeckB(
            {
              id: `yt-${directId}`,
              status: "MANUAL",
              customTitle: title,
              customArtist: artist,
              notes: `https://www.youtube.com/watch?v=${directId}`,
              createdAt: new Date().toISOString(),
              table: { id: "dj-booth", number: 0, label: "Cabina DJ" },
              guestSession: null,
              song: {
                id: `yt-${directId}`,
                title,
                durationSeconds: 210,
                genre: "YouTube",
                bpm: 124,
                key: "8A / Am",
                artist: { name: artist },
              },
              youtubeVideoId: directId,
            },
            null,
            directId,
            true
          );
        })
        .catch(() => {
          loadTrackIntoDeckB(
            {
              id: `yt-${directId}`,
              status: "MANUAL",
              customTitle: "Video de YouTube",
              customArtist: "Enlace Directo",
              notes: `https://www.youtube.com/watch?v=${directId}`,
              createdAt: new Date().toISOString(),
              table: { id: "dj-booth", number: 0, label: "Cabina DJ" },
              guestSession: null,
              song: {
                id: `yt-${directId}`,
                title: "Video de YouTube",
                durationSeconds: 210,
                genre: "YouTube",
                bpm: 124,
                key: "8A / Am",
                artist: { name: "Enlace Directo" },
              },
              youtubeVideoId: directId,
            },
            null,
            directId,
            true
          );
        })
        .finally(() => {
          setIsSearchingB(false);
          setIsSelectorOpenB(false);
          setSearchQueryB("");
          setSearchResultsB([]);
        });
      return;
    }

    setIsSearchingB(true);
    try {
      const res = await fetch(`/api/v1/karaoke/search?q=${encodeURIComponent(trimmed)}&isKaraoke=false`);
      const data = await res.json();
      if (data.success) {
        setSearchResultsB(data.data?.results || []);
      }
    } catch {
      showFeedback("error", "Error buscando en YouTube");
    } finally {
      setIsSearchingB(false);
    }
  };



  // ==================== MOTOR DE AUTO-ENGANCHE BIDIRECCIONAL ====================
  const handleStartAutoEnganche = () => {
    if (isEnganchando) return;

    if (engancheDirection === "A_TO_B") {
      if (!trackB) {
        showFeedback("error", "No hay tema cargado en Deck B para enganchar");
        return;
      }

      unlockAudioB();
      setIsPlayingB(true);
      handleSyncDeckB(false);
      setIsEnganchando(true);
      setTransitionProgress(0);
      showFeedback("info", `⚡ Auto-Enganche A ➔ B iniciado (${transitionDuration} compases)`);

      const totalDurationMs = transitionDuration === 4 ? 3000 : transitionDuration === 8 ? 6000 : 12000;
      const stepIntervalMs = 50;
      const totalSteps = totalDurationMs / stepIntervalMs;
      let step = 0;

      const startXfader = crossfaderValue;
      const targetXfader = 100; // Full Deck B

      if (engancheIntervalRef.current) clearInterval(engancheIntervalRef.current);

      engancheIntervalRef.current = setInterval(() => {
        step++;
        const progressRatio = step / totalSteps;
        setTransitionProgress(Math.round(progressRatio * 100));

        // Mover crossfader suavemente hacia B
        const currentVal = startXfader + (targetXfader - startXfader) * progressRatio;
        setCrossfaderValue(Math.round(currentVal));

        // BASS SWAP al 50% de la transición (Corte de bajo Deck A, entra bajo Deck B)
        if (progressRatio >= 0.5 && !bassKillA) {
          setBassKillA(true);
          setBassKillB(false);
        }

        // Culminación del enganche A -> B
        if (step >= totalSteps) {
          if (engancheIntervalRef.current) clearInterval(engancheIntervalRef.current);
          setIsEnganchando(false);
          setCrossfaderValue(100);
          setTransitionProgress(100);
          isPlayingARef.current = false;
          setIsPlayingA(false); // Detener Deck A
          if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "pauseVideo");
          if (audioRefA.current) audioRefA.current.pause();
          setEngancheDirection("B_TO_A");

          const queueEntryId = effectiveQueueEntryB?.id;
          if (queueEntryId) {
            onPlayQueueEntry(queueEntryId).then(() => {
              showFeedback("success", `🎉 ¡Enganche A ➔ B completado! "${trackB.song?.title || trackB.customTitle}" al aire`);
            });
          } else {
            showFeedback("success", `🎉 ¡Enganche A ➔ B completado! Deck B al aire`);
          }
        }
      }, stepIntervalMs);
    } else {
      // B_TO_A
      if (!trackA) {
        showFeedback("error", "No hay tema cargado en Deck A para enganchar");
        return;
      }

      unlockAudioA();
      setIsPlayingA(true);
      handleSyncDeckA(false);
      setIsEnganchando(true);
      setTransitionProgress(0);
      showFeedback("info", `⚡ Auto-Enganche B ➔ A iniciado (${transitionDuration} compases)`);

      const totalDurationMs = transitionDuration === 4 ? 3000 : transitionDuration === 8 ? 6000 : 12000;
      const stepIntervalMs = 50;
      const totalSteps = totalDurationMs / stepIntervalMs;
      let step = 0;

      const startXfader = crossfaderValue;
      const targetXfader = -100; // Full Deck A

      if (engancheIntervalRef.current) clearInterval(engancheIntervalRef.current);

      engancheIntervalRef.current = setInterval(() => {
        step++;
        const progressRatio = step / totalSteps;
        setTransitionProgress(Math.round(progressRatio * 100));

        // Mover crossfader suavemente hacia A
        const currentVal = startXfader + (targetXfader - startXfader) * progressRatio;
        setCrossfaderValue(Math.round(currentVal));

        // BASS SWAP al 50% de la transición (Corte de bajo Deck B, entra bajo Deck A)
        if (progressRatio >= 0.5 && !bassKillB) {
          setBassKillB(true);
          setBassKillA(false);
        }

        // Culminación del enganche B -> A
        if (step >= totalSteps) {
          if (engancheIntervalRef.current) clearInterval(engancheIntervalRef.current);
          setIsEnganchando(false);
          setCrossfaderValue(-100);
          setTransitionProgress(100);
          isPlayingBRef.current = false;
          setIsPlayingB(false); // Detener Deck B
          if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "pauseVideo");
          if (audioRefB.current) audioRefB.current.pause();
          setEngancheDirection("A_TO_B");

          showFeedback("success", `🎉 ¡Enganche B ➔ A completado! "${trackA.song?.title || trackA.customTitle}" al aire`);
        }
      }, stepIntervalMs);
    }
  };

  // Cancelar Enganche en curso
  const handleCancelEnganche = () => {
    if (engancheIntervalRef.current) clearInterval(engancheIntervalRef.current);
    setIsEnganchando(false);
    showFeedback("info", "Auto-Enganche cancelado");
  };

  // Corte directo bidireccional (Hard Drop)
  const handleInstantDropCut = () => {
    if (engancheDirection === "A_TO_B") {
      if (!trackB) {
        showFeedback("error", "No hay tema cargado en Deck B para cortar");
        return;
      }
      unlockAudioB();
      djSoundEffects.playScratch();
      setCrossfaderValue(100);
      isPlayingARef.current = false;
      setIsPlayingA(false);
      if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "pauseVideo");
      if (audioRefA.current) audioRefA.current.pause();
      isPlayingBRef.current = true;
      setIsPlayingB(true);
      setEngancheDirection("B_TO_A");
      const queueEntryId = effectiveQueueEntryB?.id;
      if (queueEntryId) {
        onPlayQueueEntry(queueEntryId).then(() => {
          showFeedback("success", `⚡ ¡Corte Directo A ➔ B! Deck B al aire`);
        });
      } else {
        showFeedback("success", `⚡ ¡Corte Directo A ➔ B! Deck B al aire`);
      }
    } else {
      if (!trackA) {
        showFeedback("error", "No hay tema cargado en Deck A para cortar");
        return;
      }
      unlockAudioA();
      djSoundEffects.playScratch();
      setCrossfaderValue(-100);
      isPlayingBRef.current = false;
      setIsPlayingB(false);
      if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "pauseVideo");
      if (audioRefB.current) audioRefB.current.pause();
      isPlayingARef.current = true;
      setIsPlayingA(true);
      setEngancheDirection("A_TO_B");
      showFeedback("success", `⚡ ¡Corte Directo B ➔ A! Deck A al aire`);
    }
  };

  // Swap de Bajos (Intercambia Bass Kill entre A y B)
  const handleSwapBass = () => {
    setBassKillA(!bassKillA);
    setBassKillB(bassKillA);
    showFeedback("info", bassKillA ? "Bajo activo en Deck A" : "Bajo activo en Deck B");
  };

  // ==================== REAL VINYL TURNTABLE & NUDGE ENGINE ====================
  // Nudge / Pitch Bend con comportamiento físico de disco de vinilo real (retroceso y empuje)
  const handleNudge = (deck: "A" | "B", dir: -1 | 1) => {
    webDjEngine.unlock();

    if (deck === "A") {
      if (!trackA) {
        if (dir === -1) djSoundEffects.playVinylNudgeBack(0.8);
        else djSoundEffects.playVinylNudgeForward(0.8);
        return;
      }

      const deltaSec = dir * 0.55;
      const next = Math.max(0, playbackSecondsA + deltaSec);
      setPlaybackSecondsA(next);

      if (deckModeA === "native" && audioRefA.current) {
        audioRefA.current.currentTime = next;
      } else if (iframeRefA.current) {
        sendPlayerCommand(iframeRefA.current, "seekTo", [next, true]);
      }

      // Física y visual de disco de vinilo
      if (dir === -1) {
        djSoundEffects.playVinylNudgeBack(1.0);
        setVinylActionA("REWIND");
        platterAngleRefA.current -= 65;
        if (platterRefA.current) {
          platterRefA.current.style.transition = "transform 0.15s ease-out";
          platterRefA.current.style.transform = `rotate(${platterAngleRefA.current}deg)`;
          setTimeout(() => {
            if (platterRefA.current) platterRefA.current.style.transition = "none";
          }, 150);
        }
      } else {
        djSoundEffects.playVinylNudgeForward(1.0);
        setVinylActionA("FORWARD");
        platterAngleRefA.current += 65;
        if (platterRefA.current) {
          platterRefA.current.style.transition = "transform 0.15s ease-out";
          platterRefA.current.style.transform = `rotate(${platterAngleRefA.current}deg)`;
          setTimeout(() => {
            if (platterRefA.current) platterRefA.current.style.transition = "none";
          }, 150);
        }
      }
      setTimeout(() => setVinylActionA("IDLE"), 350);
    } else {
      if (!trackB) {
        if (dir === -1) djSoundEffects.playVinylNudgeBack(0.8);
        else djSoundEffects.playVinylNudgeForward(0.8);
        return;
      }

      const deltaSec = dir * 0.55;
      const next = Math.max(0, playbackSecondsB + deltaSec);
      setPlaybackSecondsB(next);

      if (deckModeB === "native" && audioRefB.current) {
        audioRefB.current.currentTime = next;
      } else if (iframeRefB.current) {
        sendPlayerCommand(iframeRefB.current, "seekTo", [next, true]);
      }

      if (dir === -1) {
        djSoundEffects.playVinylNudgeBack(1.0);
        setVinylActionB("REWIND");
        platterAngleRefB.current -= 65;
        if (platterRefB.current) {
          platterRefB.current.style.transition = "transform 0.15s ease-out";
          platterRefB.current.style.transform = `rotate(${platterAngleRefB.current}deg)`;
          setTimeout(() => {
            if (platterRefB.current) platterRefB.current.style.transition = "none";
          }, 150);
        }
      } else {
        djSoundEffects.playVinylNudgeForward(1.0);
        setVinylActionB("FORWARD");
        platterAngleRefB.current += 65;
        if (platterRefB.current) {
          platterRefB.current.style.transition = "transform 0.15s ease-out";
          platterRefB.current.style.transform = `rotate(${platterAngleRefB.current}deg)`;
          setTimeout(() => {
            if (platterRefB.current) platterRefB.current.style.transition = "none";
          }, 150);
        }
      }
      setTimeout(() => setVinylActionB("IDLE"), 350);
    }
  };

  // ↺ Efecto SPINBACK / BACKSPIN: Retroceso real de disco de discoteca
  const handleSpinback = (deck: "A" | "B") => {
    webDjEngine.unlock();
    djSoundEffects.playVinylSpinback(1.15);

    if (deck === "A") {
      isSpinbackingARef.current = true;
      setVinylActionA("SPINBACK");

      // Rebobinar 4 segundos hacia atrás en el audio
      const next = Math.max(0, playbackSecondsA - 4);
      setPlaybackSecondsA(next);

      if (deckModeA === "native" && audioRefA.current) {
        const originalRate = audioRefA.current.playbackRate;
        audioRefA.current.playbackRate = 0.35;
        audioRefA.current.currentTime = next;
        setTimeout(() => {
          if (audioRefA.current) audioRefA.current.playbackRate = originalRate;
        }, 850);
      } else if (iframeRefA.current) {
        sendPlayerCommand(iframeRefA.current, "setPlaybackRate", [0.5]);
        sendPlayerCommand(iframeRefA.current, "seekTo", [next, true]);
        setTimeout(() => {
          if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "setPlaybackRate", [1]);
        }, 850);
      }

      // Giro inercial de vinilo (-1080 deg = 3 vueltas completas en reversa)
      platterAngleRefA.current -= 1080;
      if (platterRefA.current) {
        platterRefA.current.style.transition = "transform 1.15s cubic-bezier(0.12, 0.9, 0.2, 1)";
        platterRefA.current.style.transform = `rotate(${platterAngleRefA.current}deg)`;
      }

      showFeedback("info", "↺ SPINBACK: Retroceso de Disco Deck A");

      setTimeout(() => {
        isSpinbackingARef.current = false;
        if (platterRefA.current) platterRefA.current.style.transition = "none";
        setVinylActionA("IDLE");
      }, 1150);
    } else {
      isSpinbackingBRef.current = true;
      setVinylActionB("SPINBACK");

      const next = Math.max(0, playbackSecondsB - 4);
      setPlaybackSecondsB(next);

      if (deckModeB === "native" && audioRefB.current) {
        const originalRate = audioRefB.current.playbackRate;
        audioRefB.current.playbackRate = 0.35;
        audioRefB.current.currentTime = next;
        setTimeout(() => {
          if (audioRefB.current) audioRefB.current.playbackRate = originalRate;
        }, 850);
      } else if (iframeRefB.current) {
        sendPlayerCommand(iframeRefB.current, "setPlaybackRate", [0.5]);
        sendPlayerCommand(iframeRefB.current, "seekTo", [next, true]);
        setTimeout(() => {
          if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "setPlaybackRate", [1]);
        }, 850);
      }

      platterAngleRefB.current -= 1080;
      if (platterRefB.current) {
        platterRefB.current.style.transition = "transform 1.15s cubic-bezier(0.12, 0.9, 0.2, 1)";
        platterRefB.current.style.transform = `rotate(${platterAngleRefB.current}deg)`;
      }

      showFeedback("info", "↺ SPINBACK: Retroceso de Disco Deck B");

      setTimeout(() => {
        isSpinbackingBRef.current = false;
        if (platterRefB.current) platterRefB.current.style.transition = "none";
        setVinylActionB("IDLE");
      }, 1150);
    }
  };

  // Rebobinado o avance continuo al mantener presionado el Nudge
  const startContinuousNudge = (deck: "A" | "B", dir: -1 | 1) => {
    webDjEngine.unlock();
    const isDeckA = deck === "A";
    const ref = isDeckA ? continuousNudgeIntervalRefA : continuousNudgeIntervalRefB;
    if (ref.current) clearInterval(ref.current);

    djSoundEffects.startContinuousVinylScrub(dir);
    if (isDeckA) setVinylActionA(dir === -1 ? "REWIND" : "FORWARD");
    else setVinylActionB(dir === -1 ? "REWIND" : "FORWARD");

    ref.current = setInterval(() => {
      if (isDeckA) {
        setPlaybackSecondsA((prev) => {
          const next = Math.max(0, prev + dir * 0.7);
          if (deckModeA === "native" && audioRefA.current) {
            audioRefA.current.currentTime = next;
          } else if (iframeRefA.current) {
            sendPlayerCommand(iframeRefA.current, "seekTo", [next, true]);
          }
          return next;
        });
        platterAngleRefA.current += dir * 40;
        if (platterRefA.current) {
          platterRefA.current.style.transform = `rotate(${platterAngleRefA.current}deg)`;
        }
      } else {
        setPlaybackSecondsB((prev) => {
          const next = Math.max(0, prev + dir * 0.7);
          if (deckModeB === "native" && audioRefB.current) {
            audioRefB.current.currentTime = next;
          } else if (iframeRefB.current) {
            sendPlayerCommand(iframeRefB.current, "seekTo", [next, true]);
          }
          return next;
        });
        platterAngleRefB.current += dir * 40;
        if (platterRefB.current) {
          platterRefB.current.style.transform = `rotate(${platterAngleRefB.current}deg)`;
        }
      }
    }, 110);
  };

  const stopContinuousNudge = (deck: "A" | "B") => {
    const isDeckA = deck === "A";
    const ref = isDeckA ? continuousNudgeIntervalRefA : continuousNudgeIntervalRefB;
    if (ref.current) {
      clearInterval(ref.current);
      ref.current = null;
    }
    djSoundEffects.stopContinuousVinylScrub();
    if (isDeckA) setVinylActionA("IDLE");
    else setVinylActionB("IDLE");
  };

  // Cálculo angular para soporte táctil y arrastre de vinilo
  const getPlatterPointerAngle = (clientX: number, clientY: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    return Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
  };

  // Handlers de arrastre y scratch para Deck A
  const handlePlatterPointerDownA = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-spindle]")) return;

    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    isPlatterTouchingARef.current = true;
    const angle = getPlatterPointerAngle(e.clientX, e.clientY, e.currentTarget);
    platterLastAngleARef.current = angle;
    setVinylActionA("SCRATCH");
    webDjEngine.unlock();
    djSoundEffects.playVinylNudgeBack(0.6);
  };

  const handlePlatterPointerMoveA = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlatterTouchingARef.current) return;
    const currentAngle = getPlatterPointerAngle(e.clientX, e.clientY, e.currentTarget);
    let delta = currentAngle - platterLastAngleARef.current;

    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    platterLastAngleARef.current = currentAngle;
    platterAngleRefA.current += delta;
    if (platterRefA.current) {
      platterRefA.current.style.transition = "none";
      platterRefA.current.style.transform = `rotate(${platterAngleRefA.current}deg)`;
    }

    const now = Date.now();
    if (Math.abs(delta) > 2 && now - lastScratchSoundTimeARef.current > 70) {
      lastScratchSoundTimeARef.current = now;
      const dir = delta < 0 ? -1 : 1;
      djSoundEffects.playVinylScratch(dir, Math.min(2, Math.abs(delta) / 6));

      const scrubSec = (delta / 360) * 2.0;
      setPlaybackSecondsA((prev) => {
        const next = Math.max(0, prev + scrubSec);
        if (deckModeA === "native" && audioRefA.current) {
          audioRefA.current.currentTime = next;
        } else if (iframeRefA.current) {
          sendPlayerCommand(iframeRefA.current, "seekTo", [next, true]);
        }
        return next;
      });
    }
  };

  const handlePlatterPointerUpA = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlatterTouchingARef.current) return;
    isPlatterTouchingARef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    setVinylActionA("IDLE");
  };

  // Handlers de arrastre y scratch para Deck B
  const handlePlatterPointerDownB = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-spindle]")) return;

    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    isPlatterTouchingBRef.current = true;
    const angle = getPlatterPointerAngle(e.clientX, e.clientY, e.currentTarget);
    platterLastAngleBRef.current = angle;
    setVinylActionB("SCRATCH");
    webDjEngine.unlock();
    djSoundEffects.playVinylNudgeBack(0.6);
  };

  const handlePlatterPointerMoveB = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlatterTouchingBRef.current) return;
    const currentAngle = getPlatterPointerAngle(e.clientX, e.clientY, e.currentTarget);
    let delta = currentAngle - platterLastAngleBRef.current;

    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    platterLastAngleBRef.current = currentAngle;
    platterAngleRefB.current += delta;
    if (platterRefB.current) {
      platterRefB.current.style.transition = "none";
      platterRefB.current.style.transform = `rotate(${platterAngleRefB.current}deg)`;
    }

    const now = Date.now();
    if (Math.abs(delta) > 2 && now - lastScratchSoundTimeBRef.current > 70) {
      lastScratchSoundTimeBRef.current = now;
      const dir = delta < 0 ? -1 : 1;
      djSoundEffects.playVinylScratch(dir, Math.min(2, Math.abs(delta) / 6));

      const scrubSec = (delta / 360) * 2.0;
      setPlaybackSecondsB((prev) => {
        const next = Math.max(0, prev + scrubSec);
        if (deckModeB === "native" && audioRefB.current) {
          audioRefB.current.currentTime = next;
        } else if (iframeRefB.current) {
          sendPlayerCommand(iframeRefB.current, "seekTo", [next, true]);
        }
        return next;
      });
    }
  };

  const handlePlatterPointerUpB = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlatterTouchingBRef.current) return;
    isPlatterTouchingBRef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    setVinylActionB("IDLE");
  };

  // ==================== CARGA DIRECTA DESDE BIBLIOTECA (SIN PAUSAR) ====================
  const handleLoadSongFromLibraryA = (song: LibSong) => {
    webDjEngine.unlock();

    const syntheticTrack: SongRequestData = {
      id: `lib-a-${song.id}-${Date.now()}`,
      status: "PENDING",
      customTitle: song.title,
      customArtist: song.artist?.name || "Artista",
      notes: song.genre || null,
      createdAt: new Date().toISOString(),
      table: { id: "library", number: 0, label: "Biblioteca" },
      guestSession: null,
      song: {
        id: song.id,
        title: song.title,
        durationSeconds: song.durationSeconds || 210,
        artist: { name: song.artist?.name || "Artista" },
        key: song.key || "8A",
        bpm: song.bpm || 124,
        genre: song.genre || "General",
      },
    };

    if (song.fileUrl) {
      const isVideo = Boolean(song.fileUrl.match(/\.(mp4|webm|mov|m4v|mkv)/i));
      prepareDeckForNativeMedia("A", song.fileUrl, song.title, isVideo, syntheticTrack);
      isPlayingARef.current = false;
      setIsPlayingA(false);
      if (audioRefA.current) {
        audioRefA.current.src = song.fileUrl;
        audioRefA.current.currentTime = 0;
        audioRefA.current.pause();
      }
    } else {
      setIsVideoA(false);
      loadTrackIntoDeckA(syntheticTrack, null, null, true);
    }

    showFeedback("success", `🎧 "${song.title}" cargada en Bandeja A (Listo para Play)`);
  };

  const handleLoadSongFromLibraryB = (song: LibSong) => {
    webDjEngine.unlock();

    const syntheticTrack: SongRequestData = {
      id: `lib-b-${song.id}-${Date.now()}`,
      status: "PENDING",
      customTitle: song.title,
      customArtist: song.artist?.name || "Artista",
      notes: song.genre || null,
      createdAt: new Date().toISOString(),
      table: { id: "library", number: 0, label: "Biblioteca" },
      guestSession: null,
      song: {
        id: song.id,
        title: song.title,
        durationSeconds: song.durationSeconds || 210,
        artist: { name: song.artist?.name || "Artista" },
        key: song.key || "8A",
        bpm: song.bpm || 126,
        genre: song.genre || "General",
      },
    };

    if (song.fileUrl) {
      const isVideo = Boolean(song.fileUrl.match(/\.(mp4|webm|mov|m4v|mkv)/i));
      prepareDeckForNativeMedia("B", song.fileUrl, song.title, isVideo, syntheticTrack);
      isPlayingBRef.current = false;
      setIsPlayingB(false);
      if (audioRefB.current) {
        audioRefB.current.src = song.fileUrl;
        audioRefB.current.currentTime = 0;
        audioRefB.current.pause();
      }
    } else {
      setIsVideoB(false);
      loadTrackIntoDeckB(syntheticTrack, null, null, true);
    }

    showFeedback("success", `🎧 "${song.title}" cargada en Bandeja B (Listo para Play)`);
  };

  // ==================== MOTOR AUTO-BIBLIOTECA (ALEATORIO O GÉNERO ESPECÍFICO) ====================
  const pickNextLibrarySong = useCallback((): LibSong | null => {
    const allSongs = autoLibrarySongsRef.current || [];
    if (allSongs.length === 0) return null;

    const genreChoice = autoLibraryGenreRef.current || "RANDOM";
    const pool =
      genreChoice === "RANDOM"
        ? allSongs
        : allSongs.filter(
            (s) => (s.genre || "").trim().toLowerCase() === genreChoice.trim().toLowerCase()
          );

    const effectivePool = pool.length > 0 ? pool : allSongs;
    const currentSongIdA = deckTrackA?.song?.id || trackA?.song?.id || null;
    const currentSongIdB = deckTrackB?.song?.id || trackB?.song?.id || null;

    let candidates = effectivePool.filter(
      (s) =>
        !recentlyPlayedLibIdsRef.current.includes(s.id) &&
        s.id !== currentSongIdA &&
        s.id !== currentSongIdB
    );

    if (candidates.length === 0) {
      recentlyPlayedLibIdsRef.current = [];
      candidates = effectivePool.filter(
        (s) => s.id !== currentSongIdA && s.id !== currentSongIdB
      );
    }

    if (candidates.length === 0) {
      candidates = effectivePool;
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (picked) {
      recentlyPlayedLibIdsRef.current = [
        ...recentlyPlayedLibIdsRef.current.slice(-Math.max(10, effectivePool.length - 1)),
        picked.id,
      ];
    }
    return picked || null;
  }, [deckTrackA?.song?.id, trackA?.song?.id, deckTrackB?.song?.id, trackB?.song?.id]);

  const loadAndAutoPlayLibrarySong = (
    song: LibSong,
    targetDeck: "A" | "B",
    shouldAutoPlay: boolean = true
  ) => {
    webDjEngine.unlock();
    const genreLabel =
      autoLibraryGenreRef.current === "RANDOM"
        ? "Biblioteca · Aleatorio"
        : `Biblioteca · ${autoLibraryGenreRef.current}`;

    const syntheticTrack: SongRequestData = {
      id: `lib-${targetDeck.toLowerCase()}-${song.id}-${Date.now()}`,
      status: shouldAutoPlay ? "PLAYING" : "PENDING",
      customTitle: song.title,
      customArtist: song.artist?.name || "Artista",
      notes: song.genre || null,
      createdAt: new Date().toISOString(),
      table: { id: "library", number: 0, label: genreLabel },
      guestSession: null,
      song: {
        id: song.id,
        title: song.title,
        durationSeconds: song.durationSeconds || 210,
        artist: { name: song.artist?.name || "Artista" },
        key: song.key || "8A",
        bpm: song.bpm || 124,
        genre: song.genre || "General",
      },
    };

    if (targetDeck === "A") {
      if (song.fileUrl) {
        const isVideo = Boolean(song.fileUrl.match(/\.(mp4|webm|mov|m4v|mkv)/i));
        prepareDeckForNativeMedia("A", song.fileUrl, song.title, isVideo, syntheticTrack);
        if (shouldAutoPlay) {
          unlockAudioA();
          setCrossfaderValue(-100);
          setIsPlayingA(true);
          isPlayingARef.current = true;
          const tryPlayNativeA = () => {
            if (!audioRefA.current) return;
            if (audioRefA.current.src !== song.fileUrl) {
              audioRefA.current.src = song.fileUrl!;
              audioRefA.current.load();
            }
            audioRefA.current.currentTime = 0;
            audioRefA.current.play().catch(() => {});
          };
          tryPlayNativeA();
          setTimeout(tryPlayNativeA, 150);
          onPlaybackControl?.("PLAY", "A", {
            currentTime: 0,
            duration: song.durationSeconds || 0,
            trackTitle: song.title,
            trackArtist: song.artist?.name || "Biblioteca",
            fileUrl: song.fileUrl,
            isVideo,
          });
        } else {
          setIsPlayingA(false);
          isPlayingARef.current = false;
          if (audioRefA.current) {
            audioRefA.current.src = song.fileUrl;
            audioRefA.current.currentTime = 0;
            audioRefA.current.pause();
          }
        }
      } else {
        setIsVideoA(false);
        loadTrackIntoDeckA(syntheticTrack, null, null, true, shouldAutoPlay);
      }
    } else {
      if (song.fileUrl) {
        const isVideo = Boolean(song.fileUrl.match(/\.(mp4|webm|mov|m4v|mkv)/i));
        prepareDeckForNativeMedia("B", song.fileUrl, song.title, isVideo, syntheticTrack);
        if (shouldAutoPlay) {
          unlockAudioB();
          setCrossfaderValue(100);
          setIsPlayingB(true);
          isPlayingBRef.current = true;
          const tryPlayNativeB = () => {
            if (!audioRefB.current) return;
            if (audioRefB.current.src !== song.fileUrl) {
              audioRefB.current.src = song.fileUrl!;
              audioRefB.current.load();
            }
            audioRefB.current.currentTime = 0;
            audioRefB.current.play().catch(() => {});
          };
          tryPlayNativeB();
          setTimeout(tryPlayNativeB, 150);
          onPlaybackControl?.("PLAY", "B", {
            currentTime: 0,
            duration: song.durationSeconds || 0,
            trackTitle: song.title,
            trackArtist: song.artist?.name || "Biblioteca",
            fileUrl: song.fileUrl,
            isVideo,
          });
        } else {
          setIsPlayingB(false);
          isPlayingBRef.current = false;
          if (audioRefB.current) {
            audioRefB.current.src = song.fileUrl;
            audioRefB.current.currentTime = 0;
            audioRefB.current.pause();
          }
        }
      } else {
        setIsVideoB(false);
        loadTrackIntoDeckB(syntheticTrack, null, null, true, shouldAutoPlay);
      }
    }

    showFeedback(
      "success",
      `📚 ${genreLabel} ➔ Deck ${targetDeck}: "${song.title}"${shouldAutoPlay ? " (Reproduciendo)" : ""}`
    );
  };

  const playNextAutoLibraryTrack = (preferredDeck?: "A" | "B"): boolean => {
    const picked = pickNextLibrarySong();
    if (!picked) {
      showFeedback("info", "📚 No hay pistas disponibles en la Biblioteca para el género seleccionado.");
      return false;
    }
    const targetDeck = preferredDeck || determineFreeDeck("AUTO");
    loadAndAutoPlayLibrarySong(picked, targetDeck, true);
    return true;
  };

  playNextAutoLibraryRef.current = playNextAutoLibraryTrack;

  // Botón manual / inicio inteligente: si hay pedido de cliente prioriza el pedido; si no, reproduce de la biblioteca
  const handleStartOrNextAutoDj = useCallback(async () => {
    webDjEngine.unlock();
    if (!isAutoPlayMode && onToggleAutoPlay) {
      await onToggleAutoPlay();
    }
    if (queueRef.current.length > 0) {
      showFeedback("info", "🔥 Priorizando pedido de cliente en cola...");
      await onNextTrackRef.current?.();
      return;
    }
    if (pendingRequestsRef.current.length > 0 && onAcceptRequestRef.current) {
      const firstPending = pendingRequestsRef.current[0];
      showFeedback("info", "🔥 Aceptando y priorizando pedido de cliente...");
      await onAcceptRequestRef.current(firstPending.id);
      setTimeout(() => onNextTrackRef.current?.(), 350);
      return;
    }
    const targetDeck: "A" | "B" =
      isPlayingARef.current || isPlayingA ? "B" : isPlayingBRef.current || isPlayingB ? "A" : "A";
    // Si una bandeja ya está sonando y el DJ presiona "Siguiente", pausar la actual para pasar directo
    if (targetDeck === "B" && (isPlayingARef.current || isPlayingA)) {
      isPlayingARef.current = false;
      setIsPlayingA(false);
      if (iframeRefA.current) sendPlayerCommand(iframeRefA.current, "pauseVideo");
      if (audioRefA.current) audioRefA.current.pause();
    } else if (targetDeck === "A" && (isPlayingBRef.current || isPlayingB)) {
      isPlayingBRef.current = false;
      setIsPlayingB(false);
      if (iframeRefB.current) sendPlayerCommand(iframeRefB.current, "pauseVideo");
      if (audioRefB.current) audioRefB.current.pause();
    }
    playNextAutoLibraryTrack(targetDeck);
  }, [isAutoPlayMode, onToggleAutoPlay, isPlayingA, isPlayingB, playNextAutoLibraryTrack, showFeedback]);

  // ==================== ACCIONES DE PEDIDOS Y COLA EN CABINA (CABINA FIJADA) ====================
  const handleModalAcceptRequest = async (requestId: string) => {
    setOrderActionLoadingId(requestId);
    try {
      if (onAcceptRequest) {
        await onAcceptRequest(requestId);
      } else {
        const res = await fetch(`/api/v1/dj/requests/${requestId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "ACCEPT" }),
        });
        if (res.ok) {
          showFeedback("success", "✅ Solicitud aceptada y encolada");
        }
      }
    } catch {
      showFeedback("error", "Error al procesar solicitud");
    } finally {
      setOrderActionLoadingId(null);
    }
  };

  const handleModalRejectRequest = async (requestId: string, reason = "No adecuada para este momento") => {
    setOrderActionLoadingId(requestId);
    try {
      if (onRejectRequest) {
        await onRejectRequest(requestId, reason);
      } else {
        const res = await fetch(`/api/v1/dj/requests/${requestId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "REJECT", rejectReason: reason }),
        });
        if (res.ok) {
          showFeedback("info", "Solicitud rechazada");
        }
      }
    } catch {
      showFeedback("error", "Error al procesar");
    } finally {
      setOrderActionLoadingId(null);
    }
  };

  const handleModalLoadRequestToDeck = (req: SongRequestData, deck: "A" | "B") => {
    webDjEngine.unlock();
    if (deck === "A") {
      loadTrackIntoDeckA(req, null, null, true);
      showFeedback("success", `🎧 "${req.song?.title || req.customTitle}" cargado en Bandeja A`);
    } else {
      loadTrackIntoDeckB(req, null, null, true);
      showFeedback("success", `🎧 "${req.song?.title || req.customTitle}" cargado en Bandeja B`);
    }
    if (req.status === "PENDING") {
      handleModalAcceptRequest(req.id);
    }
  };

  const handleModalLoadQueueToDeck = (entry: QueueEntryData, deck: "A" | "B") => {
    webDjEngine.unlock();
    if (onLoadQueueEntry) {
      onLoadQueueEntry(entry, deck, false);
    } else if (entry.songRequest) {
      if (deck === "A") {
        loadTrackIntoDeckA(entry.songRequest, null, null, true);
      } else {
        loadTrackIntoDeckB(entry.songRequest, null, null, true);
      }
    }
    showFeedback("success", `🎧 "${entry.songRequest?.song?.title || entry.songRequest?.customTitle || "Pista"}" cargada en Bandeja ${deck}`);
  };

  const handleModalPlayQueue = async (queueEntryId: string) => {
    setOrderActionLoadingId(queueEntryId);
    try {
      await onPlayQueueEntry(queueEntryId);
    } finally {
      setOrderActionLoadingId(null);
    }
  };

  const handleModalSkipQueue = async (queueEntryId: string) => {
    setOrderActionLoadingId(queueEntryId);
    try {
      if (onSkipQueueEntry) {
        await onSkipQueueEntry(queueEntryId);
      } else {
        await fetch("/api/v1/dj/queue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "SKIP", queueEntryId }),
        });
        showFeedback("info", "Tema removido de la cola");
      }
    } catch {
      showFeedback("error", "Error al quitar tema");
    } finally {
      setOrderActionLoadingId(null);
    }
  };

  // CUE handler
  const handleCue = (deck: "A" | "B") => {
    if (deck === "A" && !trackA) return;
    if (deck === "B" && !trackB) return;
    if (deck === "A") {
      if (isPlayingA) {
        setIsPlayingA(false);
        if (deckModeA === "native" && audioRefA.current) {
          audioRefA.current.pause();
          audioRefA.current.currentTime = cuePointA;
        } else if (iframeRefA.current) {
          sendPlayerCommand(iframeRefA.current, "pauseVideo");
          sendPlayerCommand(iframeRefA.current, "seekTo", [cuePointA, true]);
        }
        setPlaybackSecondsA(cuePointA);
        if (isPlayingB) {
          onPlaybackControl?.("PLAY", "B", getDeckSyncDetails("B"));
        } else {
          onPlaybackControl?.("PAUSE", "A", { ...getDeckSyncDetails("A"), currentTime: cuePointA });
        }
      } else {
        setCuePointA(playbackSecondsA);
        showFeedback("info", `Deck A CUE fijado en ${formatTime(playbackSecondsA)}`);
      }
    } else {
      if (isPlayingB) {
        setIsPlayingB(false);
        if (deckModeB === "native" && audioRefB.current) {
          audioRefB.current.pause();
          audioRefB.current.currentTime = cuePointB;
        } else if (iframeRefB.current) {
          sendPlayerCommand(iframeRefB.current, "pauseVideo");
          sendPlayerCommand(iframeRefB.current, "seekTo", [cuePointB, true]);
        }
        setPlaybackSecondsB(cuePointB);
        if (isPlayingA) {
          onPlaybackControl?.("PLAY", "A", getDeckSyncDetails("A"));
        } else {
          onPlaybackControl?.("PAUSE", "B", { ...getDeckSyncDetails("B"), currentTime: cuePointB });
        }
      } else {
        setCuePointB(playbackSecondsB);
        showFeedback("info", `Deck B CUE fijado en ${formatTime(playbackSecondsB)}`);
      }
    }
  };

  // Hot Cue Jump
  const handleHotCue = (deck: "A" | "B", cueNum: number) => {
    if (deck === "A" && !trackA) return;
    if (deck === "B" && !trackB) return;
    if (deck === "A") {
      const targetTime = hotCuesA[cueNum] ?? 0;
      setPlaybackSecondsA(targetTime);
      if (deckModeA === "native" && audioRefA.current) {
        audioRefA.current.currentTime = targetTime;
      } else if (iframeRefA.current) {
        sendPlayerCommand(iframeRefA.current, "seekTo", [targetTime, true]);
      }
      onPlaybackControl?.("SEEK", "A", { ...getDeckSyncDetails("A"), currentTime: targetTime });
    } else {
      const targetTime = hotCuesB[cueNum] ?? 0;
      setPlaybackSecondsB(targetTime);
      if (deckModeB === "native" && audioRefB.current) {
        audioRefB.current.currentTime = targetTime;
      } else if (iframeRefB.current) {
        sendPlayerCommand(iframeRefB.current, "seekTo", [targetTime, true]);
      }
      onPlaybackControl?.("SEEK", "B", { ...getDeckSyncDetails("B"), currentTime: targetTime });
    }
  };

  // Loop toggle
  const handleToggleLoop = (deck: "A" | "B", beats: number) => {
    if (deck === "A" && !trackA) return;
    if (deck === "B" && !trackB) return;
    if (deck === "A") {
      setActiveLoopA(activeLoopA === beats ? null : beats);
    } else {
      setActiveLoopB(activeLoopB === beats ? null : beats);
    }
  };
  const isBeatMatched = Math.abs(effectiveBpmA - effectiveBpmB) <= 0.3;

  return (
    <div
      translate="no"
      className={`notranslate select-none transition-all ${
        isCockpitLocked
          ? "fixed inset-0 z-40 bg-[#050811]/98 backdrop-blur-xl p-2 sm:p-3 flex flex-col justify-between gap-2 overflow-y-auto lg:overflow-hidden"
          : "space-y-3"
      }`}
    >
      {/* ========================================================================= */}
      {/* 0. UNIFIED COMPACT COCKPIT HUD (AUDIO · DOCK · MASTER · AUTO-DJ · WAVE)   */}
      {/* ========================================================================= */}
      <div className="p-2 sm:p-2.5 rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_28px_rgba(0,0,0,0.65)] shrink-0 space-y-1.5">
        {/* Fila 1: Barra App Ultra-Compacta (Audio + Biblioteca + Pedidos + Fijar) */}
        <div className="flex items-center justify-between gap-1.5">
          {/* Izquierda: Identidad + Audio Status Pill */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-600/35 to-fuchsia-600/20 border border-purple-500/35 flex items-center justify-center shrink-0">
              <Headphones className="w-3.5 h-3.5 text-purple-300" />
            </div>

            <button
              type="button"
              onClick={() => {
                unlockAudio();
                showFeedback("success", "🔊 Audio de cabina activo y bandejas al 100%");
              }}
              className={`h-7 px-2 rounded-lg text-[10px] font-black uppercase tracking-wide flex items-center gap-1 transition-all cursor-pointer active:scale-95 border shrink-0 ${
                isMasterMuted
                  ? "bg-red-500/20 hover:bg-red-500/30 text-red-200 border-red-500/50 animate-pulse"
                  : "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40"
              }`}
              title="Desbloquear y asegurar salida de audio al 100% en todas las bandejas"
            >
              {isMasterMuted ? <VolumeX className="w-3.5 h-3.5 shrink-0" /> : <Volume2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{isMasterMuted ? "MUTE" : "ON"}</span>
            </button>

            <span className="hidden md:inline text-[11px] font-black uppercase tracking-wider text-zinc-300 truncate">
              Cabina Pro
            </span>
          </div>

          {/* Derecha: Quick App Dock Pills */}
          <div className="flex items-center gap-1 shrink-0">
            {!personalMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsLibraryOpen((prev) => !prev);
                    setLibraryTargetDeckHint(null);
                    if (!isLibraryOpen) setIsOrdersQueueOpen(false);
                  }}
                  className={`h-7 px-2 sm:px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border ${
                    isLibraryOpen
                      ? "bg-gradient-to-r from-amber-500 to-yellow-400 text-zinc-950 border-amber-300 shadow-sm shadow-amber-500/25"
                      : "bg-white/[0.05] hover:bg-white/[0.1] text-amber-300 border-white/[0.08] hover:border-amber-500/40"
                  }`}
                  title="Abrir/Cerrar Biblioteca Musical (Atajo: B)"
                >
                  <ListMusic className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xs:inline sm:inline">
                    {isLibraryOpen ? "Cerrar" : "Biblioteca"}
                  </span>
                  <kbd className={`hidden lg:inline-flex px-1 py-0.2 rounded text-[9px] font-mono font-black ${
                    isLibraryOpen ? "bg-black/20 text-zinc-900" : "bg-black/50 text-amber-300/80"
                  }`}>
                    B
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOrdersQueueOpen((prev) => !prev);
                    if (!isOrdersQueueOpen) setIsLibraryOpen(false);
                  }}
                  className={`h-7 px-2 sm:px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 border ${
                    isOrdersQueueOpen
                      ? "bg-gradient-to-r from-purple-600 to-cyan-600 text-white border-cyan-400 shadow-sm shadow-purple-900/40"
                      : pendingRequests.length > 0
                      ? "bg-amber-500/20 text-amber-200 border-amber-500/50 animate-pulse"
                      : "bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border-white/[0.08] hover:border-purple-500/40"
                  }`}
                  title="Abrir Cola de Pedidos y Solicitudes (Atajo: Q)"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0 text-purple-300" />
                  <span className="hidden sm:inline">Pedidos</span>
                  {pendingRequests.length > 0 && (
                    <span className="px-1 rounded bg-amber-400 text-zinc-950 text-[9px] font-black flex items-center gap-0.5">
                      <Flame className="w-2.5 h-2.5 fill-current" />
                      {pendingRequests.length}
                    </span>
                  )}
                  <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                    isOrdersQueueOpen ? "bg-black/25 text-white" : "bg-purple-500/25 text-purple-200"
                  }`}>
                    {queue.length}
                  </span>
                  <kbd className={`hidden lg:inline-flex px-1 py-0.2 rounded text-[9px] font-mono font-black ${
                    isOrdersQueueOpen ? "bg-black/30 text-cyan-200" : "bg-black/50 text-zinc-400"
                  }`}>
                    Q
                  </kbd>
                </button>

                {isLibraryOpen && (
                  <div className="hidden lg:flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setLibraryViewMode("drawer")}
                      className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-all ${
                        libraryViewMode === "drawer" ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-white"
                      }`}
                      title="Modo Modal Flotante"
                    >
                      <Maximize2 className="w-2.5 h-2.5" />
                      <span>Flotante</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibraryViewMode("split")}
                      className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-all ${
                        libraryViewMode === "split" ? "bg-cyan-600 text-white" : "text-zinc-400 hover:text-white"
                      }`}
                      title="Modo Panel Dividido"
                    >
                      <Columns className="w-2.5 h-2.5" />
                      <span>Dividido</span>
                    </button>
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setIsCockpitLocked((prev) => !prev)}
              className={`h-7 px-2 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 border ${
                isCockpitLocked
                  ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/50"
                  : "bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border-white/[0.08]"
              }`}
              title={isCockpitLocked ? "Soltar Cabina" : "Fijar Cabina en pantalla"}
              aria-label={isCockpitLocked ? "Soltar Cabina" : "Fijar Cabina"}
            >
              {isCockpitLocked ? <Minimize2 className="w-3.5 h-3.5 shrink-0" /> : <Maximize2 className="w-3.5 h-3.5 shrink-0" />}
              <span className="hidden md:inline">{isCockpitLocked ? "Soltar" : "Fijar"}</span>
            </button>
          </div>
        </div>

        {/* Fila 2: Rail Dinámico (Master Vol + Auto-DJ Switch + Siguiente + Desplegable Género) */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-white/[0.06]">
          {/* Master Volume Compacto */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0 bg-white/[0.03] border border-white/[0.06] rounded-lg px-2 h-7">
            <span className="text-[9px] font-black uppercase text-zinc-500 shrink-0">MST</span>
            <input
              type="range"
              min={0}
              max={100}
              value={masterVolume}
              onChange={(e) => {
                setMasterVolume(Number(e.target.value));
                if (isMasterMuted) setIsMasterMuted(false);
              }}
              className="flex-1 min-w-[44px] accent-purple-500 cursor-pointer h-1 bg-zinc-800 rounded-full"
            />
            <span className="text-[10px] font-mono font-bold text-zinc-200 tabular-nums shrink-0">
              {masterVolume}%
            </span>
          </div>

          {/* Controles rápidos Vol A / B solo en escritorio XL */}
          <div className="hidden xl:flex items-center gap-1 text-[10px] font-mono shrink-0">
            <div className="flex items-center gap-0.5 px-1.5 h-7 rounded-lg bg-purple-950/60 text-purple-300 border border-purple-800/60">
              <span className="font-black mr-0.5">A</span>
              <button type="button" onClick={() => setChannelVolA((v) => Math.max(0, v - 5))} className="w-4 h-4 rounded bg-purple-900/60 hover:bg-purple-700 flex items-center justify-center text-white font-black cursor-pointer">-</button>
              <span className="min-w-[26px] text-center text-white font-bold">{channelVolA}%</span>
              <button type="button" onClick={() => setChannelVolA((v) => Math.min(100, v + 5))} className="w-4 h-4 rounded bg-purple-900/60 hover:bg-purple-700 flex items-center justify-center text-white font-black cursor-pointer">+</button>
            </div>
            <div className="flex items-center gap-0.5 px-1.5 h-7 rounded-lg bg-cyan-950/60 text-cyan-300 border border-cyan-800/60">
              <span className="font-black mr-0.5">B</span>
              <button type="button" onClick={() => setChannelVolB((v) => Math.max(0, v - 5))} className="w-4 h-4 rounded bg-cyan-900/60 hover:bg-cyan-700 flex items-center justify-center text-white font-black cursor-pointer">-</button>
              <span className="min-w-[26px] text-center text-white font-bold">{channelVolB}%</span>
              <button type="button" onClick={() => setChannelVolB((v) => Math.min(100, v + 5))} className="w-4 h-4 rounded bg-cyan-900/60 hover:bg-cyan-700 flex items-center justify-center text-white font-black cursor-pointer">+</button>
            </div>
          </div>

          {!personalMode && (
            <>
              {/* Switch Auto-DJ Ultra-Compacto */}
              <button
                type="button"
                onClick={() => {
                  const next = !autoLibraryEnabled;
                  setAutoLibraryEnabled(next);
                  showFeedback(
                    "info",
                    next
                      ? `📚 Auto-Biblioteca ACTIVADA (${autoLibraryGenre === "RANDOM" ? "Modo Aleatorio" : `Género: ${autoLibraryGenre}`})`
                      : "📚 Auto-Biblioteca desactivada (solo reproducirá pedidos de cola)"
                  );
                }}
                className={`h-7 px-2 rounded-lg text-[10px] font-black flex items-center gap-1.5 border transition-all cursor-pointer active:scale-95 shrink-0 ${
                  autoLibraryEnabled
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                    : "bg-white/[0.04] text-zinc-400 border-white/[0.08]"
                }`}
                title="Activar/Desactivar Auto-Biblioteca continua"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${autoLibraryEnabled ? "bg-emerald-400 animate-pulse" : "bg-zinc-600"}`} />
                <Shuffle className="w-3 h-3 shrink-0" />
                <span>AUTO</span>
              </button>

              {/* Selector Género inline en Desktop (lg+) */}
              <div className="hidden lg:flex items-center gap-1.5 h-7 bg-white/[0.04] border border-white/[0.08] rounded-lg px-2 max-w-[190px]">
                <Music className="w-3 h-3 text-amber-400 shrink-0" />
                <select
                  value={autoLibraryGenre}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAutoLibraryGenre(val);
                    showFeedback(
                      "info",
                      val === "RANDOM"
                        ? "🎲 Auto-Biblioteca en modo Aleatorio"
                        : `🎵 Auto-Biblioteca género: ${val}`
                    );
                  }}
                  className="bg-transparent text-[11px] font-semibold text-zinc-100 focus:outline-none cursor-pointer truncate min-w-0"
                  title="Elegir reproducción aleatoria o género"
                >
                  <option value="RANDOM" className="bg-zinc-900 text-white">
                    Aleatorio ({autoLibrarySongs.length})
                  </option>
                  {autoLibraryGenres.map((g) => (
                    <option key={g.name} value={g.name} className="bg-zinc-900 text-white">
                      {g.name} ({g.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Botón Siguiente Auto-DJ */}
              <button
                type="button"
                onClick={handleStartOrNextAutoDj}
                disabled={loadingAutoLibrary || (autoLibrarySongs.length === 0 && queue.length === 0 && pendingRequests.length === 0)}
                className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 disabled:opacity-40 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer active:scale-95 transition-all shrink-0 shadow-sm shadow-fuchsia-950/40"
                title="Reproducir siguiente tema (prioriza pedidos de clientes; si no hay, Biblioteca)"
              >
                <SkipForward className="w-3 h-3 shrink-0" />
                <span>{!isPlayingA && !isPlayingB ? "Auto" : "Sig."}</span>
              </button>

              {/* Toggle Drawer Dinámico de Opciones Auto-DJ (Móvil/Tablet) */}
              <button
                type="button"
                onClick={() => setIsAutoDjDrawerOpen((prev) => !prev)}
                className={`lg:hidden h-7 px-1.5 rounded-lg border flex items-center gap-1 text-[10px] font-bold transition-all cursor-pointer active:scale-95 shrink-0 ${
                  isAutoDjDrawerOpen
                    ? "bg-purple-500/25 border-purple-400/50 text-purple-200"
                    : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white"
                }`}
                title="Ajustar género y estado de Auto-DJ"
                aria-label="Opciones de Auto-DJ"
              >
                <Music className="w-3 h-3 text-amber-400" />
                <ChevronDown className={`w-3 h-3 transition-transform ${isAutoDjDrawerOpen ? "rotate-180" : ""}`} />
              </button>
            </>
          )}
        </div>

        {/* Drawer Dinámico Expandible (Solo cuando el DJ toca el icono de género en móvil/tablet) */}
        {!personalMode && isAutoDjDrawerOpen && (
          <div className="lg:hidden flex items-center gap-1.5 pt-1.5 border-t border-white/[0.06] animate-in fade-in slide-in-from-top-1 duration-150">
            <div className="flex-1 flex items-center gap-1.5 h-8 bg-white/[0.05] border border-white/[0.1] rounded-lg px-2 min-w-0">
              <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                value={autoLibraryGenre}
                onChange={(e) => {
                  const val = e.target.value;
                  setAutoLibraryGenre(val);
                  showFeedback(
                    "info",
                    val === "RANDOM"
                      ? "🎲 Auto-Biblioteca configurada en modo Aleatorio"
                      : `🎵 Auto-Biblioteca filtrada por género: ${val}`
                  );
                }}
                className="flex-1 bg-transparent text-[11px] font-semibold text-zinc-100 focus:outline-none cursor-pointer truncate min-w-0"
              >
                <option value="RANDOM" className="bg-zinc-900 text-white">
                  Aleatorio · Toda la Biblioteca ({autoLibrarySongs.length})
                </option>
                {autoLibraryGenres.map((g) => (
                  <option key={g.name} value={g.name} className="bg-zinc-900 text-white">
                    {g.name} ({g.count})
                  </option>
                ))}
              </select>
            </div>

            {queue.length > 0 || pendingRequests.length > 0 ? (
              <span className="h-8 px-2 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[10px] font-bold flex items-center gap-1 shrink-0">
                <Flame className="w-3 h-3 text-amber-400 shrink-0" />
                <span>{queue.length + pendingRequests.length} fila</span>
              </span>
            ) : !isAutoPlayMode && onToggleAutoPlay ? (
              <button
                type="button"
                onClick={() => onToggleAutoPlay()}
                className="h-8 px-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Zap className="w-3 h-3 text-amber-400" />
                <span>Auto-Play</span>
              </button>
            ) : (
              <span className="h-8 px-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>En vivo</span>
              </span>
            )}
          </div>
        )}

        {/* Fila 3 Integrada: HUD BPM Sync + Waveforms Lado a Lado (siempre en 2 columnas) */}
        <div className="pt-1.5 border-t border-white/[0.06] space-y-1">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono leading-none">
            <div className="flex items-center gap-1 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shrink-0" />
              <span className="text-[10px] font-black text-purple-300">A</span>
              <span className="text-[11px] text-white font-black tabular-nums">{effectiveBpmA}</span>
              <span className="text-[9px] text-zinc-500">BPM</span>
              <span className="text-[9px] text-zinc-500 hidden sm:inline">({pitchA >= 0 ? `+${pitchA}` : pitchA}%)</span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4].map((beat) => (
                  <span
                    key={beat}
                    className={`w-2 h-2 rounded-full transition-all ${
                      beatPhase === beat
                        ? "bg-amber-400 scale-125 shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                        : "bg-zinc-800"
                    }`}
                  />
                ))}
              </div>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider border ${
                  isBeatMatched
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                    : "bg-white/[0.04] text-zinc-400 border-white/[0.08]"
                }`}
              >
                {isBeatMatched ? "SYNC" : "FREE"}
              </span>
            </div>

            <div className="flex items-center justify-end gap-1 min-w-0">
              <span className="text-[9px] text-zinc-500 hidden sm:inline">({pitchB >= 0 ? `+${pitchB}` : pitchB}%)</span>
              <span className="text-[9px] text-zinc-500">BPM</span>
              <span className="text-[11px] text-white font-black tabular-nums">{effectiveBpmB}</span>
              <span className="text-[10px] font-black text-cyan-300">B</span>
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
            </div>
          </div>

          {/* Waveforms lado a lado incluso en móvil (ahorra altura y alinea con A | B) */}
          <div className="grid grid-cols-2 gap-1.5">
            {/* Waveform Deck A */}
            <div
              onClick={(e) => {
                if (!trackA) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                const targetSec = Math.round(ratio * trackADuration);
                setPlaybackSecondsA(targetSec);
                if (deckModeA === "native" && audioRefA.current) {
                  audioRefA.current.currentTime = targetSec;
                } else if (iframeRefA.current) {
                  sendPlayerCommand(iframeRefA.current, "seekTo", [targetSec, true]);
                }
                onPlaybackControl?.("SEEK", "A", { ...getDeckSyncDetails("A"), currentTime: targetSec });
              }}
              className="h-6 bg-black/60 rounded-lg border border-purple-500/25 relative overflow-hidden flex items-center px-1.5 cursor-pointer hover:border-purple-500/60 transition-all select-none"
              title="Toca para saltar a esta posición en Deck A"
            >
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_white] z-20 transition-all duration-300 pointer-events-none"
                style={{ left: `${Math.min(100, (playbackSecondsA / trackADuration) * 100)}%` }}
              />
              <div className="w-full flex items-center justify-between gap-0.5 opacity-80 pointer-events-none">
                {Array.from({ length: 32 }).map((_, i) => {
                  const height = 20 + Math.sin(i * 0.5) * 24 + Math.cos(i * 0.9) * 12;
                  const isKick = i % 4 === 0;
                  return (
                    <div
                      key={i}
                      className={`w-0.5 sm:w-1 rounded-full ${isKick ? "bg-purple-400" : "bg-purple-600/45"}`}
                      style={{ height: `${height}%` }}
                    />
                  );
                })}
              </div>
              {Object.entries(hotCuesA).map(([cue, sec]) => (
                <div
                  key={cue}
                  className="absolute top-0.5 text-[7px] font-black px-0.5 rounded bg-amber-400/95 text-black z-30 pointer-events-none leading-tight"
                  style={{ left: `${(sec / trackADuration) * 100}%` }}
                >
                  C{cue}
                </div>
              ))}
            </div>

            {/* Waveform Deck B */}
            <div
              onClick={(e) => {
                if (!trackB) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                const targetSec = Math.round(ratio * trackBDuration);
                setPlaybackSecondsB(targetSec);
                if (deckModeB === "native" && audioRefB.current) {
                  audioRefB.current.currentTime = targetSec;
                } else if (iframeRefB.current) {
                  sendPlayerCommand(iframeRefB.current, "seekTo", [targetSec, true]);
                }
                onPlaybackControl?.("SEEK", "B", { ...getDeckSyncDetails("B"), currentTime: targetSec });
              }}
              className="h-6 bg-black/60 rounded-lg border border-cyan-500/25 relative overflow-hidden flex items-center px-1.5 cursor-pointer hover:border-cyan-500/60 transition-all select-none"
              title="Toca para saltar a esta posición en Deck B"
            >
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_white] z-20 transition-all duration-300 pointer-events-none"
                style={{ left: `${Math.min(100, (playbackSecondsB / trackBDuration) * 100)}%` }}
              />
              <div className="w-full flex items-center justify-between gap-0.5 opacity-80 pointer-events-none">
                {Array.from({ length: 32 }).map((_, i) => {
                  const height = 20 + Math.cos(i * 0.5) * 24 + Math.sin(i * 0.8) * 12;
                  const isKick = i % 4 === 0;
                  return (
                    <div
                      key={i}
                      className={`w-0.5 sm:w-1 rounded-full ${isKick ? "bg-cyan-300" : "bg-cyan-600/45"}`}
                      style={{ height: `${height}%` }}
                    />
                  );
                })}
              </div>
              {Object.entries(hotCuesB).map(([cue, sec]) => (
                <div
                  key={cue}
                  className="absolute top-0.5 text-[7px] font-black px-0.5 rounded bg-amber-400/95 text-black z-30 pointer-events-none leading-tight"
                  style={{ left: `${(sec / trackBDuration) * 100}%` }}
                >
                  C{cue}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. DUAL CONSOLE: DECK A | MIXER & ENGANCHE | DECK B (COMPACT COCKPIT FIT) */}
      {/* ========================================================================= */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_275px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_300px_minmax(0,1fr)] gap-3 items-stretch ${
          isCockpitLocked ? "lg:flex-1 lg:min-h-0" : ""
        }`}
      >
        {/* ========================================== */}
        {/* DECK A (Canal 1 - Violeta / Púrpura)       */}
        {/* ========================================== */}
        <div id="deck-a" className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-purple-950/30 border-2 border-purple-500/40 shadow-2xl flex flex-col justify-between space-y-2.5 relative w-full max-w-full overflow-hidden scroll-mt-24 transition-all duration-300">
          {/* Header de Deck A (App Toolbar) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-2 py-1 rounded-lg bg-purple-600 text-white text-[10px] font-black tracking-wider uppercase shadow-sm shadow-purple-600/30 shrink-0">
                DECK A
              </span>
              <span className={`w-2 h-2 rounded-full shrink-0 ${trackA ? (isPlayingA ? (currentOnAirDeck === "A" ? "bg-emerald-400 animate-ping" : "bg-purple-400") : "bg-purple-500/60") : "bg-zinc-600"}`} />
              <span className={`text-[10px] font-bold uppercase tracking-wider truncate ${trackA ? (isPlayingA ? (currentOnAirDeck === "A" ? "text-emerald-400 font-black" : "text-purple-300") : "text-purple-400") : "text-zinc-500"}`}>
                {trackA ? (isPlayingA ? (currentOnAirDeck === "A" ? "Al Aire" : "Mezcla") : "Listo") : "Vacía"}
              </span>
              {trackA?.table && (
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-white/[0.04] text-purple-200 border border-purple-500/25 text-[10px] font-semibold truncate max-w-[120px]">
                  {trackA.table.label}
                </span>
              )}
            </div>

            {/* Acciones Deck A: Segmented App Controls */}
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/[0.07] shrink-0">
              {!personalMode && trackA && (
                <button
                  type="button"
                  onClick={() => handleSaveDeckToLibrary("A")}
                  disabled={savingDeckA || savedDeckA}
                  className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 select-none ${
                    savedDeckA
                      ? "bg-emerald-500/20 text-emerald-300"
                      : isPlayingA
                      ? "bg-purple-600/30 hover:bg-purple-600/45 text-purple-200"
                      : "hover:bg-white/[0.08] text-purple-300"
                  }`}
                  aria-label={savedDeckA ? "En biblioteca" : "Guardar en Biblioteca"}
                  title={
                    savedDeckA
                      ? "Pista guardada en la biblioteca"
                      : isPlayingA
                      ? "Guardar la pista en reproducción actual en la Biblioteca Musical"
                      : "Guardar esta pista cargada en la Biblioteca Musical"
                  }
                >
                  {savedDeckA ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-400" />
                  ) : savingDeckA ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5 text-purple-300" />
                  )}
                  <span className="hidden xl:inline">
                    {savedDeckA ? "Guardada" : savingDeckA ? "..." : "Guardar"}
                  </span>
                </button>
              )}

              {trackA && (
                <button
                  type="button"
                  onClick={handleSafeClearDeckA}
                  className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 select-none ${
                    resetDeckAState
                      ? "bg-amber-500 text-black font-black animate-pulse"
                      : "hover:bg-white/[0.08] text-zinc-400 hover:text-rose-300"
                  }`}
                  aria-label={resetDeckAState ? "Confirmar borrado" : "Borrar Pista"}
                  title={
                    resetDeckAState
                      ? "2° toque: Toca para confirmar y borrar la pista cargada en Bandeja A"
                      : "1° toque: Toca para borrar la pista cargada en Bandeja A"
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {resetDeckAState && <span>Confirmar</span>}
                </button>
              )}

              {/* Selector de Pista Dropdown Deck A */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsSelectorOpenA(!isSelectorOpenA)}
                  className="h-7 px-2.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/35 text-purple-200 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                >
                  <span>Cargar</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {isSelectorOpenA && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-md flex items-start justify-center p-3 sm:p-6 pt-4 sm:pt-12 overflow-y-auto"
                    onClick={() => setIsSelectorOpenA(false)}
                  >
                    <div
                      className="w-full max-w-lg bg-zinc-950 border border-purple-500/35 rounded-3xl shadow-2xl overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Barra superior de acento Deck A */}
                      <div className="h-1 w-full bg-gradient-to-r from-purple-600 via-fuchsia-500 to-indigo-500" />

                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Header moderno */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-600 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-purple-900/40 shrink-0">
                              <Disc3 className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-black uppercase tracking-wider">
                                  DECK A
                                </span>
                                <span className="text-sm sm:text-base font-black text-white truncate">
                                  Cargar Pista
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                YouTube, Biblioteca Musical o Archivo Local
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsSelectorOpenA(false)}
                            className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            aria-label="Cerrar selector Deck A"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Buscador unificado YouTube / URL */}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSearchYtA(searchQueryA);
                          }}
                          className="flex items-center gap-2 p-1.5 rounded-2xl bg-zinc-900/90 border border-purple-500/30 focus-within:border-purple-400 transition-colors"
                        >
                          <div className="pl-2.5 text-red-500 shrink-0">
                            <Youtube className="w-4 h-4" />
                          </div>
                          <input
                            type="text"
                            autoFocus
                            placeholder="Buscar en YouTube o pegar enlace..."
                            value={searchQueryA}
                            onChange={(e) => setSearchQueryA(e.target.value)}
                            onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: "smooth", block: "start" })}
                            className="flex-1 bg-transparent border-0 px-1 py-1.5 text-sm sm:text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-0"
                          />
                          <button
                            type="submit"
                            disabled={isSearchingA}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white text-xs font-black transition-all cursor-pointer disabled:opacity-50 shrink-0 flex items-center gap-1.5 shadow-md shadow-purple-900/30"
                          >
                            {isSearchingA ? <Disc3 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                            <span>Buscar</span>
                          </button>
                        </form>

                        {/* Resultados de búsqueda de YouTube */}
                        {searchResultsA.length > 0 && (
                          <div className="space-y-1.5 pb-3 border-b border-zinc-800/80 max-h-56 overflow-y-auto pr-0.5">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[10px] font-black uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                                <Youtube className="w-3.5 h-3.5 text-red-500" />
                                Resultados de YouTube ({searchResultsA.length})
                              </span>
                            </div>
                            {searchResultsA.map((yt) => (
                              <button
                                key={yt.id}
                                onClick={() => {
                                  loadTrackIntoDeckA(
                                    {
                                      id: `yt-${yt.id}`,
                                      status: "MANUAL",
                                      customTitle: yt.parsedTitle || yt.title,
                                      customArtist: yt.parsedArtist || yt.channelTitle,
                                      notes: `https://www.youtube.com/watch?v=${yt.id}`,
                                      createdAt: new Date().toISOString(),
                                      table: { id: "dj-booth", number: 0, label: "Cabina DJ" },
                                      guestSession: null,
                                      song: {
                                        id: `yt-${yt.id}`,
                                        title: yt.parsedTitle || yt.title,
                                        durationSeconds: 210,
                                        genre: "YouTube",
                                        bpm: 124,
                                        key: "8A / Am",
                                        artist: { name: yt.parsedArtist || yt.channelTitle },
                                      },
                                      youtubeVideoId: yt.id,
                                    },
                                    yt.id,
                                    null,
                                    true
                                  );
                                  setIsSelectorOpenA(false);
                                  setSearchResultsA([]);
                                  setSearchQueryA("");
                                }}
                                className="w-full text-left p-2.5 rounded-2xl bg-zinc-900/70 hover:bg-purple-950/50 transition-all flex items-center gap-3 text-xs cursor-pointer border border-zinc-800/80 hover:border-purple-500/60 group"
                              >
                                <div className="w-8 h-8 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-500 shrink-0">
                                  <Youtube className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold text-white truncate text-xs">
                                    {yt.parsedTitle || yt.title}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                                    {yt.parsedArtist || yt.channelTitle}
                                  </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-lg bg-purple-600/20 text-purple-300 text-[10px] font-black shrink-0 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                                  Cargar
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Accesos Rápidos en 2 Columnas */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsSelectorOpenA(false);
                              setLibraryTargetDeckHint("A");
                              setIsLibraryOpen(true);
                            }}
                            className="p-3 rounded-2xl bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/30 hover:border-amber-400/60 text-left flex items-center gap-3 transition-all cursor-pointer group"
                          >
                            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0 group-hover:scale-105 transition-transform">
                              <ListMusic className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-amber-200 truncate">
                                Biblioteca Musical
                              </div>
                              <div className="text-[10px] text-amber-300/80 truncate mt-0.5">
                                Playlists, géneros y karaoke
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              fileInputRefA.current?.click();
                              setIsSelectorOpenA(false);
                            }}
                            className="p-3 rounded-2xl bg-purple-950/35 hover:bg-purple-900/45 border border-purple-500/30 hover:border-purple-400/60 text-left flex items-center gap-3 transition-all cursor-pointer group"
                          >
                            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center text-purple-300 shrink-0 group-hover:scale-105 transition-transform">
                              <Upload className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-purple-200 truncate">
                                Subir MP4 / MP3
                              </div>
                              <div className="text-[10px] text-purple-300/80 truncate mt-0.5">
                                Video y Audio &bull; 0 Latencia
                              </div>
                            </div>
                          </button>
                        </div>

                        {/* Botón rápido para limpiar bandeja */}
                        {trackA && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleClearDeckA();
                              setIsSelectorOpenA(false);
                            }}
                            className="w-full py-2 px-3 rounded-xl bg-red-950/30 hover:bg-red-900/45 border border-red-500/30 text-red-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            <span>Quitar pista actual de Deck A</span>
                          </button>
                        )}

                        {/* Sección Pistas en Cola */}
                        <div className="space-y-2 pt-1 border-t border-zinc-800/80">
                          <div className="flex items-center justify-between px-0.5">
                            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                              Pistas en Cola
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] font-mono font-bold text-zinc-300">
                              {queue.length}
                            </span>
                          </div>

                          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                            {queue.length === 0 ? (
                              <div className="py-5 px-4 rounded-2xl bg-zinc-900/50 border border-dashed border-zinc-800 text-center space-y-1">
                                <p className="text-xs font-semibold text-zinc-400">
                                  No hay temas en cola
                                </p>
                                <p className="text-[10px] text-zinc-500">
                                  Busca arriba en YouTube o elige desde tu Biblioteca Musical
                                </p>
                              </div>
                            ) : (
                              queue.map((entry, idx) => (
                                <button
                                  key={entry.id}
                                  onClick={() => {
                                    loadTrackIntoDeckA(entry.songRequest, entry.youtubeVideoId, entry.id, true);
                                    setIsSelectorOpenA(false);
                                  }}
                                  className="w-full text-left p-2.5 rounded-2xl bg-zinc-900/60 hover:bg-purple-950/50 transition-all flex items-center justify-between gap-2.5 border border-zinc-800/70 hover:border-purple-500/50 text-xs cursor-pointer group"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-6 h-6 rounded-lg bg-purple-500/15 border border-purple-500/30 text-[10px] font-mono font-black text-purple-300 flex items-center justify-center shrink-0">
                                      {idx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="font-bold text-white truncate">
                                        {entry.songRequest.song?.title || entry.songRequest.customTitle}
                                      </div>
                                      <div className="text-[10px] text-zinc-400 truncate">
                                        {entry.songRequest.table.label} &bull;{" "}
                                        {entry.songRequest.song?.bpm ? `${entry.songRequest.song.bpm} BPM` : "124 BPM"}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="px-2.5 py-1 rounded-lg bg-purple-600/20 group-hover:bg-purple-600 text-purple-300 group-hover:text-white text-[10px] font-black shrink-0 transition-colors">
                                    Cargar
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Información del Track A compacta */}
          <div className="min-h-[42px] flex flex-col justify-center">
            {trackA ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-black text-white truncate">
                    {trackA.song?.title || trackA.customTitle}
                  </h3>
                  <p className="text-[11px] font-semibold text-purple-300 truncate">
                    {trackA.song?.artist?.name || trackA.customArtist}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-0.5 text-[9.5px] font-mono text-zinc-400 shrink-0">
                  <span className="px-1.5 py-0.2 rounded bg-zinc-950 text-amber-400 border border-zinc-800 font-bold">
                    {trackA.song?.key || "8A/Am"}
                  </span>
                  <span className="text-purple-400 font-bold">
                    {formatTime(trackADuration)} &bull; {formatRemaining(playbackSecondsA, trackADuration)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-2 px-3 rounded-xl bg-zinc-950/60 border border-dashed border-purple-900/40 text-center text-zinc-400 text-xs">
                <span className="font-bold text-zinc-300">Bandeja A vacía</span>{" "}
                <span className="text-[10px] text-zinc-500">&bull; Toca &quot;Cargar Pista&quot;</span>
              </div>
            )}
          </div>

          {/* COCKPIT LADO A LADO: Monitor Video YouTube + Plato de Vinilo + Pitch */}
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2.5 items-center w-full">
            {/* Monitor de Video & Audio YouTube Deck A (Memoized & Totalmente Aislado) */}
            <div className="min-w-0 w-full">
              <DeckPlayer
                key="deck-player-deck-a"
                deckId="A"
                videoId={videoIdA}
                isPlaying={isPlayingA}
                effectiveVol={effectiveVolA}
                pitch={pitchA}
                isLoading={isLoadingVideoA}
                isEjected={isEjectedA}
                deckMode={deckModeA}
                localFileName={localAudioNameA}
                iframeRef={iframeRefA}
                mediaRef={audioRefA}
                isVideo={isVideoA}
                onTimeUpdate={() => {
                  if (audioRefA.current && deckModeA === "native") {
                    setPlaybackSecondsA(Math.floor(audioRefA.current.currentTime));
                  }
                }}
                onEnded={() => {
                  if (isPlayingARef.current || isPlayingA) {
                    handleDeckAEndedRef.current?.();
                  }
                }}
                onClearVideo={handleClearVideoOnlyA}
              />
            </div>

            {/* Fila 1: Platter / Jogwheel Deck A & Pitch Fader compactos */}
            <div className="flex items-center justify-center sm:justify-end gap-1.5 py-0.5 shrink-0 notranslate" translate="no">
              {/* Jogwheel Giratorio con soporte Drag & Drop */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingA(true);
                }}
                onDragLeave={() => setIsDraggingA(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingA(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleLoadLocalFileA(file);
                }}
                className="relative shrink-0 flex items-center justify-center"
              >
                <div
                  ref={platterRefA}
                  onPointerDown={handlePlatterPointerDownA}
                  onPointerMove={handlePlatterPointerMoveA}
                  onPointerUp={handlePlatterPointerUpA}
                  onPointerCancel={handlePlatterPointerUpA}
                  className={`w-24 h-24 xl:w-28 xl:h-28 rounded-full bg-gradient-to-tr from-zinc-950 via-zinc-900 to-zinc-950 border-4 ${
                    isDraggingA
                      ? "border-purple-400 scale-105"
                      : vinylActionA === "SPINBACK"
                      ? "border-pink-500 shadow-[0_0_30px_rgba(236,72,153,0.5)] scale-102"
                      : vinylActionA === "REWIND"
                      ? "border-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.5)]"
                      : vinylActionA === "FORWARD"
                      ? "border-purple-400 shadow-[0_0_25px_rgba(168,85,247,0.5)]"
                      : vinylActionA === "SCRATCH"
                      ? "border-purple-300 shadow-[0_0_25px_rgba(192,132,252,0.6)]"
                      : "border-zinc-800"
                  } shadow-[0_0_20px_rgba(168,85,247,0.2)] flex items-center justify-center relative cursor-grab active:cursor-grabbing select-none transition-colors`}
                  title="Plato de Vinilo Deck A - Arrastra para scratch o retroceder como un disco real"
                >
                  {/* Ranuras de vinilo auténticas */}
                  <div className="absolute inset-1.5 rounded-full border border-zinc-800/80 pointer-events-none" />
                  <div className="absolute inset-3 rounded-full border border-zinc-700/40 pointer-events-none" />
                  <div className="absolute inset-5 rounded-full border border-zinc-800/60 pointer-events-none" />

                  {/* Marcador de Vinilo */}
                  <div className="absolute top-1 left-1/2 -translate-x-1/2 w-1.5 h-4 rounded-full bg-gradient-to-b from-white via-purple-200 to-transparent shadow-[0_0_8px_rgba(255,255,255,0.9)] pointer-events-none z-10" />

                  <div className="w-16 h-16 xl:w-20 xl:h-20 rounded-full border border-zinc-800 flex items-center justify-center pointer-events-none">
                    {/* Centro HUD de Jogwheel */}
                    <div
                      data-spindle="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePlayA();
                      }}
                      className="w-10 h-10 xl:w-12 xl:h-12 rounded-full bg-gradient-to-tr from-purple-700 to-indigo-600 border-2 border-white flex flex-col items-center justify-center text-white shadow-lg pointer-events-auto cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                      title="Click en centro: Play / Pausa"
                    >
                      {vinylActionA === "REWIND" ? (
                        <div className="flex flex-col items-center animate-pulse notranslate" translate="no">
                          <RotateCcw className="w-3 h-3 text-amber-300" />
                          <span className="text-[6px] font-black text-amber-200 notranslate" translate="no">REWIND</span>
                        </div>
                      ) : vinylActionA === "FORWARD" ? (
                        <div className="flex flex-col items-center animate-pulse notranslate" translate="no">
                          <RotateCw className="w-3 h-3 text-purple-200" />
                          <span className="text-[6px] font-black text-purple-100 notranslate" translate="no">PUSH</span>
                        </div>
                      ) : vinylActionA === "SPINBACK" ? (
                        <div className="flex flex-col items-center animate-spin notranslate" translate="no">
                          <Disc3 className="w-3 h-3 text-pink-300" />
                          <span className="text-[6px] font-black text-pink-200 notranslate" translate="no">SPIN</span>
                        </div>
                      ) : vinylActionA === "SCRATCH" ? (
                        <div className="flex flex-col items-center notranslate" translate="no">
                          <Disc className="w-3 h-3 text-purple-200 animate-spin [animation-duration:1s]" />
                          <span className="text-[6px] font-black text-purple-100 notranslate" translate="no">SCRATCH</span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center notranslate pointer-events-none select-none" translate="no">
                          <span className="text-[9.5px] font-black leading-tight notranslate" translate="no">{effectiveBpmA}</span>
                          <span className="text-[6.5px] font-bold opacity-80 uppercase notranslate" translate="no">BPM</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

            {/* Contenedor Pitch Fader y Botones Subir/Bajar Tiempo Deck A */}
            <div className="flex items-center gap-1 shrink-0 notranslate" translate="no">
              {/* Botones 2-Toques Subir / Bajar Tiempo Deck A */}
              <div className="flex flex-col justify-between h-28 sm:h-32 py-0.5 gap-1 shrink-0">
                {/* Botón SUBIR TIEMPO (+0.5%) */}
                <button
                  type="button"
                  onClick={handlePitchUpA}
                  className={`w-7 sm:w-8 h-[47%] rounded-lg transition-all flex flex-col items-center justify-center p-0.5 cursor-pointer select-none active:scale-95 border ${
                    pitchUpSuccessA
                      ? "bg-emerald-500 text-black border-emerald-400 font-black shadow-md scale-105"
                      : pitchUpArmedA
                      ? "bg-amber-400 text-black border-amber-300 font-black animate-pulse shadow-[0_0_12px_rgba(251,191,36,0.7)] scale-105"
                      : "bg-zinc-900/90 hover:bg-purple-950/70 border-zinc-800 hover:border-purple-500/50 text-purple-300 hover:text-white"
                  }`}
                  title={
                    pitchUpArmedA
                      ? "2° toque: Toca para subir tempo +0.5%"
                      : "1° toque: Toca para activar subir tempo (+0.5%)"
                  }
                >
                  <ChevronUp className="w-3 h-3 shrink-0" />
                  <span className="text-[7px] font-mono font-black leading-none mt-0.5 notranslate" translate="no">
                    {pitchUpSuccessA ? "✓" : pitchUpArmedA ? "OK" : "+0.5"}
                  </span>
                </button>

                {/* Botón BAJAR TIEMPO (-0.5%) */}
                <button
                  type="button"
                  onClick={handlePitchDownA}
                  className={`w-7 sm:w-8 h-[47%] rounded-lg transition-all flex flex-col items-center justify-center p-0.5 cursor-pointer select-none active:scale-95 border ${
                    pitchDownSuccessA
                      ? "bg-emerald-500 text-black border-emerald-400 font-black shadow-md scale-105"
                      : pitchDownArmedA
                      ? "bg-amber-400 text-black border-amber-300 font-black animate-pulse shadow-[0_0_12px_rgba(251,191,36,0.7)] scale-105"
                      : "bg-zinc-900/90 hover:bg-purple-950/70 border-zinc-800 hover:border-purple-500/50 text-purple-300 hover:text-white"
                  }`}
                  title={
                    pitchDownArmedA
                      ? "2° toque: Toca para bajar tempo -0.5%"
                      : "1° toque: Toca para activar bajar tempo (-0.5%)"
                  }
                >
                  <ChevronDown className="w-3 h-3 shrink-0" />
                  <span className="text-[7px] font-mono font-black leading-none mt-0.5 notranslate" translate="no">
                    {pitchDownSuccessA ? "✓" : pitchDownArmedA ? "OK" : "-0.5"}
                  </span>
                </button>
              </div>

              {/* Pitch / Tempo Fader Vertical Deck A (2-Toques Seguridad) */}
              <div className="flex flex-col items-center justify-between h-28 sm:h-32 w-14 sm:w-16 bg-zinc-950/80 p-1 rounded-xl border border-zinc-800 touch-pan-y select-none relative">
                {/* Indicador de Valor y Bloqueo / Desbloqueo */}
                <button
                  type="button"
                  onClick={() => {
                    if (isPitchActiveA) {
                      setIsPitchActiveA(false);
                      if (pitchTimerARef.current) clearTimeout(pitchTimerARef.current);
                    } else {
                      handleActivatePitchA();
                    }
                  }}
                  className={`flex items-center justify-center gap-0.5 px-1 py-0.5 rounded-full text-[8px] font-mono font-bold transition-all cursor-pointer ${
                    isPitchActiveA
                      ? "bg-purple-950 border border-purple-400 text-purple-200 shadow-sm animate-pulse"
                      : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-300"
                  }`}
                  title={isPitchActiveA ? "Pitch activo (toca para bloquear)" : "1° toque: Toca para activar ajuste de tempo"}
                >
                  {isPitchActiveA ? (
                    <>
                      <Unlock className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                      <span className="notranslate" translate="no">{pitchA >= 0 ? `+${pitchA.toFixed(1)}` : `${pitchA.toFixed(1)}`}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-2.5 h-2.5 text-zinc-500 shrink-0" />
                      <span className="notranslate" translate="no">{pitchA >= 0 ? `+${pitchA.toFixed(1)}` : `${pitchA.toFixed(1)}`}</span>
                    </>
                  )}
                </button>

                {/* Slider con Overlay protector para el 1er toque */}
                <div className="relative flex items-center justify-center my-auto w-14 h-16 touch-pan-y">
                  {!isPitchActiveA && (
                    <div
                      onClick={handleActivatePitchA}
                      className="absolute inset-0 z-10 cursor-pointer flex flex-col items-center justify-center rounded-lg bg-zinc-950/75 border border-dashed border-purple-500/40 hover:border-purple-400 transition-all touch-pan-y select-none group"
                      title="1er toque: Toca para activar y mover el tempo"
                    >
                      <Lock className="w-3 h-3 text-purple-400 group-hover:scale-110 transition-transform" />
                      <span className="text-[7px] font-mono text-zinc-400 group-hover:text-purple-300 mt-0.5 text-center font-bold leading-none notranslate" translate="no">
                        TEMPO
                      </span>
                    </div>
                  )}

                  <input
                    type="range"
                    min={-8}
                    max={8}
                    step={0.1}
                    disabled={!isPitchActiveA}
                    value={pitchA}
                    onChange={(e) => {
                      setPitchA(Number(e.target.value));
                      resetPitchTimerA();
                    }}
                    onPointerDown={resetPitchTimerA}
                    className={`h-16 -rotate-90 w-16 accent-purple-500 appearance-none bg-zinc-800 rounded-lg transition-all ${
                      isPitchActiveA
                        ? "cursor-pointer ring-1 ring-purple-500/50 shadow-sm shadow-purple-500/20"
                        : "opacity-40 pointer-events-none cursor-not-allowed"
                    }`}
                  />
                </div>

                {/* Botón RESET con confirmación en 2 toques */}
                <button
                  type="button"
                  onClick={handleResetPitchA}
                  className={`text-[7.5px] font-mono transition-all rounded px-1.5 py-0.5 cursor-pointer font-bold select-none notranslate ${
                    resetSuccessPitchA
                      ? "bg-emerald-500 text-black font-black shadow-md scale-105"
                      : resetArmedPitchA
                      ? "bg-amber-400 text-black font-black animate-pulse shadow-[0_0_10px_rgba(251,191,36,0.6)] scale-105"
                      : "text-purple-300 hover:text-white bg-purple-950/40 hover:bg-purple-900/60 border border-purple-800/60 hover:border-purple-500"
                  }`}
                  translate="no"
                  title={
                    resetArmedPitchA
                      ? "2° toque: Toca para resetear Pitch a 0%"
                      : "1° toque: Toca para activar reseteo a 0%"
                  }
                >
                  {resetSuccessPitchA ? "✓ 0%" : resetArmedPitchA ? "OK?" : "RESET"}
                </button>
              </div>
            </div>
            </div>
          </div>

          {/* Switch Compacto de Controles Deck A: EQ & Volumen vs Hot Cues / Loops / Nudge */}
          <div className="space-y-2 notranslate" translate="no">
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-zinc-950 border border-zinc-800/90">
              <button
                type="button"
                onClick={() => setDeckControlTabA("MIX")}
                className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  deckControlTabA === "MIX"
                    ? "bg-purple-600/30 text-purple-200 border border-purple-500/50 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Sliders className="w-3 h-3" />
                <span>EQ & Volumen</span>
              </button>
              <button
                type="button"
                onClick={() => setDeckControlTabA("PADS")}
                className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  deckControlTabA === "PADS"
                    ? "bg-purple-600/30 text-purple-200 border border-purple-500/50 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Cues · Loop · Nudge</span>
              </button>
            </div>

            {deckControlTabA === "PADS" ? (
              <div className="p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/80 space-y-2">
                {/* Nudge Atrás, Spinback, Nudge Adelante */}
                <div className="grid grid-cols-3 gap-1 w-full">
                  <button
                    onMouseDown={() => startContinuousNudge("A", -1)}
                    onMouseUp={() => stopContinuousNudge("A")}
                    onMouseLeave={() => stopContinuousNudge("A")}
                    onTouchStart={() => startContinuousNudge("A", -1)}
                    onTouchEnd={() => stopContinuousNudge("A")}
                    onClick={() => handleNudge("A", -1)}
                    className="px-1.5 py-1.5 rounded-lg bg-zinc-900/90 hover:bg-purple-950/50 border border-zinc-800 text-[10px] font-black text-zinc-300 hover:text-purple-300 transition-all cursor-pointer flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3 text-purple-400 shrink-0" />
                    <span>&laquo; NUDGE</span>
                  </button>
                  <button
                    onClick={() => handleSpinback("A")}
                    className="px-1.5 py-1.5 rounded-lg bg-gradient-to-r from-red-600/20 via-purple-600/30 to-pink-600/20 border border-purple-500/40 text-[10px] font-black text-white transition-all cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Disc3 className="w-3 h-3 text-pink-400 shrink-0" />
                    <span>SPINBACK</span>
                  </button>
                  <button
                    onMouseDown={() => startContinuousNudge("A", 1)}
                    onMouseUp={() => stopContinuousNudge("A")}
                    onMouseLeave={() => stopContinuousNudge("A")}
                    onTouchStart={() => startContinuousNudge("A", 1)}
                    onTouchEnd={() => stopContinuousNudge("A")}
                    onClick={() => handleNudge("A", 1)}
                    className="px-1.5 py-1.5 rounded-lg bg-zinc-900/90 hover:bg-purple-950/50 border border-zinc-800 text-[10px] font-black text-zinc-300 hover:text-purple-300 transition-all cursor-pointer flex items-center justify-center gap-1"
                  >
                    <span>NUDGE &raquo;</span>
                    <RotateCw className="w-3 h-3 text-purple-400 shrink-0" />
                  </button>
                </div>

                {/* Hot Cues & Auto Loop en 2 filas compactas */}
                <div className="flex items-center justify-between text-[10px] font-bold text-zinc-400">
                  <span>HOT CUES</span>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4].map((c) => (
                      <button
                        key={c}
                        onClick={() => handleHotCue("A", c)}
                        className="w-7 h-6 rounded bg-zinc-900 hover:bg-purple-600 hover:text-white text-purple-300 font-black border border-zinc-800 text-[10px] transition-colors cursor-pointer"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] font-bold text-zinc-400">
                  <span>AUTO LOOP</span>
                  <div className="flex gap-1.5">
                    {[1, 2, 4, 8].map((beats) => (
                      <button
                        key={beats}
                        onClick={() => handleToggleLoop("A", beats)}
                        className={`px-1.5 h-6 rounded font-black border text-[9px] transition-colors cursor-pointer ${
                          activeLoopA === beats
                            ? "bg-amber-400 text-black border-amber-300"
                            : "bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border-zinc-800"
                        }`}
                      >
                        {beats}B
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Channel Strip: EQ 3-Band, Gain & Fader */
              <div className="p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/80 space-y-2">
                <div className="flex items-center justify-between gap-2 text-center text-[10px] font-bold text-zinc-400">
                  <div className="flex-1">
                    <span>HI</span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={eqHiA}
                      onChange={(e) => setEqHiA(Number(e.target.value))}
                      className="w-full accent-purple-400 h-1 bg-zinc-800 rounded"
                    />
                  </div>
                  <div className="flex-1">
                    <span>MID</span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={eqMidA}
                      onChange={(e) => setEqMidA(Number(e.target.value))}
                      className="w-full accent-purple-400 h-1 bg-zinc-800 rounded"
                    />
                  </div>
                  <div className="flex-1">
                    <span>LOW</span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={bassKillA ? -50 : eqLowA}
                      onChange={(e) => setEqLowA(Number(e.target.value))}
                      disabled={bassKillA}
                      className="w-full accent-purple-400 h-1 bg-zinc-800 rounded"
                    />
                  </div>
                  <button
                    onClick={() => setBassKillA(!bassKillA)}
                    className={`px-2 py-1 rounded text-[9px] font-black border transition-all cursor-pointer shrink-0 ${
                      bassKillA
                        ? "bg-red-600 text-white border-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white"
                    }`}
                    title="Kill Bass / Matar Graves en Deck A"
                  >
                    BASS KILL
                  </button>
                </div>

                {/* Control de Volumen Deck A */}
                <div className="pt-1.5 border-t border-zinc-800/80 space-y-1">
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-1.5">
                      {channelVolA === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : channelVolA < 50 ? (
                        <Volume1 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      )}
                      <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">
                        VOL DECK A
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-zinc-900 border border-purple-900/60 text-purple-200 min-w-[40px] text-center">
                        {channelVolA}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setChannelVolA((v) => (v === 0 ? 100 : 0))}
                        className={`h-5 px-2 rounded text-[8.5px] font-black border transition-all cursor-pointer select-none shrink-0 ${
                          channelVolA === 0
                            ? "bg-red-600 text-white border-red-500 animate-pulse"
                            : "bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border-zinc-800"
                        }`}
                      >
                        {channelVolA === 0 ? "MUTED" : "MUTE"}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full">
                    <button
                      type="button"
                      onClick={() => setChannelVolA((v) => Math.max(0, v - 5))}
                      className="h-6 px-2 rounded-lg bg-zinc-900 hover:bg-purple-950/80 text-zinc-300 border border-zinc-800 flex items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      <Minus className="w-3 h-3 text-purple-400" />
                      <span>-5%</span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={channelVolA}
                      onChange={(e) => setChannelVolA(Number(e.target.value))}
                      className="flex-1 min-w-0 accent-purple-500 h-2 bg-zinc-800 rounded-lg cursor-pointer w-full"
                    />
                    <button
                      type="button"
                      onClick={() => setChannelVolA((v) => Math.min(100, v + 5))}
                      className="h-6 px-2 rounded-lg bg-zinc-900 hover:bg-purple-950/80 text-zinc-300 border border-zinc-800 flex items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3 text-purple-400" />
                      <span>+5%</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Controles de Transporte: PLAY, CUE, SYNC */}
          <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-zinc-800 notranslate" translate="no">
            <button
              onClick={() => handleCue("A")}
              disabled={!trackA}
              className="py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-400 text-xs font-black transition-colors cursor-pointer shadow-sm active:scale-95 disabled:opacity-40 notranslate"
              translate="no"
            >
              CUE
            </button>
            <button
              onClick={togglePlayA}
              disabled={!trackA}
              title={isPlayingA ? "Pausar Bandeja A" : "Reproducir Bandeja A"}
              className={`py-2 rounded-xl text-white text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md active:scale-95 disabled:opacity-40 notranslate ${
                isPlayingA
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-600/30"
                  : trackA
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/40 ring-1 ring-emerald-400/50 animate-pulse"
                  : "bg-zinc-800 hover:bg-zinc-700 text-zinc-400"
              }`}
              translate="no"
            >
              {isPlayingA ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span className="notranslate" translate="no">
                {isPlayingA ? "PAUSA" : "PLAY"}
              </span>
            </button>
            <button
              onClick={handleSyncDeckA}
              disabled={!trackA || !trackB}
              className="py-2 rounded-xl bg-zinc-900 hover:bg-emerald-950 border border-zinc-700 hover:border-emerald-600 text-emerald-400 text-xs font-black transition-colors cursor-pointer shadow-sm active:scale-95 disabled:opacity-40 notranslate"
              translate="no"
              title="Sincronizar BPM de Deck A con Deck B"
            >
              SYNC
            </button>
          </div>
        </div>

        {/* ========================================== */}
        {/* MIXER CENTRAL & MOTOR DE ENGANCHE          */}
        {/* ========================================== */}
        <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between items-center text-center space-y-2.5 w-full max-w-full overflow-hidden">
          <div className="w-full pb-1.5 border-b border-zinc-900">
            <span className="text-[10px] uppercase font-black tracking-widest text-zinc-400 flex items-center justify-center gap-1">
              <Sliders className="w-3.5 h-3.5 text-purple-400" />
              <span>MEZCLA & ENGANCHE</span>
            </span>
          </div>

          {/* VU Meters Dinámicos A & B y Controles Rápidos de Volumen de Canal */}
          <div className="flex items-center justify-between gap-2 w-full my-1 p-2 rounded-xl bg-zinc-950/80 border border-zinc-800/80">
            {/* Control Volumen CH 1 */}
            <div className="flex flex-col items-center gap-1 flex-1">
              <span className="text-[9px] font-black text-purple-400 tracking-wider">CH 1 VOL</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setChannelVolA((v) => Math.max(0, v - 5))}
                  className="w-6 h-6 rounded bg-zinc-900 hover:bg-purple-950/80 active:scale-95 text-purple-300 hover:text-white border border-zinc-800 hover:border-purple-500/40 flex items-center justify-center text-xs font-bold cursor-pointer select-none transition-all"
                  title="Bajar volumen CH 1 (-5%)"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-[10px] font-mono font-black text-purple-200 min-w-[32px] text-center">
                  {channelVolA}%
                </span>
                <button
                  type="button"
                  onClick={() => setChannelVolA((v) => Math.min(100, v + 5))}
                  className="w-6 h-6 rounded bg-zinc-900 hover:bg-purple-950/80 active:scale-95 text-purple-300 hover:text-white border border-zinc-800 hover:border-purple-500/40 flex items-center justify-center text-xs font-bold cursor-pointer select-none transition-all"
                  title="Alzar volumen CH 1 (+5%)"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* VU Meters y Botón Swap Bass */}
            <div className="flex items-center gap-2">
              <div className="flex flex-col gap-0.5 h-14 w-2.5 bg-zinc-900 p-0.5 rounded">
                {[5, 4, 3, 2, 1].map((lvl) => (
                  <div
                    key={lvl}
                    className={`flex-1 rounded-xs transition-opacity ${
                      isPlayingA
                        ? lvl > 4
                          ? "bg-red-500 opacity-90"
                          : lvl > 2
                          ? "bg-amber-400 opacity-90"
                          : "bg-emerald-400 opacity-90"
                        : "bg-zinc-800 opacity-30"
                    }`}
                  />
                ))}
              </div>

              <button
                onClick={handleSwapBass}
                className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[8px] font-black text-amber-300 transition-colors cursor-pointer shrink-0"
                title="Intercambiar bajo entre canales"
              >
                SWAP BASS
              </button>

              <div className="flex flex-col gap-0.5 h-14 w-2.5 bg-zinc-900 p-0.5 rounded">
                {[5, 4, 3, 2, 1].map((lvl) => (
                  <div
                    key={lvl}
                    className={`flex-1 rounded-xs transition-opacity ${
                      isPlayingB
                        ? lvl > 4
                          ? "bg-red-500 opacity-90"
                          : lvl > 2
                          ? "bg-amber-400 opacity-90"
                          : "bg-emerald-400 opacity-90"
                        : "bg-zinc-800 opacity-30"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Control Volumen CH 2 */}
            <div className="flex flex-col items-center gap-1 flex-1">
              <span className="text-[9px] font-black text-cyan-400 tracking-wider">CH 2 VOL</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setChannelVolB((v) => Math.max(0, v - 5))}
                  className="w-6 h-6 rounded bg-zinc-900 hover:bg-cyan-950/80 active:scale-95 text-cyan-300 hover:text-white border border-zinc-800 hover:border-cyan-500/40 flex items-center justify-center text-xs font-bold cursor-pointer select-none transition-all"
                  title="Bajar volumen CH 2 (-5%)"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-[10px] font-mono font-black text-cyan-200 min-w-[32px] text-center">
                  {channelVolB}%
                </span>
                <button
                  type="button"
                  onClick={() => setChannelVolB((v) => Math.min(100, v + 5))}
                  className="w-6 h-6 rounded bg-zinc-900 hover:bg-cyan-950/80 active:scale-95 text-cyan-300 hover:text-white border border-zinc-800 hover:border-cyan-500/40 flex items-center justify-center text-xs font-bold cursor-pointer select-none transition-all"
                  title="Alzar volumen CH 2 (+5%)"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* ⚡ BOTÓN PRINCIPAL: AUTO-ENGANCHE AUTOMIX BIDIRECCIONAL */}
          <div className="w-full space-y-2">
            {/* Selector de Dirección de Enganche */}
            <div className="flex items-center justify-center gap-1 p-1 rounded-xl bg-zinc-950 border border-zinc-800">
              <button
                type="button"
                onClick={() => setEngancheDirection("A_TO_B")}
                className={`flex-1 py-1 px-1.5 rounded-lg text-[9px] font-black tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  engancheDirection === "A_TO_B"
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
                title="Enganchar de Bandeja A hacia Bandeja B"
              >
                <span>A</span>
                <span>➔</span>
                <span>B</span>
              </button>
              <button
                type="button"
                onClick={() => setEngancheDirection("B_TO_A")}
                className={`flex-1 py-1 px-1.5 rounded-lg text-[9px] font-black tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  engancheDirection === "B_TO_A"
                    ? "bg-gradient-to-r from-cyan-600 to-teal-500 text-white shadow-md shadow-cyan-600/30"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
                title="Enganchar de Bandeja B hacia Bandeja A"
              >
                <span>B</span>
                <span>➔</span>
                <span>A</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[9px] font-bold text-zinc-500">
              <span>Compases:</span>
              <div className="flex gap-1">
                {[4, 8, 16].map((beats) => (
                  <button
                    key={beats}
                    onClick={() => setTransitionDuration(beats as any)}
                    className={`px-1.5 py-0.5 rounded text-[8px] font-bold transition-all cursor-pointer ${
                      transitionDuration === beats
                        ? engancheDirection === "A_TO_B"
                          ? "bg-purple-600 text-white"
                          : "bg-cyan-600 text-white"
                        : "bg-zinc-900 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {beats}B
                  </button>
                ))}
              </div>
            </div>

            {isEnganchando ? (
              <button
                onClick={handleCancelEnganche}
                className="w-full py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-black rounded-xl transition-all cursor-pointer shadow-lg animate-pulse flex items-center justify-center gap-1.5"
              >
                <span>CANCELAR ({transitionProgress}%)</span>
              </button>
            ) : (
              <button
                onClick={handleStartAutoEnganche}
                disabled={engancheDirection === "A_TO_B" ? !trackB : !trackA}
                className={`w-full py-2.5 text-white text-xs font-black rounded-xl transition-all cursor-pointer shadow-lg active:scale-95 disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  engancheDirection === "A_TO_B"
                    ? "bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 shadow-purple-600/30"
                    : "bg-gradient-to-r from-cyan-600 via-teal-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 shadow-cyan-600/30"
                }`}
                title={
                  engancheDirection === "A_TO_B"
                    ? "Inicia la transición y mezcla suave de Deck A hacia Deck B"
                    : "Inicia la transición y mezcla suave de Deck B hacia Deck A"
                }
              >
                <Zap className="w-3.5 h-3.5 text-yellow-300 fill-yellow-300" />
                <span>
                  {engancheDirection === "A_TO_B" ? "ENGANCHAR A ➔ B" : "ENGANCHAR B ➔ A"}
                </span>
              </button>
            )}

            <button
              onClick={handleInstantDropCut}
              disabled={engancheDirection === "A_TO_B" ? !trackB : !trackA}
              className="w-full py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white text-[10px] font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-40"
              title={
                engancheDirection === "A_TO_B"
                  ? "Corte instantáneo al golpe hacia Deck B"
                  : "Corte instantáneo al golpe hacia Deck A"
              }
            >
              {engancheDirection === "A_TO_B" ? "CORTE DROP A ➔ B" : "CORTE DROP B ➔ A"}
            </button>
          </div>

          {/* VÚMETROS ESTÉREO LED DE CABINA (CH 1 / MASTER / CH 2) */}
          <div className="w-full py-2 px-3 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-center justify-around shadow-inner notranslate" translate="no">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[8px] font-mono text-purple-400 font-bold notranslate" translate="no">CH 1</span>
              <VuMeterBar peak={vuLevelsA.peak} rms={vuLevelsA.rms} channelColor="purple" />
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[8px] font-mono text-emerald-400 font-bold notranslate" translate="no">MASTER</span>
              <VuMeterBar peak={vuLevelsMaster.peak} rms={vuLevelsMaster.rms} channelColor="emerald" />
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[8px] font-mono text-cyan-400 font-bold notranslate" translate="no">CH 2</span>
              <VuMeterBar peak={vuLevelsB.peak} rms={vuLevelsB.rms} channelColor="cyan" />
            </div>
          </div>

          {/* CROSSFADER PROFESIONAL CON ACTIVACIÓN EN DOS TOQUES */}
          <div className={`w-full space-y-2.5 pt-3 border-t transition-all rounded-2xl p-3 sm:p-3.5 ${
            isCrossfaderActive
              ? "bg-purple-950/20 border-purple-500/60 shadow-[0_0_20px_rgba(168,85,247,0.18)]"
              : "bg-zinc-950/60 border-zinc-800/80"
          }`}>
            {/* Header del Crossfader: Justificado, Título e Indicador de Seguridad */}
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full transition-all ${
                  isCrossfaderActive
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse"
                    : "bg-purple-500/60"
                }`} />
                <span className="text-[11px] uppercase font-black tracking-wider text-zinc-200">
                  Crossfader
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isCrossfaderActive) {
                    setIsCrossfaderActive(false);
                    if (crossfaderTimerRef.current) clearTimeout(crossfaderTimerRef.current);
                  } else {
                    handleActivateCrossfader();
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[9px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap select-none shadow-sm ${
                  isCrossfaderActive
                    ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25 shadow-[0_0_10px_rgba(16,185,129,0.2)] animate-pulse"
                    : "bg-zinc-900 hover:bg-zinc-800 border-zinc-700/80 text-zinc-400 hover:text-white"
                }`}
                title={isCrossfaderActive ? "Crossfader activo (toca para bloquear)" : "1er toque: Toca para activar crossfader"}
              >
                {isCrossfaderActive ? (
                  <>
                    <Unlock className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>DESBLOQUEADO</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3 text-purple-400 shrink-0" />
                    <span>SEGURIDAD (2T)</span>
                  </>
                )}
              </button>
            </div>

            {/* Pista física del Crossfader (Hardware Realistic DJ Look) */}
            <div className="relative py-1 touch-pan-y w-full">
              {/* Recessed Track Container */}
              <div className="relative h-11 bg-zinc-900/90 rounded-xl border border-zinc-800 p-1 flex items-center shadow-inner overflow-hidden">
                {/* Marcas de graduación de fondo (-100, -50, 0, +50, +100) */}
                <div className="absolute inset-x-3 inset-y-0 flex items-center justify-between pointer-events-none opacity-40 z-0">
                  <span className="text-[7px] font-mono text-purple-400 font-bold">A</span>
                  <div className="w-px h-3 bg-zinc-700" />
                  <div className="w-0.5 h-6 bg-zinc-500/80 rounded-full" />
                  <div className="w-px h-3 bg-zinc-700" />
                  <span className="text-[7px] font-mono text-cyan-400 font-bold">B</span>
                </div>

                {/* Slider range nativo */}
                <input
                  type="range"
                  min={-100}
                  max={100}
                  disabled={!isCrossfaderActive}
                  value={crossfaderValue}
                  onChange={(e) => {
                    setCrossfaderValue(Number(e.target.value));
                    resetCrossfaderTimer();
                  }}
                  onPointerDown={resetCrossfaderTimer}
                  className={`w-full accent-purple-500 h-3 bg-transparent appearance-none relative z-10 transition-all ${
                    isCrossfaderActive
                      ? "cursor-pointer"
                      : "opacity-40 cursor-not-allowed"
                  }`}
                />

                {/* Overlay protector para el 1er toque con efecto de cristal suave */}
                {!isCrossfaderActive && (
                  <div
                    onClick={handleActivateCrossfader}
                    className="absolute inset-0 z-20 cursor-pointer flex items-center justify-center rounded-xl bg-zinc-950/75 border border-dashed border-purple-500/40 hover:border-purple-400 transition-all backdrop-blur-[1px] group touch-pan-y select-none"
                    title="Primer toque: Toca para activar el crossfader"
                  >
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-900/95 border border-purple-500/40 text-purple-200 text-[9.5px] font-bold shadow-lg group-hover:scale-105 group-hover:border-purple-400 transition-all whitespace-nowrap">
                      <Lock className="w-3 h-3 text-purple-400 shrink-0" />
                      <span>1er toque: Toca para activar</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Medidores de balance y volumen de canales con justificación equilibrada */}
            {(() => {
              const levelA = crossfaderValue <= 0 ? 100 : Math.max(0, 100 - crossfaderValue);
              const levelB = crossfaderValue >= 0 ? 100 : Math.max(0, 100 + crossfaderValue);
              return (
                <div className="grid grid-cols-3 items-center text-[10px] font-mono font-bold px-1 text-zinc-400 w-full">
                  {/* Izquierda: Deck A */}
                  <div className="text-left flex items-center gap-1">
                    <span className={crossfaderValue < -10 ? "text-purple-400 font-black" : "text-zinc-400"}>
                      A: {levelA}%
                    </span>
                  </div>

                  {/* Centro: Posición de mezcla */}
                  <div className="text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[8.5px] font-black tracking-wider transition-all ${
                        crossfaderValue === 0
                          ? "bg-emerald-950/80 border border-emerald-500/60 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.25)]"
                          : crossfaderValue === -100
                          ? "bg-purple-950/80 border border-purple-500/50 text-purple-300"
                          : crossfaderValue === 100
                          ? "bg-cyan-950/80 border border-cyan-500/50 text-cyan-300"
                          : "bg-zinc-900 border border-zinc-800 text-zinc-400"
                      }`}
                    >
                      {crossfaderValue === 0
                        ? "50 / 50"
                        : crossfaderValue < 0
                        ? `◀ A ${Math.abs(crossfaderValue)}%`
                        : `B ${crossfaderValue}% ▶`}
                    </span>
                  </div>

                  {/* Derecha: Deck B */}
                  <div className="text-right flex items-center justify-end gap-1">
                    <span className={crossfaderValue > 10 ? "text-cyan-400 font-black" : "text-zinc-400"}>
                      B: {levelB}%
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Botones de Posición Rápida y Reset (Hardware DJ Style) */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5 w-full notranslate" translate="no">
              <button
                type="button"
                onClick={() => {
                  if (!isCrossfaderActive) {
                    handleActivateCrossfader();
                  } else {
                    setCrossfaderValue(-100);
                    resetCrossfaderTimer();
                  }
                }}
                className={`py-2 px-1 rounded-xl text-[10px] font-mono font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer shadow-sm notranslate ${
                  crossfaderValue === -100
                    ? "bg-purple-600 text-white shadow-purple-600/30 font-black"
                    : "bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-purple-300 border border-zinc-800"
                }`}
                translate="no"
                title="Llevar crossfader a Deck A (100%)"
              >
                <span className="notranslate" translate="no">◀ DECK A</span>
              </button>

              <button
                type="button"
                onClick={handleResetCrossfader}
                className={`py-2 px-1 rounded-xl text-[10px] font-mono font-bold transition-all flex items-center justify-center whitespace-nowrap select-none cursor-pointer shadow-sm notranslate ${
                  resetCrossfaderSuccess
                    ? "bg-emerald-500 text-black font-black shadow-md scale-105"
                    : resetCrossfaderArmed
                    ? "bg-amber-400 text-black font-black animate-pulse shadow-[0_0_12px_rgba(251,191,36,0.7)] scale-105"
                    : crossfaderValue === 0
                    ? "bg-zinc-800 text-zinc-200 border border-zinc-700"
                    : "bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-800"
                }`}
                translate="no"
                title="Resetear Crossfader al Centro (50/50) en 2 toques"
              >
                {resetCrossfaderSuccess ? (
                  <span className="notranslate" translate="no">✓ 50/50</span>
                ) : resetCrossfaderArmed ? (
                  <span className="notranslate" translate="no">¿CONFIRMAR?</span>
                ) : (
                  <span className="notranslate" translate="no">RESET (50/50)</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isCrossfaderActive) {
                    handleActivateCrossfader();
                  } else {
                    setCrossfaderValue(100);
                    resetCrossfaderTimer();
                  }
                }}
                className={`py-2 px-1 rounded-xl text-[10px] font-mono font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer shadow-sm notranslate ${
                  crossfaderValue === 100
                    ? "bg-cyan-600 text-white shadow-cyan-600/30 font-black"
                    : "bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-cyan-300 border border-zinc-800"
                }`}
                translate="no"
                title="Llevar crossfader a Deck B (100%)"
              >
                <span className="notranslate" translate="no">DECK B ▶</span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================== */}
        {/* DECK B (Canal 2 - Cian Eléctrico)          */}
        {/* ========================================== */}
        <div id="deck-b" className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-bl from-zinc-950 via-zinc-900 to-cyan-950/30 border-2 border-cyan-500/40 shadow-2xl flex flex-col justify-between space-y-2.5 relative w-full max-w-full overflow-hidden scroll-mt-24 transition-all duration-300">
          {/* Header de Deck B (App Toolbar) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-2 py-1 rounded-lg bg-cyan-600 text-white text-[10px] font-black tracking-wider uppercase shadow-sm shadow-cyan-600/30 shrink-0">
                DECK B
              </span>
              <span className={`w-2 h-2 rounded-full shrink-0 ${trackB ? (isPlayingB ? (currentOnAirDeck === "B" ? "bg-emerald-400 animate-ping" : "bg-cyan-400") : "bg-cyan-500/60") : "bg-zinc-600"}`} />
              <span className={`text-[10px] font-bold uppercase tracking-wider truncate ${trackB ? (isPlayingB ? (currentOnAirDeck === "B" ? "text-emerald-400 font-black" : "text-cyan-300") : "text-cyan-400") : "text-zinc-500"}`}>
                {trackB ? (isPlayingB ? (currentOnAirDeck === "B" ? "Al Aire" : "Mezcla") : "Listo") : "Vacía"}
              </span>
              {trackB?.tipAmountCents && trackB.tipAmountCents > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-black shrink-0">
                  VIP
                </span>
              ) : null}
            </div>

            {/* Acciones Deck B: Segmented App Controls */}
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/[0.07] shrink-0">
              {!personalMode && trackB && (
                <button
                  type="button"
                  onClick={() => handleSaveDeckToLibrary("B")}
                  disabled={savingDeckB || savedDeckB}
                  className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 select-none ${
                    savedDeckB
                      ? "bg-emerald-500/20 text-emerald-300"
                      : isPlayingB
                      ? "bg-cyan-600/30 hover:bg-cyan-600/45 text-cyan-200"
                      : "hover:bg-white/[0.08] text-cyan-300"
                  }`}
                  aria-label={savedDeckB ? "En biblioteca" : "Guardar en Biblioteca"}
                  title={
                    savedDeckB
                      ? "Pista guardada en la biblioteca"
                      : isPlayingB
                      ? "Guardar la pista en reproducción actual en la Biblioteca Musical"
                      : "Guardar esta pista cargada en la Biblioteca Musical"
                  }
                >
                  {savedDeckB ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-400" />
                  ) : savingDeckB ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5 text-cyan-300" />
                  )}
                  <span className="hidden xl:inline">
                    {savedDeckB ? "Guardada" : savingDeckB ? "..." : "Guardar"}
                  </span>
                </button>
              )}

              {trackB && (
                <button
                  type="button"
                  onClick={handleSafeClearDeckB}
                  className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 select-none ${
                    resetDeckBState
                      ? "bg-amber-500 text-black font-black animate-pulse"
                      : "hover:bg-white/[0.08] text-zinc-400 hover:text-rose-300"
                  }`}
                  aria-label={resetDeckBState ? "Confirmar borrado" : "Borrar Pista"}
                  title={
                    resetDeckBState
                      ? "2° toque: Toca para confirmar y borrar la pista cargada en Bandeja B"
                      : "1° toque: Toca para borrar la pista cargada en Bandeja B"
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {resetDeckBState && <span>Confirmar</span>}
                </button>
              )}

              {/* Selector de Pista Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsSelectorOpenB(!isSelectorOpenB)}
                  className="h-7 px-2.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/35 text-cyan-200 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                >
                  <span>Cargar</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {isSelectorOpenB && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-md flex items-start justify-center p-3 sm:p-6 pt-4 sm:pt-12 overflow-y-auto"
                    onClick={() => setIsSelectorOpenB(false)}
                  >
                    <div
                      className="w-full max-w-lg bg-zinc-950 border border-cyan-500/35 rounded-3xl shadow-2xl overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Barra superior de acento Deck B */}
                      <div className="h-1 w-full bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600" />

                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Header moderno */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-900/40 shrink-0">
                              <Disc3 className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full bg-cyan-600 text-white text-[10px] font-black uppercase tracking-wider">
                                  DECK B
                                </span>
                                <span className="text-sm sm:text-base font-black text-white truncate">
                                  Cargar Pista
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                YouTube, Biblioteca Musical o Archivo Local
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsSelectorOpenB(false)}
                            className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            aria-label="Cerrar selector Deck B"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Buscador unificado YouTube / URL */}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSearchYtB(searchQueryB);
                          }}
                          className="flex items-center gap-2 p-1.5 rounded-2xl bg-zinc-900/90 border border-cyan-500/30 focus-within:border-cyan-400 transition-colors"
                        >
                          <div className="pl-2.5 text-red-500 shrink-0">
                            <Youtube className="w-4 h-4" />
                          </div>
                          <input
                            type="text"
                            autoFocus
                            placeholder="Buscar en YouTube o pegar enlace..."
                            value={searchQueryB}
                            onChange={(e) => setSearchQueryB(e.target.value)}
                            onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: "smooth", block: "start" })}
                            className="flex-1 bg-transparent border-0 px-1 py-1.5 text-sm sm:text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-0"
                          />
                          <button
                            type="submit"
                            disabled={isSearchingB}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-black transition-all cursor-pointer disabled:opacity-50 shrink-0 flex items-center gap-1.5 shadow-md shadow-cyan-900/30"
                          >
                            {isSearchingB ? <Disc3 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                            <span>Buscar</span>
                          </button>
                        </form>

                        {/* Resultados de búsqueda de YouTube */}
                        {searchResultsB.length > 0 && (
                          <div className="space-y-1.5 pb-3 border-b border-zinc-800/80 max-h-56 overflow-y-auto pr-0.5">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                                <Youtube className="w-3.5 h-3.5 text-red-500" />
                                Resultados de YouTube ({searchResultsB.length})
                              </span>
                            </div>
                            {searchResultsB.map((yt) => (
                              <button
                                key={yt.id}
                                onClick={() => {
                                  loadTrackIntoDeckB(
                                    {
                                      id: `yt-${yt.id}`,
                                      status: "MANUAL",
                                      customTitle: yt.parsedTitle || yt.title,
                                      customArtist: yt.parsedArtist || yt.channelTitle,
                                      notes: `https://www.youtube.com/watch?v=${yt.id}`,
                                      createdAt: new Date().toISOString(),
                                      table: { id: "dj-booth", number: 0, label: "Cabina DJ" },
                                      guestSession: null,
                                      song: {
                                        id: `yt-${yt.id}`,
                                        title: yt.parsedTitle || yt.title,
                                        durationSeconds: 210,
                                        genre: "YouTube",
                                        bpm: 126,
                                        key: "9A / Em",
                                        artist: { name: yt.parsedArtist || yt.channelTitle },
                                      },
                                      youtubeVideoId: yt.id,
                                    },
                                    null,
                                    yt.id,
                                    true
                                  );
                                  setIsSelectorOpenB(false);
                                  setSearchResultsB([]);
                                  setSearchQueryB("");
                                }}
                                className="w-full text-left p-2.5 rounded-2xl bg-zinc-900/70 hover:bg-cyan-950/50 transition-all flex items-center gap-3 text-xs cursor-pointer border border-zinc-800/80 hover:border-cyan-500/60 group"
                              >
                                <div className="w-8 h-8 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-500 shrink-0">
                                  <Youtube className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold text-white truncate text-xs">
                                    {yt.parsedTitle || yt.title}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                                    {yt.parsedArtist || yt.channelTitle}
                                  </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-lg bg-cyan-600/20 text-cyan-300 text-[10px] font-black shrink-0 group-hover:bg-cyan-600 group-hover:text-white transition-colors">
                                  Cargar
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Accesos Rápidos en 2 Columnas */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsSelectorOpenB(false);
                              setLibraryTargetDeckHint("B");
                              setIsLibraryOpen(true);
                            }}
                            className="p-3 rounded-2xl bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/30 hover:border-amber-400/60 text-left flex items-center gap-3 transition-all cursor-pointer group"
                          >
                            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0 group-hover:scale-105 transition-transform">
                              <ListMusic className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-amber-200 truncate">
                                Biblioteca Musical
                              </div>
                              <div className="text-[10px] text-amber-300/80 truncate mt-0.5">
                                Playlists, géneros y karaoke
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              fileInputRefB.current?.click();
                              setIsSelectorOpenB(false);
                            }}
                            className="p-3 rounded-2xl bg-cyan-950/35 hover:bg-cyan-900/45 border border-cyan-500/30 hover:border-cyan-400/60 text-left flex items-center gap-3 transition-all cursor-pointer group"
                          >
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0 group-hover:scale-105 transition-transform">
                              <Upload className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-cyan-200 truncate">
                                Subir MP4 / MP3
                              </div>
                              <div className="text-[10px] text-cyan-300/80 truncate mt-0.5">
                                Video y Audio &bull; 0 Latencia
                              </div>
                            </div>
                          </button>
                        </div>

                        {/* Botón rápido para limpiar bandeja */}
                        {trackB && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleClearDeckB();
                              setIsSelectorOpenB(false);
                            }}
                            className="w-full py-2 px-3 rounded-xl bg-red-950/30 hover:bg-red-900/45 border border-red-500/30 text-red-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            <span>Quitar pista actual de Deck B</span>
                          </button>
                        )}

                        {/* Sección Pistas en Cola */}
                        <div className="space-y-2 pt-1 border-t border-zinc-800/80">
                          <div className="flex items-center justify-between px-0.5">
                            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                              Pistas en Cola
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] font-mono font-bold text-zinc-300">
                              {queue.length}
                            </span>
                          </div>

                          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                            {queue.length === 0 ? (
                              <div className="py-5 px-4 rounded-2xl bg-zinc-900/50 border border-dashed border-zinc-800 text-center space-y-1">
                                <p className="text-xs font-semibold text-zinc-400">
                                  No hay temas en cola
                                </p>
                                <p className="text-[10px] text-zinc-500">
                                  Busca arriba en YouTube o elige desde tu Biblioteca Musical
                                </p>
                              </div>
                            ) : (
                              queue.map((entry, idx) => (
                                <button
                                  key={entry.id}
                                  onClick={() => {
                                    loadTrackIntoDeckB(entry.songRequest, entry.id, entry.youtubeVideoId, true);
                                    setIsSelectorOpenB(false);
                                  }}
                                  className="w-full text-left p-2.5 rounded-2xl bg-zinc-900/60 hover:bg-cyan-950/50 transition-all flex items-center justify-between gap-2.5 border border-zinc-800/70 hover:border-cyan-500/50 text-xs cursor-pointer group"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-mono font-black text-cyan-300 flex items-center justify-center shrink-0">
                                      {idx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="font-bold text-white truncate">
                                        {entry.songRequest.song?.title || entry.songRequest.customTitle}
                                      </div>
                                      <div className="text-[10px] text-zinc-400 truncate">
                                        {entry.songRequest.table.label} &bull;{" "}
                                        {entry.songRequest.song?.bpm ? `${entry.songRequest.song.bpm} BPM` : "126 BPM"}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="px-2.5 py-1 rounded-lg bg-cyan-600/20 group-hover:bg-cyan-600 text-cyan-300 group-hover:text-white text-[10px] font-black shrink-0 transition-colors">
                                    Cargar
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Información del Track B compacta */}
          <div className="min-h-[42px] flex flex-col justify-center">
            {trackB ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-black text-white truncate">
                    {trackB.song?.title || trackB.customTitle}
                  </h3>
                  <p className="text-[11px] font-semibold text-cyan-300 truncate">
                    {trackB.song?.artist?.name || trackB.customArtist}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-0.5 text-[9.5px] font-mono text-zinc-400 shrink-0">
                  <span className="px-1.5 py-0.2 rounded bg-zinc-950 text-amber-400 border border-zinc-800 font-bold">
                    {trackB.song?.key || "9A/Em"}
                  </span>
                  <span className="text-cyan-400 font-bold">
                    {formatTime(trackBDuration)} &bull; {formatRemaining(playbackSecondsB, trackBDuration)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-2 px-3 rounded-xl bg-zinc-950/60 border border-dashed border-cyan-900/40 text-center text-zinc-400 text-xs">
                <span className="font-bold text-zinc-300">Bandeja B vacía</span>{" "}
                <span className="text-[10px] text-zinc-500">&bull; Toca &quot;Cargar Pista&quot;</span>
              </div>
            )}
          </div>

          {/* COCKPIT SIMÉTRICO LADO A LADO: Pitch + Plato de Vinilo + Monitor Video YouTube */}
          <div className="grid grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] gap-2.5 items-center w-full">
            {/* Fila 1: Pitch Fader & Platter / Jogwheel Deck B compactos */}
            <div className="flex items-center justify-center sm:justify-start gap-1.5 py-0.5 shrink-0 order-2 sm:order-1 notranslate" translate="no">
              {/* Contenedor Pitch Fader y Botones Subir/Bajar Tiempo Deck B */}
              <div className="flex items-center gap-1 shrink-0 notranslate" translate="no">
                {/* Pitch / Tempo Fader Vertical Deck B (2-Toques Seguridad) */}
                <div className="flex flex-col items-center justify-between h-28 sm:h-32 w-14 sm:w-16 bg-zinc-950/80 p-1 rounded-xl border border-zinc-800 touch-pan-y select-none relative">
                  {/* Indicador de Valor y Bloqueo / Desbloqueo */}
                  <button
                    type="button"
                    onClick={() => {
                      if (isPitchActiveB) {
                        setIsPitchActiveB(false);
                        if (pitchTimerBRef.current) clearTimeout(pitchTimerBRef.current);
                      } else {
                        handleActivatePitchB();
                      }
                    }}
                    className={`flex items-center justify-center gap-0.5 px-1 py-0.5 rounded-full text-[8px] font-mono font-bold transition-all cursor-pointer ${
                      isPitchActiveB
                        ? "bg-cyan-950 border border-cyan-400 text-cyan-200 shadow-sm animate-pulse"
                        : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-300"
                    }`}
                    title={isPitchActiveB ? "Pitch activo (toca para bloquear)" : "1° toque: Toca para activar ajuste de tempo"}
                  >
                    {isPitchActiveB ? (
                      <>
                        <Unlock className="w-2.5 h-2.5 text-cyan-400 shrink-0" />
                        <span className="notranslate" translate="no">{pitchB >= 0 ? `+${pitchB.toFixed(1)}` : `${pitchB.toFixed(1)}`}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-2.5 h-2.5 text-zinc-500 shrink-0" />
                        <span className="notranslate" translate="no">{pitchB >= 0 ? `+${pitchB.toFixed(1)}` : `${pitchB.toFixed(1)}`}</span>
                      </>
                    )}
                  </button>

                  {/* Slider con Overlay protector para el 1er toque */}
                  <div className="relative flex items-center justify-center my-auto w-14 h-16 touch-pan-y">
                    {!isPitchActiveB && (
                      <div
                        onClick={handleActivatePitchB}
                        className="absolute inset-0 z-10 cursor-pointer flex flex-col items-center justify-center rounded-lg bg-zinc-950/75 border border-dashed border-cyan-500/40 hover:border-cyan-400 transition-all touch-pan-y select-none group"
                        title="1er toque: Toca para activar y mover el tempo"
                      >
                        <Lock className="w-3 h-3 text-cyan-400 group-hover:scale-110 transition-transform" />
                        <span className="text-[7px] font-mono text-zinc-400 group-hover:text-cyan-300 mt-0.5 text-center font-bold leading-none notranslate" translate="no">
                          TEMPO
                        </span>
                      </div>
                    )}

                    <input
                      type="range"
                      min={-8}
                      max={8}
                      step={0.1}
                      disabled={!isPitchActiveB}
                      value={pitchB}
                      onChange={(e) => {
                        setPitchB(Number(e.target.value));
                        setIsSyncedB(false);
                        resetPitchTimerB();
                      }}
                      onPointerDown={resetPitchTimerB}
                      className={`h-16 -rotate-90 w-16 accent-cyan-400 appearance-none bg-zinc-800 rounded-lg transition-all ${
                        isPitchActiveB
                          ? "cursor-pointer ring-1 ring-cyan-500/50 shadow-sm shadow-cyan-500/20"
                          : "opacity-40 pointer-events-none cursor-not-allowed"
                      }`}
                    />
                  </div>

                  {/* Botón RESET con confirmación en 2 toques */}
                  <button
                    type="button"
                    onClick={handleResetPitchB}
                    className={`text-[7.5px] font-mono transition-all rounded px-1.5 py-0.5 cursor-pointer font-bold select-none notranslate ${
                      resetSuccessPitchB
                        ? "bg-emerald-500 text-black font-black shadow-md scale-105"
                        : resetArmedPitchB
                        ? "bg-amber-400 text-black font-black animate-pulse shadow-[0_0_10px_rgba(251,191,36,0.6)] scale-105"
                        : "text-cyan-300 hover:text-white bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-800/60 hover:border-cyan-500"
                    }`}
                    translate="no"
                    title={
                      resetArmedPitchB
                        ? "2° toque: Toca para resetear Pitch a 0%"
                        : "1° toque: Toca para activar reseteo a 0%"
                    }
                  >
                    {resetSuccessPitchB ? "✓ 0%" : resetArmedPitchB ? "OK?" : "RESET"}
                  </button>
                </div>

                {/* Botones 2-Toques Subir / Bajar Tiempo Deck B */}
                <div className="flex flex-col justify-between h-28 sm:h-32 py-0.5 gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handlePitchUpB}
                    className={`w-7 sm:w-8 h-[47%] rounded-lg transition-all flex flex-col items-center justify-center p-0.5 cursor-pointer select-none active:scale-95 border ${
                      pitchUpSuccessB
                        ? "bg-emerald-500 text-black border-emerald-400 font-black shadow-md scale-105"
                        : pitchUpArmedB
                        ? "bg-amber-400 text-black border-amber-300 font-black animate-pulse shadow-[0_0_12px_rgba(251,191,36,0.7)] scale-105"
                        : "bg-zinc-900/90 hover:bg-cyan-950/70 border-zinc-800 hover:border-cyan-500/50 text-cyan-300 hover:text-white"
                    }`}
                  >
                    <ChevronUp className="w-3 h-3 shrink-0" />
                    <span className="text-[7px] font-mono font-black leading-none mt-0.5 notranslate" translate="no">
                      {pitchUpSuccessB ? "✓" : pitchUpArmedB ? "OK" : "+0.5"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePitchDownB}
                    className={`w-7 sm:w-8 h-[47%] rounded-lg transition-all flex flex-col items-center justify-center p-0.5 cursor-pointer select-none active:scale-95 border ${
                      pitchDownSuccessB
                        ? "bg-emerald-500 text-black border-emerald-400 font-black shadow-md scale-105"
                        : pitchDownArmedB
                        ? "bg-amber-400 text-black border-amber-300 font-black animate-pulse shadow-[0_0_12px_rgba(251,191,36,0.7)] scale-105"
                        : "bg-zinc-900/90 hover:bg-cyan-950/70 border-zinc-800 hover:border-cyan-500/50 text-cyan-300 hover:text-white"
                    }`}
                  >
                    <ChevronDown className="w-3 h-3 shrink-0" />
                    <span className="text-[7px] font-mono font-black leading-none mt-0.5 notranslate" translate="no">
                      {pitchDownSuccessB ? "✓" : pitchDownArmedB ? "OK" : "-0.5"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Jogwheel Giratorio Deck B con soporte Drag & Drop */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingB(true);
                }}
                onDragLeave={() => setIsDraggingB(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingB(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleLoadLocalFileB(file);
                }}
                className="relative shrink-0 flex items-center justify-center"
              >
                <div
                  ref={platterRefB}
                  onPointerDown={handlePlatterPointerDownB}
                  onPointerMove={handlePlatterPointerMoveB}
                  onPointerUp={handlePlatterPointerUpB}
                  onPointerCancel={handlePlatterPointerUpB}
                  className={`w-24 h-24 xl:w-28 xl:h-28 rounded-full bg-gradient-to-tr from-zinc-950 via-zinc-900 to-zinc-950 border-4 ${
                    isDraggingB
                      ? "border-cyan-400 scale-105"
                      : vinylActionB === "SPINBACK"
                      ? "border-pink-500 shadow-[0_0_30px_rgba(236,72,153,0.5)] scale-102"
                      : vinylActionB === "REWIND"
                      ? "border-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.5)]"
                      : vinylActionB === "FORWARD"
                      ? "border-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.5)]"
                      : vinylActionB === "SCRATCH"
                      ? "border-cyan-300 shadow-[0_0_25px_rgba(34,211,238,0.6)]"
                      : "border-zinc-800"
                  } shadow-[0_0_20px_rgba(6,182,212,0.2)] flex items-center justify-center relative cursor-grab active:cursor-grabbing select-none transition-colors`}
                  title="Plato de Vinilo Deck B - Arrastra para scratch o retroceder como un disco real"
                >
                  <div className="absolute inset-1.5 rounded-full border border-zinc-800/80 pointer-events-none" />
                  <div className="absolute inset-3 rounded-full border border-zinc-700/40 pointer-events-none" />
                  <div className="absolute inset-5 rounded-full border border-zinc-800/60 pointer-events-none" />

                  <div className="absolute top-1 left-1/2 -translate-x-1/2 w-1.5 h-4 rounded-full bg-gradient-to-b from-white via-cyan-200 to-transparent shadow-[0_0_8px_rgba(255,255,255,0.9)] pointer-events-none z-10" />

                  <div className="w-16 h-16 xl:w-20 xl:h-20 rounded-full border border-zinc-800 flex items-center justify-center pointer-events-none">
                    <div
                      data-spindle="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePlayB();
                      }}
                      className="w-10 h-10 xl:w-12 xl:h-12 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-600 border-2 border-white flex flex-col items-center justify-center text-white shadow-lg pointer-events-auto cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                      title="Click en centro: Play / Pausa"
                    >
                      {vinylActionB === "REWIND" ? (
                        <div className="flex flex-col items-center animate-pulse notranslate" translate="no">
                          <RotateCcw className="w-3 h-3 text-amber-300" />
                          <span className="text-[6px] font-black text-amber-200 notranslate" translate="no">REWIND</span>
                        </div>
                      ) : vinylActionB === "FORWARD" ? (
                        <div className="flex flex-col items-center animate-pulse notranslate" translate="no">
                          <RotateCw className="w-3 h-3 text-cyan-200" />
                          <span className="text-[6px] font-black text-cyan-100 notranslate" translate="no">PUSH</span>
                        </div>
                      ) : vinylActionB === "SPINBACK" ? (
                        <div className="flex flex-col items-center animate-spin notranslate" translate="no">
                          <Disc3 className="w-3 h-3 text-pink-300" />
                          <span className="text-[6px] font-black text-pink-200 notranslate" translate="no">SPIN</span>
                        </div>
                      ) : vinylActionB === "SCRATCH" ? (
                        <div className="flex flex-col items-center notranslate" translate="no">
                          <Disc className="w-3 h-3 text-cyan-200 animate-spin [animation-duration:1s]" />
                          <span className="text-[6px] font-black text-cyan-100 notranslate" translate="no">SCRATCH</span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center notranslate pointer-events-none select-none" translate="no">
                          <span className="text-[9.5px] font-black leading-tight notranslate" translate="no">{effectiveBpmB}</span>
                          <span className="text-[6.5px] font-bold opacity-80 uppercase notranslate" translate="no">BPM</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Monitor de Video & Audio YouTube Deck B (Memoized & Totalmente Aislado) */}
            <div className="min-w-0 w-full order-1 sm:order-2">
              <DeckPlayer
                key="deck-player-deck-b"
                deckId="B"
                videoId={videoIdB}
                isPlaying={isPlayingB}
                effectiveVol={effectiveVolB}
                pitch={pitchB}
                isLoading={isLoadingVideoB}
                isEjected={isEjectedB}
                deckMode={deckModeB}
                localFileName={localAudioNameB}
                iframeRef={iframeRefB}
                mediaRef={audioRefB}
                isVideo={isVideoB}
                onTimeUpdate={() => {
                  if (audioRefB.current && deckModeB === "native") {
                    setPlaybackSecondsB(Math.floor(audioRefB.current.currentTime));
                  }
                }}
                onEnded={() => {
                  if (isPlayingBRef.current || isPlayingB) {
                    handleDeckBEndedRef.current?.();
                  }
                }}
                onClearVideo={handleClearVideoOnlyB}
              />
            </div>
          </div>

          {/* Switch Compacto de Controles Deck B: EQ & Volumen vs Hot Cues / Loops / Nudge */}
          <div className="space-y-2 notranslate" translate="no">
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-zinc-950 border border-zinc-800/90">
              <button
                type="button"
                onClick={() => setDeckControlTabB("MIX")}
                className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  deckControlTabB === "MIX"
                    ? "bg-cyan-600/30 text-cyan-200 border border-cyan-500/50 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Sliders className="w-3 h-3" />
                <span>EQ & Volumen</span>
              </button>
              <button
                type="button"
                onClick={() => setDeckControlTabB("PADS")}
                className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  deckControlTabB === "PADS"
                    ? "bg-cyan-600/30 text-cyan-200 border border-cyan-500/50 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Cues · Loop · Nudge</span>
              </button>
            </div>

            {deckControlTabB === "PADS" ? (
              <div className="p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/80 space-y-2">
                <div className="grid grid-cols-3 gap-1 w-full">
                  <button
                    onMouseDown={() => startContinuousNudge("B", -1)}
                    onMouseUp={() => stopContinuousNudge("B")}
                    onMouseLeave={() => stopContinuousNudge("B")}
                    onTouchStart={() => startContinuousNudge("B", -1)}
                    onTouchEnd={() => stopContinuousNudge("B")}
                    onClick={() => handleNudge("B", -1)}
                    className="px-1.5 py-1.5 rounded-lg bg-zinc-900/90 hover:bg-cyan-950/50 border border-zinc-800 text-[10px] font-black text-zinc-300 hover:text-cyan-300 transition-all cursor-pointer flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3 text-cyan-400 shrink-0" />
                    <span>&laquo; NUDGE</span>
                  </button>
                  <button
                    onClick={() => handleSpinback("B")}
                    className="px-1.5 py-1.5 rounded-lg bg-gradient-to-r from-red-600/20 via-cyan-600/30 to-pink-600/20 border border-cyan-500/40 text-[10px] font-black text-white transition-all cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Disc3 className="w-3 h-3 text-pink-400 shrink-0" />
                    <span>SPINBACK</span>
                  </button>
                  <button
                    onMouseDown={() => startContinuousNudge("B", 1)}
                    onMouseUp={() => stopContinuousNudge("B")}
                    onMouseLeave={() => stopContinuousNudge("B")}
                    onTouchStart={() => startContinuousNudge("B", 1)}
                    onTouchEnd={() => stopContinuousNudge("B")}
                    onClick={() => handleNudge("B", 1)}
                    className="px-1.5 py-1.5 rounded-lg bg-zinc-900/90 hover:bg-cyan-950/50 border border-zinc-800 text-[10px] font-black text-zinc-300 hover:text-cyan-300 transition-all cursor-pointer flex items-center justify-center gap-1"
                  >
                    <span>NUDGE &raquo;</span>
                    <RotateCw className="w-3 h-3 text-cyan-400 shrink-0" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10px] font-bold text-zinc-400">
                  <span>HOT CUES</span>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4].map((c) => (
                      <button
                        key={c}
                        onClick={() => handleHotCue("B", c)}
                        className="w-7 h-6 rounded bg-zinc-900 hover:bg-cyan-600 hover:text-white text-cyan-300 font-black border border-zinc-800 text-[10px] transition-colors cursor-pointer"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] font-bold text-zinc-400">
                  <span>AUTO LOOP</span>
                  <div className="flex gap-1.5">
                    {[1, 2, 4, 8].map((beats) => (
                      <button
                        key={beats}
                        onClick={() => handleToggleLoop("B", beats)}
                        className={`px-1.5 h-6 rounded font-black border text-[9px] transition-colors cursor-pointer ${
                          activeLoopB === beats
                            ? "bg-amber-400 text-black border-amber-300"
                            : "bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border-zinc-800"
                        }`}
                      >
                        {beats}B
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Channel Strip: EQ 3-Band, Gain & Fader */
              <div className="p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/80 space-y-2">
                <div className="flex items-center justify-between gap-2 text-center text-[10px] font-bold text-zinc-400">
                  <div className="flex-1">
                    <span>HI</span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={eqHiB}
                      onChange={(e) => setEqHiB(Number(e.target.value))}
                      className="w-full accent-cyan-400 h-1 bg-zinc-800 rounded"
                    />
                  </div>
                  <div className="flex-1">
                    <span>MID</span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={eqMidB}
                      onChange={(e) => setEqMidB(Number(e.target.value))}
                      className="w-full accent-cyan-400 h-1 bg-zinc-800 rounded"
                    />
                  </div>
                  <div className="flex-1">
                    <span>LOW</span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={bassKillB ? -50 : eqLowB}
                      onChange={(e) => setEqLowB(Number(e.target.value))}
                      disabled={bassKillB}
                      className="w-full accent-cyan-400 h-1 bg-zinc-800 rounded"
                    />
                  </div>
                  <button
                    onClick={() => setBassKillB(!bassKillB)}
                    className={`px-2 py-1 rounded text-[9px] font-black border transition-all cursor-pointer shrink-0 ${
                      bassKillB
                        ? "bg-red-600 text-white border-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white"
                    }`}
                    title="Kill Bass / Matar Graves en Deck B"
                  >
                    BASS KILL
                  </button>
                </div>

                {/* Control de Volumen Deck B */}
                <div className="pt-1.5 border-t border-zinc-800/80 space-y-1">
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-1.5">
                      {channelVolB === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : channelVolB < 50 ? (
                        <Volume1 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      )}
                      <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                        VOL DECK B
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-zinc-900 border border-cyan-900/60 text-cyan-200 min-w-[40px] text-center">
                        {channelVolB}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setChannelVolB((v) => (v === 0 ? 100 : 0))}
                        className={`h-5 px-2 rounded text-[8.5px] font-black border transition-all cursor-pointer select-none shrink-0 ${
                          channelVolB === 0
                            ? "bg-red-600 text-white border-red-500 animate-pulse"
                            : "bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border-zinc-800"
                        }`}
                      >
                        {channelVolB === 0 ? "MUTED" : "MUTE"}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full">
                    <button
                      type="button"
                      onClick={() => setChannelVolB((v) => Math.max(0, v - 5))}
                      className="h-6 px-2 rounded-lg bg-zinc-900 hover:bg-cyan-950/80 text-zinc-300 border border-zinc-800 flex items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      <Minus className="w-3 h-3 text-cyan-400" />
                      <span>-5%</span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={channelVolB}
                      onChange={(e) => setChannelVolB(Number(e.target.value))}
                      className="flex-1 min-w-0 accent-cyan-500 h-2 bg-zinc-800 rounded-lg cursor-pointer w-full"
                    />
                    <button
                      type="button"
                      onClick={() => setChannelVolB((v) => Math.min(100, v + 5))}
                      className="h-6 px-2 rounded-lg bg-zinc-900 hover:bg-cyan-950/80 text-zinc-300 border border-zinc-800 flex items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3 text-cyan-400" />
                      <span>+5%</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Controles de Transporte: PLAY, CUE, SYNC */}
          <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-zinc-800 notranslate" translate="no">
            <button
              onClick={() => handleCue("B")}
              disabled={!trackB}
              className="py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-400 text-xs font-black transition-colors cursor-pointer shadow-sm active:scale-95 disabled:opacity-40 notranslate"
              translate="no"
            >
              CUE
            </button>
            <button
              onClick={togglePlayB}
              disabled={!trackB}
              title={isPlayingB ? "Pausar Bandeja B" : "Reproducir Bandeja B"}
              className={`py-2 rounded-xl text-white text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md active:scale-95 disabled:opacity-40 notranslate ${
                isPlayingB
                  ? "bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 shadow-cyan-600/30"
                  : trackB
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/40 ring-1 ring-emerald-400/50 animate-pulse"
                  : "bg-zinc-800 hover:bg-zinc-700 text-zinc-400"
              }`}
              translate="no"
            >
              {isPlayingB ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span className="notranslate" translate="no">
                {isPlayingB ? "PAUSA" : "PLAY"}
              </span>
            </button>
            <button
              onClick={handleSyncDeckB}
              disabled={!trackA || !trackB}
              className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-sm active:scale-95 border disabled:opacity-40 notranslate ${
                isSyncedB
                  ? "bg-emerald-600 text-white border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.5)]"
                  : "bg-zinc-900 hover:bg-emerald-950 border-zinc-700 hover:border-emerald-600 text-emerald-400"
              }`}
              translate="no"
              title="Sincronizar BPM de Deck B con Deck A"
            >
              SYNC
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. PANEL SPLIT-SCREEN: BIBLIOTECA MUSICAL EN VIVO (ESTILO VIRTUALDJ)      */}
      {/* ========================================================================= */}
      {isLibraryOpen && libraryViewMode === "split" && (
        <section id="dj-library-section" className="rounded-3xl border border-amber-500/40 bg-zinc-950/95 backdrop-blur-md p-4 sm:p-5 shadow-2xl transition-all animate-in fade-in duration-200 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-zinc-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                <ListMusic className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    BIBLIOTECA MUSICAL • CABINA INTEGRADA
                  </h3>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    EN VIVO SIN PAUSAS
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Navega playlists, géneros y karaoke. Carga temas en cualquiera de las bandejas sin detener la música al aire.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLibraryViewMode("drawer")}
                className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Cambiar a pantalla completa flotante"
              >
                <Maximize2 className="w-3.5 h-3.5 text-purple-400" />
                <span>Modo Flotante</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLibraryOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-zinc-900/90 hover:bg-red-950/60 text-zinc-300 hover:text-red-200 border border-red-500/30 hover:border-red-500/60 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer group shadow-sm active:scale-95"
                title="Cerrar biblioteca (Atajo: Esc o B)"
              >
                <X className="w-3.5 h-3.5 text-red-400 group-hover:rotate-90 transition-transform" />
                <span>Cerrar</span>
                <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-red-500/30 text-[9px] font-mono font-bold text-red-300">
                  ESC
                </kbd>
              </button>
            </div>
          </div>

          <div className="max-h-[620px] overflow-y-auto pr-1">
            <MusicLibraryView
              isEmbedded={true}
              onLoadDeckA={handleLoadSongFromLibraryA}
              onLoadDeckB={handleLoadSongFromLibraryB}
              onClose={() => setIsLibraryOpen(false)}
              targetDeckHint={libraryTargetDeckHint}
              compactHeader={true}
            />
          </div>
        </section>
      )}

      {/* Ancla de Audio Silencioso de Fondo (Garantiza que iOS y Android no suspendan la pestaña al salir a WhatsApp) */}
      <audio
        ref={silentAudioRef}
        src="data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA"
        loop
        playsInline
        className="hidden"
      />

      {/* Selectores de archivo ocultos para carga de MP4 / MP3 / WAV local */}
      <input
        type="file"
        ref={fileInputRefA}
        accept="audio/*,video/mp4,video/*,.mp4,.webm,.m4v,.mov,.mp3,.wav,.ogg"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLoadLocalFileA(file);
          e.target.value = "";
        }}
      />
      <input
        type="file"
        ref={fileInputRefB}
        accept="audio/*,video/mp4,video/*,.mp4,.webm,.m4v,.mov,.mp3,.wav,.ogg"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleLoadLocalFileB(file);
          e.target.value = "";
        }}
      />

      {/* ========================================================================= */}
      {/* 5. MODAL / DRAWER FLOTANTE DE BIBLIOTECA CON MINI-HUD DE CABINA EN VIVO   */}
      {/* ========================================================================= */}
      {isLibraryOpen && libraryViewMode === "drawer" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col p-2 sm:p-4 animate-in fade-in duration-200"
        >
          {/* LIVE MINI-DJ HUD BAR (Mantén el control visual total mientras buscas pistas) */}
          <div className="rounded-2xl bg-zinc-950/95 border border-zinc-800 shadow-2xl p-3 mb-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
            {/* DECK A MINI MONITOR */}
            <div className="flex items-center gap-2 sm:gap-3 bg-zinc-900/90 border border-purple-900/40 rounded-xl px-3 py-1.5 flex-1 min-w-[200px]">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                <span className="text-[11px] font-black text-purple-400 uppercase tracking-wider">
                  DECK A
                </span>
                <span
                  className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
                    isPlayingA
                      ? currentOnAirDeck === "A"
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-black"
                        : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {isPlayingA ? (currentOnAirDeck === "A" ? "▶ AL AIRE" : "▶ EN MEZCLA") : "⏸ PAUSA"}
                </span>
              </div>
              <div className="truncate text-xs text-white font-medium flex-1">
                {trackA ? (
                  <span>
                    <strong className="text-purple-300">{trackA.customTitle || trackA.song?.title || "Pista A"}</strong>
                    {" - "}
                    <span className="text-zinc-400">{trackA.customArtist || trackA.song?.artist?.name || "Artista"}</span>
                  </span>
                ) : (
                  <span className="text-zinc-500 italic">Bandeja A vacía</span>
                )}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 shrink-0">
                {formatTime(playbackSecondsA)} / {formatTime(trackADuration)}
              </div>
            </div>

            {/* CENTRO: MASTER STATUS & MODE SWITCH */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300">
                <Headphones className="w-3.5 h-3.5 text-amber-400" />
                <span>CROSSFADER:</span>
                <strong className="text-amber-400">
                  {crossfaderValue === 0 ? "CENTRO" : crossfaderValue < 0 ? `A ${Math.abs(crossfaderValue)}%` : `B ${crossfaderValue}%`}
                </strong>
              </div>

              <button
                type="button"
                onClick={() => setLibraryViewMode("split")}
                className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Cambiar a modo Split-Screen bajo las bandejas"
              >
                <Columns className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">Panel Dividido</span>
              </button>

              <button
                type="button"
                onClick={() => setIsLibraryOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-red-950/80 via-zinc-900 to-zinc-900 hover:from-red-900/90 hover:to-red-950 text-red-200 hover:text-white border border-red-500/50 hover:border-red-400 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-red-950/40 group active:scale-95"
                title="Cerrar biblioteca y volver a la cabina completa (Atajo: Esc o B)"
              >
                <X className="w-3.5 h-3.5 text-red-400 group-hover:rotate-90 transition-transform" />
                <span className="font-extrabold tracking-wide">Cerrar</span>
                <kbd className="px-1.5 py-0.5 rounded bg-black/70 border border-red-500/40 text-[9px] font-mono font-bold text-red-300 shadow-inner">
                  ESC
                </kbd>
              </button>
            </div>

            {/* DECK B MINI MONITOR */}
            <div className="flex items-center gap-2 sm:gap-3 bg-zinc-900/90 border border-cyan-900/40 rounded-xl px-3 py-1.5 flex-1 min-w-[200px]">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                <span className="text-[11px] font-black text-cyan-400 uppercase tracking-wider">
                  DECK B
                </span>
                <span
                  className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
                    isPlayingB
                      ? currentOnAirDeck === "B"
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-black"
                        : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {isPlayingB ? (currentOnAirDeck === "B" ? "▶ AL AIRE" : "▶ EN MEZCLA") : "⏸ PAUSA"}
                </span>
              </div>
              <div className="truncate text-xs text-white font-medium flex-1">
                {trackB ? (
                  <span>
                    <strong className="text-cyan-300">{trackB.customTitle || trackB.song?.title || "Pista B"}</strong>
                    {" - "}
                    <span className="text-zinc-400">{trackB.customArtist || trackB.song?.artist?.name || "Artista"}</span>
                  </span>
                ) : (
                  <span className="text-zinc-500 italic">Bandeja B vacía</span>
                )}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 shrink-0">
                {formatTime(playbackSecondsB)} / {formatTime(trackBDuration)}
              </div>
            </div>
          </div>

          {/* CUERPO PRINCIPAL DE LA BIBLIOTECA */}
          <div className="flex-1 overflow-y-auto rounded-2xl bg-zinc-950/80 border border-zinc-800/80 p-3 sm:p-4 shadow-inner">
            <MusicLibraryView
              isEmbedded={true}
              onLoadDeckA={handleLoadSongFromLibraryA}
              onLoadDeckB={handleLoadSongFromLibraryB}
              onClose={() => setIsLibraryOpen(false)}
              targetDeckHint={libraryTargetDeckHint}
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5.5. MODAL INTERACTIVO: BANDEJA DE PEDIDOS & COLA EN VIVO (CABINA FIJADA)  */}
      {/* ========================================================================= */}
      {isOrdersQueueOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col p-2 sm:p-4 animate-in fade-in duration-200 select-none"
        >
          {/* LIVE MINI-DJ HUD BAR (Mantén el control visual del audio en vivo) */}
          <div className="rounded-2xl bg-zinc-950/95 border border-zinc-800 shadow-2xl p-2.5 sm:p-3 mb-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            {/* MINI STATUS CABINA */}
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    PEDIDOS & COLA DE REPRODUCCIÓN
                  </h3>
                  {pendingRequests.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black flex items-center gap-1 animate-pulse">
                      <Flame className="w-3 h-3 fill-current" />
                      {pendingRequests.length} PENDIENTES
                    </span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-bold font-mono">
                    {queue.length} EN COLA
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Revisa solicitudes de mesas y administra la cola en tiempo real sin salir de la cabina fijada.
                </p>
              </div>
            </div>

            {/* MONITOR MINI BANDEJA A Y B */}
            <div className="hidden lg:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-zinc-900/80 border border-zinc-800 text-xs">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${isPlayingA ? "bg-purple-400 animate-pulse" : "bg-zinc-600"}`} />
                <span className="font-bold text-purple-300">Deck A:</span>
                <span className="text-zinc-300 max-w-[140px] truncate">{deckTrackA?.song?.title || deckTrackA?.customTitle || localAudioNameA || "Vacía"}</span>
              </div>
              <div className="h-4 w-px bg-zinc-700" />
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${isPlayingB ? "bg-cyan-400 animate-pulse" : "bg-zinc-600"}`} />
                <span className="font-bold text-cyan-300">Deck B:</span>
                <span className="text-zinc-300 max-w-[140px] truncate">{deckTrackB?.song?.title || deckTrackB?.customTitle || localAudioNameB || "Vacía"}</span>
              </div>
            </div>

            {/* BOTÓN CERRAR ESC */}
            <button
              type="button"
              onClick={() => setIsOrdersQueueOpen(false)}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-red-950/80 via-zinc-900 to-zinc-900 hover:from-red-900/90 hover:to-red-950 text-red-200 hover:text-white border border-red-500/50 hover:border-red-400 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-red-950/40 group active:scale-95"
              title="Cerrar y volver a la cabina (Atajo: Esc o Q)"
            >
              <X className="w-3.5 h-3.5 text-red-400 group-hover:rotate-90 transition-transform" />
              <span className="font-extrabold tracking-wide">Cerrar</span>
              <kbd className="px-1.5 py-0.5 rounded bg-black/70 border border-red-500/40 text-[9px] font-mono font-bold text-red-300 shadow-inner">
                ESC
              </kbd>
            </button>
          </div>

          {/* SELECTOR DE PESTAÑAS */}
          <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-zinc-800/80 shrink-0 flex-wrap">
            <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 flex-wrap">
              <button
                type="button"
                onClick={() => setOrdersQueueActiveTab("ALL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  ordersQueueActiveTab === "ALL"
                    ? "bg-purple-600 text-white shadow-md shadow-purple-600/30"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900"
                }`}
              >
                <span>⚡ Vista Dividida (Todo)</span>
              </button>
              <button
                type="button"
                onClick={() => setOrdersQueueActiveTab("REQUESTS")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  ordersQueueActiveTab === "REQUESTS"
                    ? "bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/30"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900"
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Solicitudes Entrantes ({pendingRequests.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setOrdersQueueActiveTab("QUEUE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  ordersQueueActiveTab === "QUEUE"
                    ? "bg-cyan-600 text-white shadow-md shadow-cyan-600/30"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900"
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span>Cola en Vivo ({queue.length})</span>
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400">
              <span className="text-[11px]">Atajo rápido:</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono font-bold text-zinc-300">Q</kbd>
              <span className="text-[11px]">para abrir/cerrar</span>
            </div>
          </div>

          {/* CUERPO PRINCIPAL CON SCROLL Y LISTAS */}
          <div className="flex-1 overflow-y-auto rounded-2xl bg-zinc-950/80 border border-zinc-800/80 p-3 sm:p-4 shadow-inner">
            <div className={`grid gap-4 ${
              ordersQueueActiveTab === "ALL"
                ? "grid-cols-1 lg:grid-cols-2"
                : "grid-cols-1"
            }`}>
              {/* COLUMNA 1: SOLICITUDES ENTRANTES */}
              {(ordersQueueActiveTab === "ALL" || ordersQueueActiveTab === "REQUESTS") && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
                        <Flame className="w-4 h-4" />
                      </div>
                      <h4 className="text-xs font-black text-white uppercase tracking-wider">
                        Solicitudes Entrantes ({pendingRequests.length})
                      </h4>
                    </div>
                    {pendingRequests.length > 0 && (
                      <span className="text-[10px] text-amber-300 font-semibold bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-500/40">
                        Requieren Moderación
                      </span>
                    )}
                  </div>

                  {pendingRequests.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800/60 flex flex-col items-center justify-center gap-2 text-zinc-400">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                      <p className="text-xs font-bold text-white">¡No hay solicitudes pendientes!</p>
                      <p className="text-[11px] text-zinc-500">
                        Cuando los clientes envíen canciones desde sus mesas, aparecerán aquí con alerta sonora y visual.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingRequests.map((req) => {
                        const title = req.song?.title || req.customTitle || "Canción";
                        const artist = req.song?.artist?.name || req.customArtist || "Artista";
                        const isLoading = orderActionLoadingId === req.id;
                        const hasFestejo = req.notes?.toLowerCase().includes("cumple") ||
                          req.notes?.toLowerCase().includes("aniversario") ||
                          req.notes?.includes("🎂") ||
                          req.notes?.includes("💍");

                        return (
                          <div
                            key={req.id}
                            className={`p-3 rounded-2xl border transition-all ${
                              hasFestejo
                                ? "bg-gradient-to-r from-fuchsia-950/60 via-zinc-900 to-zinc-950 border-fuchsia-500/50 shadow-lg shadow-fuchsia-950/30"
                                : "bg-zinc-900/90 border-zinc-800 hover:border-amber-500/40"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                  <span className="px-2 py-0.5 rounded-md bg-purple-600/30 text-purple-200 border border-purple-500/40 text-[10px] font-black">
                                    {req.table?.label || "Mesa"}
                                  </span>
                                  {req.guestSession?.guestName && (
                                    <span className="text-[11px] font-bold text-zinc-300">
                                      👤 {req.guestSession.guestName}
                                    </span>
                                  )}
                                  {hasFestejo && (
                                    <span className="px-2 py-0.5 rounded-md bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 text-[10px] font-bold flex items-center gap-1 animate-pulse">
                                      🎂 Festejo Especial
                                    </span>
                                  )}
                                </div>
                                <h5 className="text-xs font-black text-white truncate">{title}</h5>
                                <p className="text-[11px] text-zinc-400 truncate">{artist}</p>
                                {req.notes && (
                                  <p className="text-[10px] text-amber-300/90 mt-1 italic line-clamp-2 bg-black/40 p-1.5 rounded-lg border border-zinc-800">
                                    &ldquo;{req.notes}&rdquo;
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Botones de acción directa para el DJ */}
                            <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-zinc-800/80 flex-wrap">
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalAcceptRequest(req.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                              >
                                {isLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                                <span>Aceptar a Cola</span>
                              </button>

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalLoadRequestToDeck(req, "A")}
                                className="px-2 py-1 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border border-purple-500/40 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                                title="Cargar inmediatamente en Bandeja A"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Deck A</span>
                              </button>

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalLoadRequestToDeck(req, "B")}
                                className="px-2 py-1 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-200 border border-cyan-500/40 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                                title="Cargar inmediatamente en Bandeja B"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Deck B</span>
                              </button>

                              {onCallSinger && (
                                <button
                                  type="button"
                                  onClick={() => onCallSinger(req)}
                                  className="px-2 py-1 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 border border-yellow-500/40 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                                  title="Llamar al cantante a la pantalla TV"
                                >
                                  <span>📣 Llamar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalRejectRequest(req.id)}
                                className="ml-auto px-2 py-1 rounded-lg bg-zinc-800 hover:bg-red-950/80 text-zinc-400 hover:text-red-300 border border-zinc-700 text-[10px] font-bold transition-all cursor-pointer disabled:opacity-50"
                              >
                                <span>Rechazar</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* COLUMNA 2: COLA DE REPRODUCCIÓN */}
              {(ordersQueueActiveTab === "ALL" || ordersQueueActiveTab === "QUEUE") && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                        <Music className="w-4 h-4" />
                      </div>
                      <h4 className="text-xs font-black text-white uppercase tracking-wider">
                        Cola de Reproducción ({queue.length})
                      </h4>
                    </div>
                    {queue.length > 0 && (
                      <span className="text-[10px] text-cyan-300 font-semibold bg-cyan-950/60 px-2 py-0.5 rounded-full border border-cyan-500/40">
                        En Turno y Siguientes
                      </span>
                    )}
                  </div>

                  {queue.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800/60 flex flex-col items-center justify-center gap-2 text-zinc-400">
                      <Music className="w-8 h-8 text-zinc-500" />
                      <p className="text-xs font-bold text-white">La cola de reproducción está vacía</p>
                      <p className="text-[11px] text-zinc-500">
                        Acepta solicitudes entrantes o carga temas desde la Biblioteca Musical.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {queue.map((entry, idx) => {
                        const title = entry.songRequest?.song?.title || entry.songRequest?.customTitle || "Canción";
                        const artist = entry.songRequest?.song?.artist?.name || entry.songRequest?.customArtist || "Artista";
                        const tableLabel = entry.songRequest?.table?.label || "Mesa";
                        const singerName = entry.songRequest?.guestSession?.guestName;
                        const isFirst = idx === 0;
                        const isLoading = orderActionLoadingId === entry.id;

                        return (
                          <div
                            key={entry.id}
                            className={`p-3 rounded-2xl border transition-all ${
                              isFirst
                                ? "bg-gradient-to-r from-purple-950/70 via-zinc-900 to-cyan-950/70 border-purple-500/60 shadow-lg shadow-purple-950/40 ring-1 ring-purple-400/30"
                                : "bg-zinc-900/90 border-zinc-800 hover:border-zinc-700"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                                  isFirst
                                    ? "bg-purple-600 text-white shadow-md shadow-purple-600/40 animate-pulse"
                                    : "bg-zinc-800 text-zinc-400"
                                }`}>
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 text-[10px] font-bold">
                                      {tableLabel}
                                    </span>
                                    {singerName && (
                                      <span className="text-[10px] font-bold text-zinc-300">
                                        👤 {singerName}
                                      </span>
                                    )}
                                    {isFirst && (
                                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-black uppercase">
                                        Siguiente al Aire
                                      </span>
                                    )}
                                  </div>
                                  <h5 className="text-xs font-black text-white truncate mt-0.5">{title}</h5>
                                  <p className="text-[11px] text-zinc-400 truncate">{artist}</p>
                                </div>
                              </div>
                            </div>

                            {/* Acciones para cada tema en cola */}
                            <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-zinc-800/80 flex-wrap">
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalLoadQueueToDeck(entry, "A")}
                                className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer shadow-sm disabled:opacity-50"
                                title="Cargar pista en Bandeja A"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Cargar Deck A</span>
                              </button>

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalLoadQueueToDeck(entry, "B")}
                                className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer shadow-sm disabled:opacity-50"
                                title="Cargar pista en Bandeja B"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Cargar Deck B</span>
                              </button>

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalPlayQueue(entry.id)}
                                className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                                title="Lanzar reproducción inmediata"
                              >
                                <Zap className="w-2.5 h-2.5 fill-current" />
                                <span>Play Inmediato</span>
                              </button>

                              {onCallSinger && (
                                <button
                                  type="button"
                                  onClick={() => onCallSinger(entry)}
                                  className="px-2 py-1 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 border border-yellow-500/40 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                                  title="Llamar al cantante al escenario en TV"
                                >
                                  <span>📣 Llamar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleModalSkipQueue(entry.id)}
                                className="ml-auto px-2 py-1 rounded-lg bg-zinc-800 hover:bg-red-950/80 text-zinc-400 hover:text-red-300 border border-zinc-700 text-[10px] font-bold transition-all cursor-pointer disabled:opacity-50"
                                title="Quitar de la cola"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Quitar</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL INTERACTIVO DE CONFIRMACIÓN Y CATEGORÍA PARA GUARDAR EN BIBLIOTECA */}
      <SaveToLibraryModal
        isOpen={isSaveLibraryModalOpen}
        onClose={() => {
          setIsSaveLibraryModalOpen(false);
          setSaveLibraryTrackData(null);
        }}
        trackData={saveLibraryTrackData}
        onSuccess={handleSaveLibrarySuccess}
        showFeedback={showFeedback}
      />
    </div>
  );
}
