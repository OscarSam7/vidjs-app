"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Compass,
  QrCode,
  Headphones,
  Crown,
  Sparkles,
  Flame,
  Calendar,
  MapPin,
  Ticket,
  Trophy,
  Gift,
  Share2,
  Copy,
  Check,
  LogOut,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Info,
  Zap,
  Download,
  Users,
  ArrowRight,
  Building2,
  Clock,
  Store,
  Camera,
  Laptop,
  Star,
  ExternalLink,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  ListMusic,
} from "lucide-react";
import { CynkoLogo } from "@/components/ui/ZynkoLogo";
import { QRCodeImage } from "@/components/ui/QRCodeImage";
import PwaInstallButton from "@/components/pwa/PwaInstallButton";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { PromoteEventModal } from "@/components/client/PromoteEventModal";
import { PartyRsvpModal } from "@/components/client/PartyRsvpModal";

const VirtualDjConsole = dynamic(() => import("@/components/dj/VirtualDjConsole"), {
  ssr: false,
  loading: () => (
    <div className="p-10 rounded-2xl bg-zinc-900/70 border border-zinc-800 text-center text-xs text-zinc-400">
      Cargando Cabina DJ (Bandeja A &amp; B)...
    </div>
  ),
});

const DevicePairModal = dynamic(
  () => import("@/components/auth/DevicePairModal").then((mod) => mod.DevicePairModal),
  { ssr: false }
);
import { EditPromotedEventModal, type MyPromotedSubmission } from "@/components/client/EditPromotedEventModal";
import { PromotedEventFinancePanel } from "@/components/client/PromotedEventFinancePanel";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

interface ClientProfile {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  cynkoCode: string;
  referralCode: string;
  globalPoints: number;
  lifetimePoints: number;
  tier: "BRONCE" | "PLATA" | "ORO" | "BLACK";
  tierProgress: {
    current: string;
    next: string | null;
    remaining: number;
    progressPct: number;
  };
  referralCount: number;
  venueMemberships: Array<{
    id: string;
    points: number;
    visits: number;
    tenant: { id: string; name: string; slug: string; logoUrl?: string | null };
  }>;
  pointTransactions: Array<{
    id: string;
    points: number;
    type: string;
    description: string;
    createdAt: string;
    tenant?: { id: string; name: string } | null;
  }>;
  redemptions: Array<{
    id: string;
    code: string;
    pointsSpent: number;
    status: string;
    createdAt: string;
    reward: { id: string; title: string; category: string; pointsCost: number };
    tenant?: { id: string; name: string } | null;
  }>;
}

interface ExploreData {
  events: Array<{
    id: string;
    name: string;
    description?: string | null;
    code: string;
    status: string;
    startsAt: string;
    bannerUrl?: string | null;
    eventType: string;
    locationName?: string | null;
    address?: string | null;
    tenant: { id: string; name: string; slug: string; logoUrl?: string | null };
    pulseCount: number;
  }>;
  contests: Array<{
    id: string;
    name: string;
    description?: string | null;
    code: string;
    status: string;
    registrationFee: number;
    tenant: { id: string; name: string; slug: string };
  }>;
  flashDeals: Array<{
    id: string;
    title: string;
    subtitle?: string | null;
    discountLabel: string;
    minTier: string;
    expiresAt: string;
    tenant: { id: string; name: string; slug: string };
  }>;
  venues: Array<{
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    address?: string | null;
    googleReviewUrl?: string | null;
    avgRating?: number;
    reviewsCount?: number;
    hasLiveEvent: boolean;
    rewardsCount: number;
    reservationPackagesCount?: number;
    tablesCount?: number;
    reservationMode?: "BOTH" | "FREE_ONLY" | "PAID_ONLY" | "WALK_IN_ONLY";
    isPersonalParty?: boolean;
    allowCompanions?: boolean;
    partyVisibility?: "PUBLIC" | "PRIVATE";
    rsvpCount?: number;
    categories?: string[];
  }>;
  promotedEvents?: Array<{
    id: string;
    eventName: string;
    eventType: string;
    eventDate: string;
    locationName: string;
    city?: string | null;
    description?: string | null;
    bannerUrl?: string | null;
    ticketPriceLabel?: string | null;
    organizerName: string;
    organizerPhone: string;
    planCode: string;
    enableQrTickets?: boolean;
    ticketUnitPrice?: number;
  }>;
}

interface ClubRewardItem {
  id: string;
  title: string;
  description?: string | null;
  pointsCost: number;
  category: string;
  tenant?: { id: string; name: string; slug: string } | null;
}

const TIER_STYLES: Record<string, { badge: string; card: string; label: string }> = {
  BRONCE: {
    badge: "bg-amber-900/50 text-amber-300 border-amber-600/50",
    card: "from-amber-950/60 via-zinc-900 to-zinc-950 border-amber-700/40",
    label: "Bronce",
  },
  PLATA: {
    badge: "bg-slate-700/60 text-slate-200 border-slate-400/50",
    card: "from-slate-800/70 via-zinc-900 to-zinc-950 border-slate-400/40",
    label: "Plata",
  },
  ORO: {
    badge: "bg-yellow-500/20 text-yellow-300 border-yellow-400/60",
    card: "from-yellow-900/50 via-zinc-900 to-amber-950/50 border-yellow-400/50",
    label: "Oro VIP",
  },
  BLACK: {
    badge: "bg-fuchsia-600/25 text-fuchsia-200 border-fuchsia-400/70",
    card: "from-fuchsia-950/70 via-zinc-950 to-amber-950/40 border-fuchsia-400/60",
    label: "Black VIP",
  },
};

export default function ClientSuperApp() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as "explore" | "dj" | "club") || "explore";
  const urlRefCode = searchParams.get("ref") || "";

  const [activeTab, setActiveTab] = useState<"explore" | "dj" | "club">(
    ["explore", "dj", "club"].includes(initialTab) ? initialTab : "explore"
  );

  // Client Auth State
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [loadingClient, setLoadingClient] = useState(true);
  const [authMode, setAuthMode] = useState<"register" | "login" | "forgot">(
    urlRefCode ? "register" : "register"
  );
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authReferral, setAuthReferral] = useState(urlRefCode);
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [forgotStep, setForgotStep] = useState<"request" | "verify">("request");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetInfo, setResetInfo] = useState<string | null>(null);

  // Explore & Club Data
  const [exploreData, setExploreData] = useState<ExploreData | null>(null);
  const [loadingExplore, setLoadingExplore] = useState(true);
  const [exploreSearch, setExploreSearch] = useState("");
  const [exploreCategory, setExploreCategory] = useState<
    "ALL" | "LOCALES" | "RESERVAS" | "KARAOKE" | "DISCOTECAS" | "EVENTOS" | "CONCURSOS" | "OFERTAS" | "CUMPLES"
  >("ALL");
  const [rewards, setRewards] = useState<ClubRewardItem[]>([]);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  // DJ Personal Console State
  const [crossfaderValue, setCrossfaderValue] = useState(50);

  // UI Helpers
  const [copiedRef, setCopiedRef] = useState(false);
  const [isPairPcOpen, setIsPairPcOpen] = useState(false);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [pendingPromoteAfterAuth, setPendingPromoteAfterAuth] = useState(false);
  const [myPromotedEvents, setMyPromotedEvents] = useState<MyPromotedSubmission[]>([]);
  const [financePanelSub, setFinancePanelSub] = useState<MyPromotedSubmission | null>(null);
  const [loadingMyPromoted, setLoadingMyPromoted] = useState(false);
  const [editingPromoted, setEditingPromoted] = useState<MyPromotedSubmission | null>(null);
  const [rsvpVenue, setRsvpVenue] = useState<ExploreData["venues"][number] | null>(null);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const eventsCarouselRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const featuredSlides = useMemo(() => {
    const slides: Array<{
      id: string;
      kind: "CONTEST" | "PROMOTED" | "EVENT";
      badge: string;
      title: string;
      subtitle: string;
      venueLabel: string;
      dateLabel?: string;
      bannerUrl?: string | null;
      href: string;
      external?: boolean;
      ctaLabel: string;
      secondaryHref?: string;
      secondaryLabel?: string;
    }> = [];

    for (const c of exploreData?.contests || []) {
      slides.push({
        id: `contest-${c.id}`,
        kind: "CONTEST",
        badge: "CONCURSO EN VIVO · LOCAL CYNKO",
        title: c.name,
        subtitle: c.description || `Certamen oficial en ${c.tenant.name}. ¡Postúlate desde tu mesa o desde la app!`,
        venueLabel: c.tenant.name,
        dateLabel: c.registrationFee > 0 ? `Inscripción $${c.registrationFee.toLocaleString()}` : "Inscripción Gratuita",
        href: `/guest?venue=${encodeURIComponent(c.tenant.slug)}`,
        ctaLabel: "Ingresar al Local",
      });
    }

    for (const p of exploreData?.promotedEvents || []) {
      const cleanPhone = (p.organizerPhone || "").replace(/[^0-9]/g, "");
      const waMsg = encodeURIComponent(`Hola ${p.organizerName}, vi tu evento "${p.eventName}" en CYNKO y quiero información / entradas.`);
      const hasQrTicketing = Boolean(p.enableQrTickets);
      slides.push({
        id: `promo-${p.id}`,
        kind: "PROMOTED",
        badge: hasQrTicketing ? "EVENTO DESTACADO · ENTRADAS QR" : "EVENTO DESTACADO · PATROCINADO",
        title: p.eventName,
        subtitle: p.description || `${p.eventType} en ${p.locationName}${p.city ? `, ${p.city}` : ""}`,
        venueLabel: `${p.locationName}${p.ticketPriceLabel ? ` • ${p.ticketPriceLabel}` : ""}`,
        dateLabel: new Date(p.eventDate).toLocaleDateString("es-PY", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
        bannerUrl: p.bannerUrl,
        href: hasQrTicketing
          ? `/eventos/PROMO-${p.id}`
          : cleanPhone
          ? `https://wa.me/${cleanPhone}?text=${waMsg}`
          : "/eventos",
        external: !hasQrTicketing && Boolean(cleanPhone),
        ctaLabel: hasQrTicketing
          ? "Comprar Entradas QR"
          : cleanPhone
          ? "Entradas / WhatsApp"
          : "Ver Detalles",
      });
    }

    for (const ev of (exploreData?.events || []).slice(0, 6)) {
      const venueSlug = ev.tenant?.slug;
      const tenantName = ev.tenant?.name || "Local CYNKO";
      slides.push({
        id: `event-${ev.id}`,
        kind: "EVENT",
        badge: ev.status === "ACTIVE" ? "EVENTO EN VIVO · LOCAL CYNKO" : "EVENTO AGENDADO · LOCAL CYNKO",
        title: ev.name,
        subtitle: ev.description || `${ev.eventType} organizado por ${tenantName}`,
        venueLabel: ev.locationName || tenantName,
        dateLabel: new Date(ev.startsAt).toLocaleDateString("es-PY", {
          weekday: "short",
          day: "numeric",
          month: "short",
        }),
        bannerUrl: ev.bannerUrl,
        href: venueSlug ? `/guest?venue=${encodeURIComponent(venueSlug)}` : `/eventos/${ev.code}`,
        ctaLabel: venueSlug ? "Ingresar al Local" : "Ver Entradas",
        secondaryHref: venueSlug ? `/eventos/${ev.code}` : undefined,
        secondaryLabel: venueSlug ? "Ver Entradas" : undefined,
      });
    }

    return slides;
  }, [exploreData]);

  useEffect(() => {
    if (!client?.id) {
      setMyPromotedEvents([]);
      return;
    }
    let cancelled = false;
    setLoadingMyPromoted(true);
    fetch("/api/v1/client/promote-event/my", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.submissions)) {
          setMyPromotedEvents(json.submissions);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingMyPromoted(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client?.id]);

  const refreshMyPromotedEvents = useCallback(async () => {
    if (!client?.id) return;
    try {
      const res = await fetch("/api/v1/client/promote-event/my", { cache: "no-store" });
      const json = await res.json();
      if (json?.success && Array.isArray(json.submissions)) {
        setMyPromotedEvents(json.submissions);
      }
    } catch {}
  }, [client?.id]);

  // Exigir registro/inicio de sesión antes de publicar un evento
  const handleRequestPromoteEvent = useCallback(() => {
    if (client?.id) {
      setIsPromoteModalOpen(true);
      return;
    }
    setPendingPromoteAfterAuth(true);
    setAuthMode("register");
    setActiveTab("club");
    showToast(
      "info",
      "Regístrate o inicia sesión en CYNKO para publicar tu evento y controlar tus finanzas, cobros y entradas QR."
    );
  }, [client?.id]);

  // Al completar registro o login, abrir automáticamente el modal de publicación si venía de "+ Publicar Evento"
  useEffect(() => {
    if (client?.id && pendingPromoteAfterAuth) {
      setPendingPromoteAfterAuth(false);
      setIsPromoteModalOpen(true);
    }
  }, [client?.id, pendingPromoteAfterAuth]);

  useEffect(() => {
    if (featuredSlides.length <= 1) {
      setHeroSlideIdx(0);
      return;
    }
    if (heroSlideIdx >= featuredSlides.length) {
      setHeroSlideIdx(0);
    }
  }, [featuredSlides.length, heroSlideIdx]);

  useEffect(() => {
    if (heroPaused || featuredSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % featuredSlides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [heroPaused, featuredSlides.length]);

  const scrollEventsCarousel = useCallback((dir: "left" | "right") => {
    if (!eventsCarouselRef.current) return;
    eventsCarouselRef.current.scrollBy({
      left: dir === "left" ? -330 : 330,
      behavior: "smooth",
    });
  }, []);

  // Modal de Reseña Express + Enlace Google Reviews
  const [reviewVenue, setReviewVenue] = useState<{
    id: string;
    name: string;
    googleReviewUrl?: string | null;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewAuthor, setReviewAuthor] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmittedGoogleUrl, setReviewSubmittedGoogleUrl] = useState<string | null | undefined>(undefined);

  const showToast = useCallback((type: "success" | "error" | "info", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }, []);

  const noopAsync = useCallback(async () => {}, []);

  const fetchClientSession = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/client/auth", { cache: "no-store" });
      const data = await res.json();
      if (data.authenticated && data.client) {
        setClient(data.client);
      } else {
        setClient(null);
      }
    } catch {
      setClient(null);
    } finally {
      setLoadingClient(false);
    }
  }, []);

  const fetchExplore = useCallback(async () => {
    try {
      setLoadingExplore(true);
      const [expRes, clubRes] = await Promise.all([
        fetch("/api/v1/client/explore", { cache: "no-store" }),
        fetch("/api/v1/client/club", { cache: "no-store" }),
      ]);
      const expJson = await expRes.json();
      const clubJson = await clubRes.json();
      if (expJson.success) setExploreData(expJson.data);
      if (clubJson.success) setRewards(clubJson.rewards || []);
    } catch {
      // silent
    } finally {
      setLoadingExplore(false);
    }
  }, []);

  useEffect(() => {
    fetchClientSession();
    fetchExplore();
  }, [fetchClientSession, fetchExplore]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);

    try {
      const payload =
        authMode === "register"
          ? {
              action: "register",
              name: authName,
              email: authEmail,
              password: authPassword,
              phone: authPhone || undefined,
              referralCode: authReferral || undefined,
            }
          : {
              action: "login",
              email: authEmail,
              password: authPassword,
            };

      const res = await fetch("/api/v1/client/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo completar la operación");
      }

      setClient(data.client);
      setAuthPassword("");
      showToast(
        "success",
        authMode === "register"
          ? `¡Bienvenido ${data.client.name}! Ganaste +${data.welcomeBonus || 100} pts en CYNKO Club y ya tienes acceso a la Cabina DJ.`
          : `¡Hola de nuevo, ${data.client.name}!`
      );
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/v1/client/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setClient(null);
    showToast("info", "Sesión de cliente cerrada.");
  };

  const handleRequestPasswordReset = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAuthError(null);
    setResetInfo(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/v1/client/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "forgot_password", email: authEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo enviar el código de recuperación");
      }
      setForgotStep("verify");
      setResetInfo(
        data.message ||
          "Si ese correo está registrado en CYNKO, recibirás un código de 6 dígitos en minutos."
      );
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Error enviando código");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setResetInfo(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/v1/client/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_password",
          email: authEmail,
          code: resetCode,
          newPassword: resetNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo restablecer la contraseña");
      }
      setClient(data.client);
      setAuthMode("login");
      setForgotStep("request");
      setResetCode("");
      setResetNewPassword("");
      setAuthPassword("");
      showToast("success", data.message || "¡Contraseña actualizada! Ya ingresaste a tu cuenta CYNKO.");
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Error al restablecer contraseña");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleClientGoogleCredential = async (credential: string) => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/v1/client/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "google", credential }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.notRegistered) {
          setAuthMode("register");
          if (data.email) setAuthEmail(data.email);
          if (data.name && !authName) setAuthName(data.name);
          setAuthError(
            `El correo ${data.email} aún no está registrado. Completa tu registro gratis (+100 pts) y luego podrás entrar con Google.`
          );
          return;
        }
        throw new Error(data.error || "No se pudo iniciar sesión con Google");
      }
      setClient(data.client);
      showToast("success", `¡Hola de nuevo, ${data.client.name}!`);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Error autenticando con Google");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleClientRequestGmailPin = async (
    targetEmail: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch("/api/v1/client/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "google", email: targetEmail, requestPin: true }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      if (data.notRegistered) {
        return {
          ok: false,
          error: `El correo ${data.email} aún no está registrado en CYNKO.`,
        };
      }
      return { ok: false, error: data.error || "No se pudo enviar el código" };
    }
    return { ok: true };
  };

  const handleClientVerifyGmailPin = async (
    targetEmail: string,
    pin: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch("/api/v1/client/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "google", email: targetEmail, pin }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { ok: false, error: data.error || "Código inválido o expirado" };
    }
    setClient(data.client);
    showToast("success", `¡Hola de nuevo, ${data.client.name}!`);
    return { ok: true };
  };

  const handleRedeem = async (rewardId: string) => {
    if (!client) {
      setActiveTab("club");
      showToast("info", "Regístrate gratis para canjear premios de CYNKO Club.");
      return;
    }

    setRedeemingId(rewardId);
    try {
      const res = await fetch("/api/v1/client/club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "redeem", rewardId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo canjear");

      showToast("success", data.message || "¡Premio canjeado con éxito!");
      await fetchClientSession();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Error al canjear");
    } finally {
      setRedeemingId(null);
    }
  };

  const copyReferralLink = () => {
    if (!client || typeof window === "undefined") return;
    const link = `${window.location.origin}/app?ref=${client.referralCode}`;
    navigator.clipboard.writeText(link).catch(() => {});
    setCopiedRef(true);
    showToast("success", "¡Enlace de invitación copiado!");
    setTimeout(() => setCopiedRef(false), 2500);
  };

  const openReviewModal = (venue: { id: string; name: string; googleReviewUrl?: string | null }) => {
    setReviewVenue(venue);
    setReviewRating(5);
    setReviewComment("");
    setReviewAuthor(client?.name || "");
    setReviewSubmittedGoogleUrl(undefined);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewVenue) return;
    setSubmittingReview(true);
    try {
      const res = await fetch("/api/v1/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          tenantId: reviewVenue.id,
          rating: reviewRating,
          comment: reviewComment.trim() || undefined,
          authorName: reviewAuthor.trim() || undefined,
          source: "APP",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo guardar tu reseña");
      setReviewSubmittedGoogleUrl(json.googleReviewUrl || reviewVenue.googleReviewUrl || null);
      showToast("success", "¡Gracias por calificar tu experiencia!");
      fetchExplore();
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Error enviando reseña");
    } finally {
      setSubmittingReview(false);
    }
  };

  // Generador de Tarjeta VIP para Instagram Stories (PNG 1080x1920 escalado a 540x960)
  const downloadStoryCard = () => {
    if (!client) return;
    const canvas = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 960;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Fondo degradado nocturno CYNKO
    const bg = ctx.createLinearGradient(0, 0, 540, 960);
    bg.addColorStop(0, "#140e1f");
    bg.addColorStop(0.5, "#07070c");
    bg.addColorStop(1, "#1b1207");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 540, 960);

    // Auras Oro VIP & Magenta
    const glow1 = ctx.createRadialGradient(120, 220, 10, 120, 220, 240);
    glow1.addColorStop(0, "rgba(251, 191, 36, 0.28)");
    glow1.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, 540, 960);

    const glow2 = ctx.createRadialGradient(420, 680, 10, 420, 680, 260);
    glow2.addColorStop(0, "rgba(224, 36, 195, 0.28)");
    glow2.addColorStop(1, "rgba(224, 36, 195, 0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, 540, 960);

    // Marco tarjeta
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 60, 468, 840);

    // Título CYNKO CLUB
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CYNKO CLUB", 270, 155);

    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 16px sans-serif";
    ctx.fillText("PASAPORTE NOCTURNO OFICIAL", 270, 190);

    // Nivel Badge
    ctx.fillStyle = "rgba(251, 191, 36, 0.18)";
    ctx.fillRect(145, 235, 250, 52);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.strokeRect(145, 235, 250, 52);
    ctx.fillStyle = "#fde047";
    ctx.font = "900 22px sans-serif";
    ctx.fillText(`NIVEL ${client.tier}`, 270, 269);

    // Nombre del Miembro
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 34px sans-serif";
    ctx.fillText(client.name.toUpperCase().slice(0, 22), 270, 385);

    // Código CYNKO ID
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 22px monospace";
    ctx.fillText(`ID: ${client.cynkoCode}`, 270, 428);

    // Estadísticas
    ctx.fillStyle = "#fbbf24";
    ctx.font = "900 66px sans-serif";
    ctx.fillText(`${client.globalPoints.toLocaleString()}`, 270, 560);
    ctx.fillStyle = "#a1a1aa";
    ctx.font = "700 18px sans-serif";
    ctx.fillText("PUNTOS CYNKO ACUMULADOS", 270, 595);

    ctx.fillStyle = "#f0abfc";
    ctx.font = "800 20px sans-serif";
    ctx.fillText(`Código de invitación: ${client.referralCode}`, 270, 710);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("Descarga la app en cynko.app", 270, 815);
    ctx.fillText("Eventos • Entradas • Cabina DJ • Premios", 270, 845);

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `CYNKO-CLUB-${client.cynkoCode}.png`;
    a.click();
    showToast("success", "¡Tarjeta VIP descargada! Ya puedes subirla a tus Stories.");
  };

  // Formulario reutilizable de Registro / Login de Cliente
  const renderClientAuthGate = (title: string, subtitle: string) => (
    <div className="max-w-md mx-auto my-4 bg-zinc-900/90 border border-amber-500/30 rounded-3xl p-6 shadow-2xl space-y-5">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500/20 to-fuchsia-600/25 border border-amber-400/40 flex items-center justify-center mx-auto">
          <Sparkles className="w-7 h-7 text-amber-300" />
        </div>
        <h2 className="text-lg font-black text-white">{title}</h2>
        <p className="text-xs text-zinc-400 leading-relaxed">{subtitle}</p>
      </div>

      {/* Selector Registro / Ingreso */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-950 rounded-xl border border-zinc-800">
        <button
          type="button"
          onClick={() => {
            setAuthMode("register");
            setAuthError(null);
            setResetInfo(null);
          }}
          className={`py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
            authMode === "register"
              ? "bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white shadow"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          Crear Cuenta Gratis
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode("login");
            setAuthError(null);
            setResetInfo(null);
          }}
          className={`py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
            authMode === "login" || authMode === "forgot"
              ? "bg-zinc-800 text-white shadow"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          Ya tengo cuenta
        </button>
      </div>

      {authMode === "forgot" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-white">Recuperar contraseña</h4>
              <p className="text-[11px] text-zinc-400">
                {forgotStep === "request"
                  ? "Ingresa tu correo registrado para recibir un código de 6 dígitos."
                  : "Ingresa el código enviado a tu correo y define tu nueva contraseña."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError(null);
                setResetInfo(null);
              }}
              className="text-[11px] font-bold text-amber-300 hover:text-amber-200 whitespace-nowrap cursor-pointer"
            >
              &larr; Volver
            </button>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/60 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {resetInfo && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{resetInfo}</span>
            </div>
          )}

          {forgotStep === "request" ? (
            <form onSubmit={handleRequestPasswordReset} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                  Correo registrado *
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="tuemail@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 via-fuchsia-600 to-purple-600 hover:from-amber-400 hover:to-purple-500 text-white font-black text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {authSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Enviando código...</span>
                  </>
                ) : (
                  <>
                    <span>Enviar código de recuperación</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmPasswordReset} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                  Correo registrado *
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                  Código de 6 dígitos *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  minLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-base font-mono tracking-[0.35em] text-center text-amber-300 placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                  Nueva contraseña *
                </label>
                <div className="relative">
                  <input
                    type={showResetPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full px-3.5 py-2.5 pr-11 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((p) => !p)}
                    aria-label="Mostrar u ocultar nueva contraseña"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1 cursor-pointer"
                  >
                    {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authSubmitting || resetCode.length < 6}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-black text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {authSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Actualizando contraseña...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Guardar nueva contraseña e ingresar</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-[11px] pt-1">
                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={() => handleRequestPasswordReset()}
                  className="text-amber-300 hover:text-amber-200 font-bold cursor-pointer disabled:opacity-50"
                >
                  Reenviar código
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep("request");
                    setAuthError(null);
                    setResetInfo(null);
                  }}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cambiar correo
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <>
          {/* Acceso rápido con Google para clientes ya registrados */}
          <div className="space-y-3">
            <GoogleAuthButton
              label="Ingresar con Google / Gmail"
              disabled={authSubmitting}
              initialEmail={authEmail}
              modalTitle="Ingresar con tu cuenta Google"
              modalSubtitle="Accede directo a tu cuenta CYNKO Club registrada"
              confirmButtonLabel="Confirmar e Ingresar"
              onCredential={handleClientGoogleCredential}
              onRequestGmailPin={handleClientRequestGmailPin}
              onVerifyGmailPin={handleClientVerifyGmailPin}
            />

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-zinc-800" />
              <span className="absolute px-3 bg-zinc-900 text-[10px] text-zinc-500 uppercase tracking-widest font-mono">
                {authMode === "register" ? "o regístrate gratis" : "o con contraseña"}
              </span>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/60 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {authMode === "register" && (
              <div>
                <label className="block text-[11px] font-bold text-zinc-300 mb-1">Tu Nombre *</label>
                <input
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Ej: Lucas Benítez"
                  className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-zinc-300 mb-1">Correo / Gmail *</label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="tuemail@gmail.com"
                className="w-full px-3.5 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-zinc-300">Contraseña *</label>
                {authMode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("forgot");
                      setForgotStep("request");
                      setAuthError(null);
                      setResetInfo(null);
                    }}
                    className="text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer transition-colors"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showAuthPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3.5 py-2.5 pr-11 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((p) => !p)}
                  aria-label="Mostrar u ocultar contraseña"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1 cursor-pointer"
                >
                  {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authMode === "register" && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">WhatsApp (Opcional)</label>
                  <input
                    type="tel"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="+595 9..."
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">Código de Amigo</label>
                  <input
                    type="text"
                    value={authReferral}
                    onChange={(e) => setAuthReferral(e.target.value.toUpperCase())}
                    placeholder="Opcional (+100 pts)"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-mono text-amber-300 placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 via-fuchsia-600 to-purple-600 hover:from-amber-400 hover:to-purple-500 text-white font-black text-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {authSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Procesando...</span>
                </>
              ) : authMode === "register" ? (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Registrarme Gratis (+100 pts)</span>
                </>
              ) : (
                <>
                  <span>Ingresar a CYNKO</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </>
      )}

      <div className="pt-3 border-t border-zinc-800 space-y-2 text-center">
        <Link
          href="/login"
          className="w-full py-2.5 px-3 rounded-xl bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
        >
          <Laptop className="w-4 h-4 text-cyan-400" />
          <span>¿Ya tienes sesión en tu celular? Entrar en PC con QR</span>
        </Link>
        <Link
          href="/login"
          className="text-[11px] text-zinc-400 hover:text-amber-300 transition-colors inline-flex items-center gap-1"
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>¿Eres dueño de un local o empresa? Ingresa aquí</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#06060b] text-white flex flex-col pb-24">
      {/* Header Superior Fijo */}
      <header className="sticky top-0 z-40 bg-[#090912]/90 backdrop-blur-xl border-b border-white/10 px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <CynkoLogo size="sm" subtitle="SUPER APP" />

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            {client ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsPairPcOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-400/50 text-xs font-black text-cyan-200 flex items-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.2)] transition-all"
                  title="Escanea el código QR de tu PC para abrir tu cuenta y Cabina DJ en la computadora"
                >
                  <Camera className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Escanear PC</span>
                </button>
                {exploreCategory !== "CUMPLES" && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("club")}
                    className="px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500/20 to-fuchsia-500/20 border border-amber-400/40 text-xs font-black text-amber-200 flex items-center gap-1.5 cursor-pointer hover:border-amber-300 transition-all"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                    <span>{client.globalPoints} pts</span>
                    <span className="hidden sm:inline text-[10px] px-1.5 py-0.2 rounded-full bg-black/40 text-fuchsia-300">
                      {client.tier}
                    </span>
                  </button>
                )}
              </>
            ) : (
              exploreCategory !== "CUMPLES" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("club")}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white text-xs font-black cursor-pointer shadow-md"
                >
                  Unirme Gratis
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {/* Banner de Instalación PWA */}
      <div className="max-w-6xl w-full mx-auto px-4 pt-3">
        <PwaInstallButton variant="banner" />
      </div>

      {/* Toast Global */}
      {toast && (
        <div className="fixed top-16 right-4 z-50 max-w-sm animate-in fade-in slide-in-from-top-2 duration-200">
          <div
            className={`px-4 py-3 rounded-2xl border text-xs font-bold shadow-2xl flex items-center gap-2 backdrop-blur-xl ${
              toast.type === "success"
                ? "bg-emerald-950/95 border-emerald-500/60 text-emerald-200"
                : toast.type === "error"
                ? "bg-red-950/95 border-red-500/60 text-red-200"
                : "bg-zinc-900/95 border-amber-400/50 text-amber-200"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toast.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* CONTENIDO PRINCIPAL */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-4 space-y-6">
        {/* ============================================================ */}
        {/* PESTAÑA 1: EXPLORAR (LOCALES, EVENTOS, RESERVAS, CONCURSOS)  */}
        {/* ============================================================ */}
        {activeTab === "explore" && (() => {
          const q = exploreSearch.trim().toLowerCase();

          const filteredVenues = (exploreData?.venues || []).filter((v) => {
            const matchesText =
              !q ||
              v.name.toLowerCase().includes(q) ||
              (v.address || "").toLowerCase().includes(q) ||
              v.slug.toLowerCase().includes(q);
            if (!matchesText) return false;
            const cats = v.categories || [];
            if (exploreCategory === "CUMPLES") {
              return v.isPersonalParty || cats.includes("FIESTAS") || v.name.toLowerCase().includes("cumple") || v.name.toLowerCase().includes("asado");
            }
            if (exploreCategory === "ALL" || exploreCategory === "LOCALES") return true;
            if (exploreCategory === "RESERVAS") return cats.includes("RESERVAS") || (v.tablesCount || 0) > 0 || (v.reservationPackagesCount || 0) > 0;
            if (exploreCategory === "KARAOKE") return cats.includes("KARAOKE") || cats.includes("BARES");
            if (exploreCategory === "DISCOTECAS") return cats.includes("DISCOTECAS") || cats.includes("FIESTAS");
            return false;
          });

          const filteredEvents = (exploreData?.events || []).filter((ev) => {
            const matchesText =
              !q ||
              ev.name.toLowerCase().includes(q) ||
              (ev.description || "").toLowerCase().includes(q) ||
              (ev.locationName || "").toLowerCase().includes(q) ||
              ev.tenant.name.toLowerCase().includes(q);
            if (!matchesText) return false;
            if (exploreCategory === "CUMPLES") {
              return ev.eventType === "PRIVADO" || ev.eventType === "FIESTA" || ev.name.toLowerCase().includes("cumple") || ev.name.toLowerCase().includes("asado");
            }
            if (exploreCategory === "ALL" || exploreCategory === "EVENTOS") return true;
            if (exploreCategory === "KARAOKE") return ev.name.toLowerCase().includes("karaoke");
            if (exploreCategory === "DISCOTECAS") return ev.name.toLowerCase().includes("dj") || ev.name.toLowerCase().includes("electro") || ev.name.toLowerCase().includes("fiesta");
            return false;
          });

          const filteredContests = (exploreData?.contests || []).filter((c) => {
            const matchesText =
              !q ||
              c.name.toLowerCase().includes(q) ||
              c.tenant.name.toLowerCase().includes(q);
            if (!matchesText) return false;
            if (exploreCategory === "CUMPLES") return false;
            return exploreCategory === "ALL" || exploreCategory === "CONCURSOS" || exploreCategory === "KARAOKE";
          });

          const filteredDeals = (exploreData?.flashDeals || []).filter((d) => {
            const matchesText =
              !q ||
              d.title.toLowerCase().includes(q) ||
              (d.subtitle || "").toLowerCase().includes(q) ||
              d.tenant.name.toLowerCase().includes(q);
            if (!matchesText) return false;
            if (exploreCategory === "CUMPLES") return false;
            return exploreCategory === "ALL" || exploreCategory === "OFERTAS";
          });

          const filteredPromotedEvents = (exploreData?.promotedEvents || []).filter((p) => {
            const matchesText =
              !q ||
              p.eventName.toLowerCase().includes(q) ||
              (p.description || "").toLowerCase().includes(q) ||
              p.locationName.toLowerCase().includes(q) ||
              p.organizerName.toLowerCase().includes(q);
            if (!matchesText) return false;
            if (exploreCategory === "CUMPLES") {
              return p.eventType?.toLowerCase().includes("cumple") || p.eventName.toLowerCase().includes("cumple");
            }
            if (exploreCategory === "ALL" || exploreCategory === "EVENTOS") return true;
            if (exploreCategory === "KARAOKE") return p.eventName.toLowerCase().includes("karaoke") || p.eventType.toLowerCase().includes("karaoke");
            if (exploreCategory === "DISCOTECAS") return p.eventType.toLowerCase().includes("fiesta") || p.eventType.toLowerCase().includes("festival") || p.eventType.toLowerCase().includes("concierto");
            return false;
          });

          const showVenuesSection = ["ALL", "LOCALES", "RESERVAS", "KARAOKE", "DISCOTECAS", "CUMPLES"].includes(exploreCategory);
          const showEventsSection = ["ALL", "EVENTOS", "KARAOKE", "DISCOTECAS", "CUMPLES"].includes(exploreCategory);
          const showContestsSection = ["ALL", "CONCURSOS", "KARAOKE"].includes(exploreCategory) && exploreCategory !== "CUMPLES";
          const showDealsSection = ["ALL", "OFERTAS"].includes(exploreCategory) && exploreCategory !== "CUMPLES";

          const activeHeroSlide = featuredSlides.length > 0 ? featuredSlides[heroSlideIdx % featuredSlides.length] : null;

          return (
          <div className="space-y-5">
            {/* Hero Premium de la Super App + Buscador Global */}
            <div
              data-surface="dark"
              className="hero-primary-surface rounded-[28px] bg-gradient-to-br from-[#170f28] via-[#0c0c15] to-[#17111a] border border-white/[0.12] p-4 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.65)] relative overflow-hidden"
            >
              {/* Ambient Luxury Glows */}
              <div className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-fuchsia-600/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-amber-500/15 blur-3xl" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />

              <div className="space-y-4 relative z-10">
                {/* Eyebrow + Título */}
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-200 text-[10px] font-black uppercase tracking-[0.14em] backdrop-blur-md">
                    <Flame className="w-3 h-3 text-amber-400" />
                    <span>Tu noche en una sola app</span>
                  </span>
                  <h1 className="text-[22px] sm:text-3xl font-black tracking-tight leading-[1.15] text-white">
                    Locales, Eventos, Entradas,{" "}
                    <span className="bg-gradient-to-r from-fuchsia-300 via-amber-200 to-amber-300 bg-clip-text text-transparent">
                      Cabinas DJ y Puntos VIP
                    </span>
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed max-w-2xl">
                    Reserva mesas o camarotes VIP, conseguí entradas QR, mezclá en tu{" "}
                    <span className="text-amber-300 font-bold">Cabina DJ (A &amp; B)</span> y sumá puntos en tus locales favoritos.
                  </p>
                </div>

                {/* Buscador Glass Unificado (arriba para acceso inmediato) */}
                <div className="relative group">
                  <Search className="w-4 h-4 text-zinc-400 hero-input-icon group-focus-within:text-amber-500 transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={exploreSearch}
                    onChange={(e) => setExploreSearch(e.target.value)}
                    placeholder="Buscar locales, eventos, karaoke, camarotes..."
                    className="w-full pl-10 pr-9 py-2.5 sm:py-3 rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/20 text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none transition-all shadow-inner"
                  />
                  {exploreSearch && (
                    <button
                      type="button"
                      onClick={() => setExploreSearch("")}
                      className="hero-input-icon absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                      aria-label="Limpiar búsqueda"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Bento Grid Simétrico de 5 Pilares (2x2 + VIP full-width en móvil, 5 cols en desktop) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExploreCategory("LOCALES");
                      const el = document.getElementById("section-locales");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`group p-3 rounded-2xl border backdrop-blur-md transition-all text-left flex items-center gap-2.5 cursor-pointer active:scale-[0.98] ${
                      exploreCategory === "LOCALES"
                        ? "bg-purple-600/25 border-purple-400/75 text-white shadow-[0_0_20px_rgba(168,85,247,0.28)]"
                        : "bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.15] hover:border-purple-400/50 text-white"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500/30 to-indigo-500/20 border border-purple-400/40 flex items-center justify-center text-purple-300 shrink-0 group-hover:scale-105 transition-transform">
                      <Store className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-white block truncate">Locales</span>
                      <span className="text-[10px] text-zinc-300 block truncate">Bares &amp; Discos</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExploreCategory("EVENTOS");
                      const el = document.getElementById("section-eventos");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`group p-3 rounded-2xl border backdrop-blur-md transition-all text-left flex items-center gap-2.5 cursor-pointer active:scale-[0.98] ${
                      exploreCategory === "EVENTOS"
                        ? "bg-fuchsia-600/25 border-fuchsia-400/75 text-white shadow-[0_0_20px_rgba(217,70,239,0.28)]"
                        : "bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.15] hover:border-fuchsia-400/50 text-white"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500/30 to-pink-500/20 border border-fuchsia-400/40 flex items-center justify-center text-fuchsia-300 shrink-0 group-hover:scale-105 transition-transform">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-white block truncate">Eventos</span>
                      <span className="text-[10px] text-zinc-300 block truncate">Fiestas en vivo</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExploreCategory("EVENTOS");
                      const el = document.getElementById("section-eventos");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="group p-3 rounded-2xl border backdrop-blur-md transition-all text-left flex items-center gap-2.5 cursor-pointer active:scale-[0.98] bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.15] hover:border-pink-400/50 text-white"
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-pink-500/30 to-rose-500/20 border border-pink-400/40 flex items-center justify-center text-pink-300 shrink-0 group-hover:scale-105 transition-transform">
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-white block truncate">Entradas</span>
                      <span className="text-[10px] text-zinc-300 block truncate">Pases con QR</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("dj")}
                    className={`group p-3 rounded-2xl border backdrop-blur-md transition-all text-left flex items-center gap-2.5 cursor-pointer active:scale-[0.98] ${
                      activeTab === "dj"
                        ? "bg-amber-500/25 border-amber-400/75 text-white shadow-[0_0_20px_rgba(245,158,11,0.28)]"
                        : "bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.15] hover:border-amber-400/50 text-white"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500/30 to-orange-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0 group-hover:scale-105 transition-transform">
                      <Headphones className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-white block truncate">Cabinas DJ</span>
                      <span className="text-[10px] text-zinc-300 block truncate">Bandeja A &amp; B</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("club")}
                    className={`hero-vip-pillar col-span-2 sm:col-span-1 group p-3 rounded-2xl border backdrop-blur-md transition-all text-left flex items-center justify-between sm:justify-start gap-2.5 cursor-pointer active:scale-[0.98] ${
                      activeTab === "club"
                        ? "bg-amber-500/25 border-amber-300/85 text-white shadow-[0_0_20px_rgba(251,191,36,0.25)]"
                        : "bg-white/[0.07] hover:bg-amber-500/20 border-amber-400/45 hover:border-amber-300/80 text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400/30 to-yellow-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0 group-hover:scale-105 transition-transform">
                        <Crown className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-extrabold text-white block truncate">Puntos VIP</span>
                        <span className="text-[10px] text-amber-200 block truncate">CYNKO Club &amp; Premios</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-300 sm:hidden shrink-0" />
                  </button>
                </div>

                {/* Acciones Rápidas Simétricas (2x2 en móvil, 4 cols en desktop) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setExploreCategory("RESERVAS");
                      const el = document.getElementById("section-locales");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-fuchsia-950/50 active:scale-[0.98] transition-all"
                  >
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Reservar Mesa</span>
                  </button>

                  <Link
                    href="/guest?connect=1"
                    className="px-3 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/55 text-cyan-100 hover:text-white text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                  >
                    <QrCode className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span className="truncate">Mesa QR Local</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setActiveTab("dj")}
                    className="px-3 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/25 text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <Headphones className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
                    <span className="truncate">Cabina DJ</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestPromoteEvent}
                    className="px-3 py-2.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/55 text-amber-100 hover:text-white text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <Megaphone className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">+ Publicar Evento</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Píldoras de Categorías (sin scrollbar visible) */}
            <div className="flex items-center gap-2 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {[
                { id: "ALL", label: "Todos" },
                { id: "CUMPLES", label: "🎂 Cumpleaños & Casual" },
                { id: "LOCALES", label: "Locales" },
                { id: "RESERVAS", label: "Mesas & Camarotes" },
                { id: "KARAOKE", label: "Karaoke & Bares" },
                { id: "DISCOTECAS", label: "Discotecas" },
                { id: "EVENTOS", label: "Eventos & Entradas" },
                { id: "CONCURSOS", label: "Concursos" },
                { id: "OFERTAS", label: "Ofertas Relámpago" },
              ].map((cat) => {
                const active = exploreCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setExploreCategory(cat.id as any)}
                    className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer active:scale-95 ${
                      active
                        ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white border-fuchsia-400/70 shadow-[0_0_16px_rgba(192,38,211,0.35)] font-black"
                        : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-zinc-700/80 hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* CARRUSEL PRINCIPAL DESTACADO (Concursos CYNKO + Eventos Agendados de Locales + Eventos Patrocinados) */}
            {activeHeroSlide && (
              <section
                data-surface="dark"
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                className="hero-carousel-surface relative rounded-3xl overflow-hidden border border-amber-400/45 hover:border-amber-400/80 bg-[#120b24] bg-gradient-to-br from-zinc-900 via-purple-950/75 to-amber-950/55 shadow-2xl transition-colors"
              >
                <div className="relative group">
                  {activeHeroSlide.bannerUrl && (
                    <img
                      src={activeHeroSlide.bannerUrl}
                      alt={activeHeroSlide.title}
                      className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:opacity-45 group-hover:scale-[1.02] transition-all duration-500"
                    />
                  )}

                  {/* Enlace estirado sobre todo el banner para acceso directo haciendo click en cualquier parte */}
                  {activeHeroSlide.external ? (
                    <a
                      href={activeHeroSlide.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${activeHeroSlide.ctaLabel}: ${activeHeroSlide.title}`}
                      className="absolute inset-0 z-10 cursor-pointer"
                    />
                  ) : (
                    <Link
                      href={activeHeroSlide.href}
                      aria-label={`${activeHeroSlide.ctaLabel}: ${activeHeroSlide.title}`}
                      className="absolute inset-0 z-10 cursor-pointer"
                    />
                  )}

                  <div className="hero-scrim relative z-10 pointer-events-none p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-black/85 via-black/60 to-black/35">
                    <div className="space-y-2 max-w-xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            activeHeroSlide.kind === "CONTEST"
                              ? "bg-amber-400/20 border-amber-400/50 text-amber-300"
                              : activeHeroSlide.kind === "PROMOTED"
                              ? "bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-200"
                              : "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                          }`}
                        >
                          {activeHeroSlide.kind === "CONTEST" ? (
                            <Trophy className="w-3 h-3" />
                          ) : activeHeroSlide.kind === "PROMOTED" ? (
                            <Sparkles className="w-3 h-3" />
                          ) : (
                            <Ticket className="w-3 h-3" />
                          )}
                          <span>{activeHeroSlide.badge}</span>
                        </span>
                        {activeHeroSlide.dateLabel && (
                          <span className="text-[11px] font-bold text-zinc-300 flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-amber-400" />
                            <span>{activeHeroSlide.dateLabel}</span>
                          </span>
                        )}
                      </div>

                      <h2 className="text-xl sm:text-2xl font-black text-white leading-tight group-hover:text-amber-200 transition-colors">
                        {activeHeroSlide.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-200 line-clamp-2">
                        {activeHeroSlide.subtitle}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                        <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>{activeHeroSlide.venueLabel}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-2 shrink-0">
                      <span className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-500 group-hover:from-amber-300 group-hover:to-fuchsia-400 text-black font-black text-xs inline-flex items-center gap-2 shadow-lg transition-all">
                        <span>{activeHeroSlide.ctaLabel}</span>
                        {activeHeroSlide.external ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        )}
                      </span>

                      <div className="relative z-20 pointer-events-auto flex flex-wrap items-center justify-end gap-2">
                        {activeHeroSlide.secondaryHref && activeHeroSlide.secondaryLabel && (
                          <Link
                            href={activeHeroSlide.secondaryHref}
                            className="px-3.5 py-2 rounded-xl bg-black/65 hover:bg-black/85 border border-white/20 text-amber-200 hover:text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Ticket className="w-3.5 h-3.5 text-fuchsia-400" />
                            <span>{activeHeroSlide.secondaryLabel}</span>
                          </Link>
                        )}

                        <button
                          type="button"
                          onClick={handleRequestPromoteEvent}
                          className="px-3.5 py-2 rounded-xl bg-black/60 hover:bg-black/80 border border-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Megaphone className="w-3.5 h-3.5 text-amber-400" />
                          <span>¿Tienes un evento? Publícalo aquí</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Controles del Carrusel Principal */}
                {featuredSlides.length > 1 && (
                  <div className="hero-controls-bar relative z-20 px-5 pb-3.5 pt-2 flex items-center justify-between gap-3 bg-black/55 border-t border-white/10">
                    <div className="flex items-center gap-1.5">
                      {featuredSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => setHeroSlideIdx(idx)}
                          aria-label={`Ir al destacado ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === heroSlideIdx % featuredSlides.length
                              ? "w-7 bg-amber-400"
                              : "w-2 bg-white/30 hover:bg-white/60"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-zinc-400 mr-1">
                        {(heroSlideIdx % featuredSlides.length) + 1}/{featuredSlides.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setHeroSlideIdx((prev) => (prev - 1 + featuredSlides.length) % featuredSlides.length)
                        }
                        aria-label="Anterior destacado"
                        className="p-1.5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroSlideIdx((prev) => (prev + 1) % featuredSlides.length)}
                        aria-label="Siguiente destacado"
                        className="p-1.5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* LOCALES EN CYNKO — RESERVAR MESAS Y CAMAROTES VIP */}
            {showVenuesSection && (
              <section id="section-locales" className="space-y-3 scroll-mt-20">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                    <Store className="w-4 h-4 text-cyan-400" />
                    <span>
                      {exploreCategory === "RESERVAS"
                        ? "Reserva tu Mesa o Camarote VIP"
                        : "Locales en CYNKO · Mesas y Camarotes"}
                    </span>
                  </h2>
                  <span className="text-[11px] font-bold text-zinc-400">
                    {filteredVenues.length} {filteredVenues.length === 1 ? "local" : "locales"}
                  </span>
                </div>

                {loadingExplore ? (
                  <div className="p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center text-xs text-zinc-400">
                    Cargando locales CYNKO...
                  </div>
                ) : filteredVenues.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center text-xs text-zinc-400">
                    No encontramos locales para esta búsqueda o categoría.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {filteredVenues.map((v) => (
                      <div
                        key={v.id}
                        className="p-4 rounded-2xl bg-zinc-900/80 border border-zinc-800 hover:border-purple-500/50 flex flex-col justify-between gap-3 transition-all shadow-lg"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {v.logoUrl ? (
                                <img
                                  src={v.logoUrl}
                                  alt={v.name}
                                  className="w-10 h-10 rounded-xl object-cover border border-zinc-700 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600/30 to-fuchsia-600/30 border border-purple-500/40 flex items-center justify-center text-xs font-black text-purple-200 shrink-0">
                                  {v.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <h3 className="text-sm font-black text-white truncate">{v.name}</h3>
                                  {v.hasLiveEvent && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[9px] font-black text-emerald-300 shrink-0">
                                      EN VIVO
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-zinc-400 truncate mt-0.5 flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-zinc-500 shrink-0" />
                                  <span className="truncate">{v.address || "Local adherido CYNKO"}</span>
                                </p>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] font-black text-amber-300 inline-flex items-center gap-1 shrink-0">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              <span>{v.reviewsCount && v.reviewsCount > 0 ? `${v.avgRating} (${v.reviewsCount})` : "Nuevo"}</span>
                            </span>
                          </div>

                          {/* Insignias de servicios del local o fiesta privada */}
                          <div className="flex flex-wrap gap-1.5">
                            {v.isPersonalParty ? (
                              <>
                                <span className="px-2 py-0.5 rounded-md bg-pink-500/15 border border-pink-500/35 text-[10px] font-bold text-pink-300">
                                  {v.partyVisibility === "PRIVATE" ? "🔒 Evento Privado" : "🎉 Fiesta Pública"}
                                </span>
                                {v.allowCompanions !== false ? (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold text-amber-300">
                                    Permite acompañante (+1)
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-zinc-300">
                                    Invitación personal
                                  </span>
                                )}
                                {(v.rsvpCount || 0) > 0 && (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300">
                                    {v.rsvpCount} {v.rsvpCount === 1 ? "confirmado" : "confirmados"}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                {(v.reservationPackagesCount || 0) > 0 && (
                                  <span className="px-2 py-0.5 rounded-md bg-fuchsia-500/15 border border-fuchsia-500/30 text-[10px] font-bold text-fuchsia-300">
                                    {v.reservationPackagesCount} Combos / Camarotes VIP
                                  </span>
                                )}
                                {(v.tablesCount || 0) > 0 && (
                                  <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-bold text-cyan-300">
                                    {v.tablesCount} Mesas QR
                                  </span>
                                )}
                                {v.rewardsCount > 0 && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold text-amber-300">
                                    {v.rewardsCount} Premios Club
                                  </span>
                                )}
                                {v.reservationMode === "WALK_IN_ONLY" ? (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300">
                                    🚶 Orden de Llegada
                                  </span>
                                ) : v.reservationMode === "FREE_ONLY" ? (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300">
                                    ✓ Reserva Gratis
                                  </span>
                                ) : v.reservationMode === "PAID_ONLY" ? (
                                  <span className="px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/35 text-[10px] font-bold text-purple-300">
                                    💎 Reserva VIP Paga
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                                    ✓ Reserva Gratis &amp; VIP
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                          {v.isPersonalParty ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setRsvpVenue(v)}
                                className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 via-pink-600 to-purple-600 hover:from-amber-400 hover:via-pink-500 hover:to-purple-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirmo mi Presencia</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openReviewModal(v)}
                                className="py-2 px-3 rounded-xl bg-zinc-800/90 hover:bg-amber-500/20 border border-zinc-700 hover:border-amber-400/50 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Star className="w-3 h-3 text-amber-400" />
                                <span>Opinar</span>
                              </button>
                            </div>
                          ) : (
                            <>
                              {v.reservationMode === "WALK_IN_ONLY" ? (
                                <Link
                                  href={`/reservas/${v.slug}`}
                                  className="w-full py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 text-xs font-black flex items-center justify-center gap-1.5 transition-all"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Solo Orden de Llegada · Ver Local</span>
                                </Link>
                              ) : (
                                <Link
                                  href={`/reservas/${v.slug}`}
                                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md transition-all"
                                >
                                  <Calendar className="w-3.5 h-3.5" />
                                  <span>
                                    {v.reservationMode === "FREE_ONLY"
                                      ? "Reservar Mesa Gratis"
                                      : "Reservar Mesa / Camarote"}
                                  </span>
                                </Link>
                              )}

                              <div className="flex items-center justify-between gap-2">
                                <Link
                                  href={`/guest?venue=${v.slug}`}
                                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-zinc-800/90 hover:bg-purple-600/25 border border-zinc-700 hover:border-purple-400/50 text-purple-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors"
                                >
                                  <QrCode className="w-3 h-3" />
                                  <span>Estoy en Mesa</span>
                                </Link>

                                <button
                                  type="button"
                                  onClick={() => openReviewModal(v)}
                                  className="py-1.5 px-3 rounded-xl bg-zinc-800/90 hover:bg-amber-500/20 border border-zinc-700 hover:border-amber-400/50 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Star className="w-3 h-3 text-amber-400" />
                                  <span>Opinar</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* OFERTAS RELÁMPAGO ACTIVAS */}
            {showDealsSection && filteredDeals.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <Zap className="w-4 h-4 fill-amber-400 text-amber-400 animate-pulse" />
                    <span>Ofertas Relámpago de Último Minuto</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredDeals.map((deal) => (
                    <div
                      key={deal.id}
                      className="p-4 rounded-2xl bg-gradient-to-br from-amber-950/70 via-zinc-900 to-fuchsia-950/40 border border-amber-400/50 shadow-lg space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black">
                          {deal.discountLabel}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-400" />
                          Hasta {new Date(deal.expiresAt).toLocaleTimeString("es-PY", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-white">{deal.title}</h3>
                      {deal.subtitle && <p className="text-xs text-zinc-300">{deal.subtitle}</p>}
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-amber-200">{deal.tenant.name}</span>
                        <Link
                          href={`/reservas/${deal.tenant.slug}`}
                          className="text-fuchsia-300 hover:text-white font-bold flex items-center gap-1"
                        >
                          <span>Aprovechar</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* EVENTOS Y FIESTAS (MODO CARRUSEL HORIZONTAL + PUBLICAR EVENTO PAGO) */}
            {showEventsSection && (
              <section id="section-eventos" className="space-y-3 scroll-mt-20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-fuchsia-400" />
                    <span>Eventos, Fiestas &amp; Entradas</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRequestPromoteEvent}
                      className="px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Lanzar mi Evento</span>
                    </button>
                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scrollEventsCarousel("left")}
                        aria-label="Desplazar eventos a la izquierda"
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollEventsCarousel("right")}
                        aria-label="Desplazar eventos a la derecha"
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Link href="/eventos" className="text-xs font-bold text-fuchsia-400 hover:text-fuchsia-300">
                      Ver todos &rarr;
                    </Link>
                  </div>
                </div>

                {loadingExplore ? (
                  <div className="p-8 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center text-xs text-zinc-400">
                    Cargando eventos en vivo...
                  </div>
                ) : filteredEvents.length === 0 && filteredPromotedEvents.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center space-y-3">
                    <p className="text-xs text-zinc-400">
                      {q
                        ? "No hay eventos que coincidan con tu búsqueda."
                        : "Próximamente nuevos eventos y fiestas publicadas por locales y organizadores en CYNKO."}
                    </p>
                    <button
                      type="button"
                      onClick={handleRequestPromoteEvent}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-500 text-black text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Publicar mi Evento en CYNKO</span>
                    </button>
                  </div>
                ) : (
                  <div
                    ref={eventsCarouselRef}
                    className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2 scrollbar-none"
                  >
                    {/* Eventos Patrocinados / Externos Pagos Aprobados */}
                    {filteredPromotedEvents.map((p) => {
                      const cleanPhone = (p.organizerPhone || "").replace(/[^0-9]/g, "");
                      const waMsg = encodeURIComponent(
                        `Hola ${p.organizerName}, vi tu evento "${p.eventName}" en CYNKO y quiero más info / entradas.`
                      );
                      const hasQrTicketing = Boolean(p.enableQrTickets);
                      const href = hasQrTicketing
                        ? `/eventos/PROMO-${p.id}`
                        : cleanPhone
                        ? `https://wa.me/${cleanPhone}?text=${waMsg}`
                        : "/eventos";
                      const isExternal = !hasQrTicketing && Boolean(cleanPhone);
                      return (
                        <a
                          key={`promo-card-${p.id}`}
                          href={href}
                          target={isExternal ? "_blank" : undefined}
                          rel={isExternal ? "noopener noreferrer" : undefined}
                          className="group min-w-[270px] sm:min-w-[305px] max-w-[320px] shrink-0 snap-start rounded-2xl bg-zinc-900/80 border border-amber-400/50 hover:border-amber-300 overflow-hidden transition-all flex flex-col shadow-lg"
                        >
                          <div
                            data-surface="dark"
                            className="event-cover-surface h-28 bg-gradient-to-br from-amber-950/80 via-zinc-900 to-fuchsia-950/70 relative p-3 flex flex-col justify-between"
                          >
                            {p.bannerUrl && (
                              <img
                                src={p.bannerUrl}
                                alt={p.eventName}
                                className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-300"
                              />
                            )}
                            <div className="relative z-10 flex items-center justify-between gap-1.5">
                              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black">
                                {hasQrTicketing ? "🎟️ ENTRADAS QR" : "DESTACADO"}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-black/70 border border-white/15 text-[10px] font-bold text-white">
                                {p.eventType}
                              </span>
                            </div>
                            <div className="relative z-10 text-[11px] font-bold text-amber-200 drop-shadow truncate">
                              {p.organizerName}
                            </div>
                          </div>
                          <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
                            <div>
                              <h3 className="text-sm font-black text-white group-hover:text-amber-300 transition-colors line-clamp-1">
                                {p.eventName}
                              </h3>
                              <div className="mt-1.5 space-y-1 text-[11px] text-zinc-400">
                                <div className="flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span>
                                    {new Date(p.eventDate).toLocaleDateString("es-PY", {
                                      weekday: "short",
                                      day: "numeric",
                                      month: "short",
                                    })}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 truncate">
                                  <MapPin className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                                  <span className="truncate">
                                    {p.locationName}
                                    {p.city ? `, ${p.city}` : ""}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-xs font-black text-amber-300">
                              <span>{p.ticketPriceLabel || "Consultar Entradas"}</span>
                              <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </div>
                        </a>
                      );
                    })}

                    {/* Eventos de Locales Suscritos a CYNKO */}
                    {filteredEvents.map((ev) => (
                      <Link
                        key={ev.id}
                        href={`/eventos/${ev.code}`}
                        className="group min-w-[270px] sm:min-w-[305px] max-w-[320px] shrink-0 snap-start rounded-2xl bg-zinc-900/80 border border-zinc-800 hover:border-fuchsia-500/60 overflow-hidden transition-all flex flex-col shadow-lg"
                      >
                        <div
                          data-surface="dark"
                          className="event-cover-surface h-28 bg-gradient-to-br from-purple-950 via-zinc-900 to-amber-950/70 relative p-3 flex flex-col justify-between"
                        >
                          {ev.bannerUrl && (
                            <img
                              src={ev.bannerUrl}
                              alt={ev.name}
                              className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-300"
                            />
                          )}
                          <div className="relative z-10 flex items-center justify-between">
                            <span className="px-2 py-0.5 rounded-full bg-black/70 border border-white/15 text-[10px] font-black text-amber-300">
                              {ev.eventType}
                            </span>
                            {ev.status === "ACTIVE" && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-black text-emerald-300 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                                EN VIVO {ev.pulseCount > 0 ? `• 🔥 ${ev.pulseCount}` : ""}
                              </span>
                            )}
                          </div>
                          <div className="relative z-10 text-[11px] font-bold text-white/90 drop-shadow">
                            {ev.tenant.name}
                          </div>
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
                          <div>
                            <h3 className="text-sm font-black text-white group-hover:text-fuchsia-300 transition-colors line-clamp-1">
                              {ev.name}
                            </h3>
                            <div className="mt-1.5 space-y-1 text-[11px] text-zinc-400">
                              <div className="flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                                <span>
                                  {new Date(ev.startsAt).toLocaleDateString("es-PY", {
                                    weekday: "short",
                                    day: "numeric",
                                    month: "short",
                                  })}
                                </span>
                              </div>
                              {ev.locationName && (
                                <div className="flex items-center gap-1.5 truncate">
                                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span className="truncate">{ev.locationName}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-xs font-black text-amber-300">
                            <span>Ver Entradas / Detalles</span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* CONCURSOS DE KARAOKE */}
            {showContestsSection && filteredContests.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span>Concursos &amp; Certámenes en Vivo</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredContests.map((c) => (
                    <Link
                      key={c.id}
                      href={`/guest?venue=${c.tenant.slug}`}
                      className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/50 via-zinc-900 to-zinc-900 border border-amber-500/40 hover:border-amber-400 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-black uppercase text-amber-400">
                          {c.tenant.name} • {c.registrationFee > 0 ? `Inscripción $${c.registrationFee.toLocaleString()}` : "Gratis"}
                        </span>
                        <h3 className="text-sm font-black text-white truncate">{c.name}</h3>
                        {c.description && (
                          <p className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5">{c.description}</p>
                        )}
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-amber-400 text-black text-xs font-black shrink-0">
                        Participar
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
          );
        })()}

        {/* ============================================================ */}
        {/* PESTAÑA 2: CABINA DJ PERSONAL (BANDEJA A & B PARA REGISTRADOS) */}
        {/* ============================================================ */}
        {activeTab === "dj" && (
          <div>
            {loadingClient ? (
              <div className="p-12 text-center text-xs text-zinc-400">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
                Verificando tu acceso DJ...
              </div>
            ) : !client ? (
              renderClientAuthGate(
                "Desbloquea tu Cabina DJ (Bandeja A & B)",
                "Crea tu cuenta gratuita de CYNKO en segundos para escuchar y mezclar tus canciones favoritas en la Bandeja A y B (sin crear eventos) y ganar +100 puntos de bienvenida."
              )
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-gradient-to-r from-zinc-900 via-purple-950/30 to-zinc-900 border border-amber-400/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-zinc-200">
                    <Headphones className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      <strong className="text-white">Cabina DJ de {client.name}:</strong> elige de todas las{" "}
                      <strong className="text-amber-300">Playlists &amp; Géneros</strong>, busca en YouTube o carga MP3/MP4 en la{" "}
                      <strong className="text-purple-300">Bandeja A</strong> y <strong className="text-cyan-300">Bandeja B</strong>.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent("open-dj-library"))}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                    >
                      <ListMusic className="w-3.5 h-3.5" />
                      <span>Ver Todas las Playlists</span>
                    </button>
                    <span className="text-[10px] font-mono text-amber-300 bg-black/50 px-2 py-1 rounded-lg border border-amber-400/30">
                      Modo Cliente
                    </span>
                  </div>
                </div>

                <VirtualDjConsole
                  currentPlaying={null}
                  queue={[]}
                  pendingRequests={[]}
                  onPlayQueueEntry={noopAsync}
                  onNextTrack={noopAsync}
                  showFeedback={showToast}
                  crossfaderValue={crossfaderValue}
                  setCrossfaderValue={setCrossfaderValue}
                  zone="DJ"
                  personalMode={true}
                />
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* PESTAÑA 3: CYNKO CLUB & PERFIL VIP (PUNTOS, CANJES, REFERIDOS) */}
        {/* ============================================================ */}
        {activeTab === "club" && (
          <div className="space-y-6">
            {loadingClient ? (
              <div className="p-12 text-center text-xs text-zinc-400">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
                Cargando tu perfil CYNKO Club...
              </div>
            ) : !client ? (
              renderClientAuthGate(
                "Únete gratis a CYNKO Club",
                "Acumula puntos por consumo en tus locales favoritos, canjea tragos, entradas VIP y Fast-Pass, y desbloquea tu propia Cabina DJ."
              )
            ) : (
              <>
                {/* TARJETA PASAPORTE VIP CON QR CYNKO ID */}
                <div
                  data-surface="dark"
                  className={`vip-passport-surface rounded-3xl bg-gradient-to-br ${
                    (TIER_STYLES[client.tier] || TIER_STYLES.BRONCE).card
                  } border p-5 sm:p-6 shadow-2xl`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    <div className="md:col-span-8 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-full border text-xs font-black inline-flex items-center gap-1.5 ${
                            (TIER_STYLES[client.tier] || TIER_STYLES.BRONCE).badge
                          }`}
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>NIVEL {(TIER_STYLES[client.tier] || TIER_STYLES.BRONCE).label.toUpperCase()}</span>
                        </span>
                        <span className="text-xs font-mono text-zinc-400 bg-black/40 px-2.5 py-1 rounded-full border border-white/10">
                          ID: {client.cynkoCode}
                        </span>
                      </div>

                      <div>
                        <h2 className="text-2xl font-black text-white">{client.name}</h2>
                        <p className="text-xs text-zinc-400">{client.email}</p>
                      </div>

                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-black text-amber-300">
                          {client.globalPoints.toLocaleString()}
                        </span>
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                          puntos disponibles
                        </span>
                      </div>

                      {/* Barra de Progreso al Siguiente Nivel */}
                      <div className="space-y-1.5 max-w-md">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span className="text-zinc-300">Progreso VIP</span>
                          <span className="text-amber-300">
                            {client.tierProgress.next
                              ? `Faltan ${client.tierProgress.remaining} pts para ${client.tierProgress.next}`
                              : "¡Nivel Máximo BLACK VIP alcanzado!"}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-fuchsia-500 transition-all"
                            style={{ width: `${client.tierProgress.progressPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsPairPcOpen(true)}
                          className="px-3.5 py-2 rounded-xl bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-400/50 text-xs font-black text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-cyan-300" />
                          <span>Conectar PC (QR)</span>
                        </button>
                        <button
                          type="button"
                          onClick={downloadStoryCard}
                          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-amber-300" />
                          <span>Tarjeta para Stories</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="px-3.5 py-2 rounded-xl bg-zinc-950/70 hover:bg-red-950/60 border border-zinc-800 text-xs font-bold text-zinc-400 hover:text-red-300 flex items-center gap-1.5 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Cerrar sesión</span>
                        </button>
                      </div>
                    </div>

                    {/* QR Personal para mostrar en caja y sumar puntos */}
                    <div className="md:col-span-4 flex flex-col items-center justify-center bg-black/40 rounded-2xl p-4 border border-white/10">
                      <div className="p-2.5 bg-white rounded-2xl shadow-lg">
                        <QRCodeImage value={client.cynkoCode} size={132} />
                      </div>
                      <span className="mt-2.5 text-xs font-mono font-black text-amber-300 tracking-widest">
                        {client.cynkoCode}
                      </span>
                      <span className="text-[10px] text-zinc-400 text-center mt-0.5">
                        Muestra este QR en caja o barra para sumar puntos
                      </span>
                    </div>
                  </div>
                </div>

                {/* MIS EVENTOS PUBLICADOS EN CARRUSEL */}
                <section className="rounded-3xl bg-zinc-900/70 border border-amber-400/30 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                        <Megaphone className="w-4 h-4" />
                        <span>Mis Eventos Publicados</span>
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Controla tus finanzas, datos de cobro (Transferencia/QR/PIX), emisión en efectivo y escáner QR de puerta desde tu cuenta.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestPromoteEvent}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-black cursor-pointer transition"
                    >
                      + Publicar Evento
                    </button>
                  </div>

                  {loadingMyPromoted ? (
                    <div className="text-xs text-zinc-400 py-3 text-center">Cargando tus eventos...</div>
                  ) : myPromotedEvents.length === 0 ? (
                    <div className="p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800 text-xs text-zinc-400">
                      Todavía no publicaste eventos con esta cuenta. Tocá <strong>+ Publicar Evento</strong> para lanzar el primero.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {myPromotedEvents.map((sub) => {
                        const remaining = Math.max(0, (sub.maxEdits ?? 1) - (sub.editCount ?? 0));
                        const code = sub.id.slice(-8).toUpperCase();
                        return (
                          <div
                            key={sub.id}
                            className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-black text-white truncate">{sub.eventName}</span>
                                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono text-[10px] text-amber-300 font-bold">
                                  #{code}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                    sub.status === "APPROVED"
                                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                                      : sub.status === "REJECTED"
                                      ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                                      : "bg-amber-500/15 text-amber-300 border-amber-500/40"
                                  }`}
                                >
                                  {sub.status === "APPROVED"
                                    ? "Activo en Carrusel"
                                    : sub.status === "REJECTED"
                                    ? "Rechazado"
                                    : "Pendiente de aprobación"}
                                </span>
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                {sub.locationName}
                                {sub.city ? `, ${sub.city}` : ""} ·{" "}
                                {new Date(sub.eventDate).toLocaleDateString("es-PY", {
                                  day: "2-digit",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setFinancePanelSub(sub)}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/45 text-emerald-200 text-xs font-black cursor-pointer shadow-md transition"
                              >
                                📊 Finanzas, Entradas &amp; QR
                              </button>
                              {remaining > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setEditingPromoted(sub)}
                                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-xs font-black cursor-pointer shadow-md"
                                >
                                  ✏️ Editar ({remaining} disponible)
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-bold text-zinc-500">
                                  🔒 Edición única utilizada
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* INVITA Y GANA (REFERIDOS - FASE 3) */}
                <div className="rounded-2xl bg-gradient-to-r from-fuchsia-950/50 via-zinc-900 to-amber-950/40 border border-fuchsia-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-black text-white">
                      <Users className="w-4 h-4 text-fuchsia-400" />
                      <span>Invita amigos y suma +150 pts por cada uno</span>
                    </div>
                    <p className="text-xs text-zinc-300">
                      Comparte tu código <strong className="font-mono text-amber-300">{client.referralCode}</strong>. Tu amigo recibe{" "}
                      <strong>+200 pts</strong> al registrarse y tú recibes <strong>+150 pts</strong>. (Invitados: {client.referralCount})
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={copyReferralLink}
                      className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedRef ? "Copiado" : "Copiar Link"}</span>
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `¡Únete gratis a CYNKO Club con mi código ${client.referralCode} y gana +200 puntos VIP + tu propia Cabina DJ! Regístrate aquí: ${
                          typeof window !== "undefined" ? window.location.origin : "https://cynko.app"
                        }/app?ref=${client.referralCode}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>

                {/* PUNTOS POR LOCAL */}
                {client.venueMemberships.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400">
                      Tus Puntos por Local
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {client.venueMemberships.map((m) => (
                        <div
                          key={m.id}
                          className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between"
                        >
                          <div>
                            <div className="text-sm font-black text-white">{m.tenant.name}</div>
                            <div className="text-[11px] text-zinc-400">{m.visits} visita(s)</div>
                          </div>
                          <span className="text-sm font-black text-amber-300">{m.points} pts</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* CATÁLOGO DE PREMIOS CANJEABLES */}
                <section className="space-y-3">
                  <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                    <Gift className="w-4 h-4 text-amber-400" />
                    <span>Premios Canjeables CYNKO Club</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {rewards.map((r) => {
                      const canAfford = client.globalPoints >= r.pointsCost;
                      return (
                        <div
                          key={r.id}
                          className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 flex flex-col justify-between space-y-3"
                        >
                          <div className="space-y-1">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {r.tenant ? r.tenant.name : "CYNKO Global"}
                            </span>
                            <h4 className="text-sm font-black text-white pt-1">{r.title}</h4>
                            {r.description && (
                              <p className="text-[11px] text-zinc-400 leading-snug">{r.description}</p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-2">
                            <span className="text-sm font-black text-amber-300">{r.pointsCost} pts</span>
                            <button
                              type="button"
                              disabled={!canAfford || redeemingId === r.id}
                              onClick={() => handleRedeem(r.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                                canAfford
                                  ? "bg-gradient-to-r from-amber-500 to-fuchsia-600 text-white hover:opacity-90"
                                  : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                              }`}
                            >
                              {redeemingId === r.id ? "..." : canAfford ? "Canjear" : "Faltan pts"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* MIS CUPONES CANJEADOS */}
                {client.redemptions.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-sm font-black uppercase tracking-wider text-white">
                      Mis Cupones Canjeados
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {client.redemptions.map((rdm) => (
                        <div
                          key={rdm.id}
                          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                            rdm.status === "ACTIVE"
                              ? "bg-emerald-950/30 border-emerald-500/50"
                              : "bg-zinc-900/50 border-zinc-800 opacity-60"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate">{rdm.reward.title}</div>
                            <div className="text-sm font-mono font-black text-emerald-300 mt-1">
                              {rdm.code}
                            </div>
                            <div className="text-[10px] text-zinc-400 mt-0.5">
                              {rdm.status === "ACTIVE" ? "Válido • Mostrar en barra/caja" : "Ya utilizado"}
                            </div>
                          </div>
                          {rdm.status === "ACTIVE" && (
                            <div className="p-1.5 bg-white rounded-xl shrink-0">
                              <QRCodeImage value={rdm.code} size={58} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* HISTORIAL DE MOVIMIENTOS */}
                {client.pointTransactions.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400">
                      Historial de Puntos
                    </h3>
                    <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 divide-y divide-zinc-800/80">
                      {client.pointTransactions.slice(0, 8).map((tx) => (
                        <div key={tx.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-200 truncate">{tx.description}</div>
                            <div className="text-[10px] text-zinc-500">
                              {new Date(tx.createdAt).toLocaleDateString("es-PY", {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </div>
                          </div>
                          <span
                            className={`font-mono font-black shrink-0 ${
                              tx.points >= 0 ? "text-emerald-400" : "text-fuchsia-400"
                            }`}
                          >
                            {tx.points >= 0 ? `+${tx.points}` : tx.points} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* BARRA INFERIOR DE NAVEGACIÓN DE LA SUPER APP (4 PESTAÑAS) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-[#07070e]/92 backdrop-blur-2xl border-t border-white/[0.08] px-3 py-2 shadow-[0_-10px_30px_rgba(0,0,0,0.6)]">
        <div className="max-w-lg mx-auto grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("explore")}
            className={`relative py-1.5 rounded-2xl flex flex-col items-center gap-0.5 text-[10px] font-black transition-all cursor-pointer ${
              activeTab === "explore"
                ? "text-amber-300 bg-amber-400/15 border border-amber-400/35"
                : "text-zinc-300 hover:text-white border border-transparent"
            }`}
          >
            <Compass className="w-5 h-5" />
            <span>Explorar</span>
          </button>

          <Link
            href="/guest?connect=1"
            className="py-1.5 rounded-2xl flex flex-col items-center gap-0.5 text-[10px] font-bold text-zinc-300 hover:text-cyan-300 border border-transparent transition-all"
          >
            <QrCode className="w-5 h-5" />
            <span>Mi Mesa</span>
          </Link>

          <button
            type="button"
            onClick={() => setActiveTab("dj")}
            className={`relative py-1.5 rounded-2xl flex flex-col items-center gap-0.5 text-[10px] font-black transition-all cursor-pointer ${
              activeTab === "dj"
                ? "text-fuchsia-300 bg-fuchsia-500/15 border border-fuchsia-400/35"
                : "text-zinc-300 hover:text-white border border-transparent"
            }`}
          >
            <Headphones className="w-5 h-5" />
            <span>Cabina DJ</span>
          </button>

          {exploreCategory !== "CUMPLES" && (
            <button
              type="button"
              onClick={() => setActiveTab("club")}
              className={`relative py-1.5 rounded-2xl flex flex-col items-center gap-0.5 text-[10px] font-black transition-all cursor-pointer ${
                activeTab === "club"
                  ? "text-amber-300 bg-amber-400/15 border border-amber-400/35"
                  : "text-zinc-300 hover:text-white border border-transparent"
              }`}
            >
              <Crown className="w-5 h-5" />
              <span>Club VIP</span>
            </button>
          )}
        </div>
      </nav>
      {/* Modal Escáner de Cámara en Vivo para Conectar PC con QR */}
      <DevicePairModal isOpen={isPairPcOpen} onClose={() => setIsPairPcOpen(false)} />

      {/* Modal de Publicación Paga de Eventos en Carrusel CYNKO */}
      <PromoteEventModal
        isOpen={isPromoteModalOpen}
        onClose={() => {
          setIsPromoteModalOpen(false);
          refreshMyPromotedEvents();
        }}
        defaultOrganizerName={client?.name || ""}
        defaultOrganizerEmail={client?.email || ""}
        defaultOrganizerPhone={client?.phone || ""}
        isClientLoggedIn={Boolean(client)}
      />

      {/* Modal de Edición Única de Evento Publicado en Carrusel */}
      <EditPromotedEventModal
        submission={editingPromoted}
        onClose={() => setEditingPromoted(null)}
        onSaved={(updated) => {
          setMyPromotedEvents((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
          showToast("success", "✅ Cambios guardados. Tu edición única fue registrada.");
        }}
      />

      {/* Panel Financiero, Cobros, Efectivo Manual y Escáner QR de Puerta del Organizador */}
      {financePanelSub && (
        <PromotedEventFinancePanel
          submissionId={financePanelSub.id}
          eventName={financePanelSub.eventName}
          onClose={() => setFinancePanelSub(null)}
        />
      )}

      {/* Modal de Confirmación de Presencia (RSVP) para Fiestas Privadas / Cumpleaños */}
      <PartyRsvpModal
        venue={rsvpVenue}
        onClose={() => setRsvpVenue(null)}
        defaultGuestName={client?.name || ""}
        defaultGuestPhone={client?.phone || ""}
        onConfirmed={(slug, newCount) => {
          setExploreData((prev) =>
            prev
              ? {
                  ...prev,
                  venues: prev.venues.map((item) =>
                    item.slug === slug ? { ...item, rsvpCount: newCount } : item
                  ),
                }
              : prev
          );
          showToast("success", "¡Presencia confirmada correctamente!");
        }}
      />

      {/* Modal de Reseña Express + Enlace Directo a Google Maps */}
      {reviewVenue && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-zinc-900 border border-amber-400/40 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-white">Calificar a {reviewVenue.name}</h3>
                <p className="text-[11px] text-zinc-400">Tu opinión ayuda al local y a toda la comunidad CYNKO</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewVenue(null)}
                className="p-1.5 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reviewSubmittedGoogleUrl !== undefined ? (
              <div className="text-center space-y-4 py-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="text-base font-black text-white">¡Gracias por tu calificación!</h4>
                  <p className="text-xs text-zinc-300 mt-1">
                    Tu opinión ya quedó registrada en CYNKO.
                  </p>
                </div>

                {reviewSubmittedGoogleUrl && (
                  <a
                    href={reviewSubmittedGoogleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
                  >
                    <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                    <span>Publicar también en Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setReviewVenue(null)}
                  className="text-xs text-zinc-400 hover:text-white font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitReview} className="space-y-4">
                {/* Selector de 1 a 5 estrellas */}
                <div className="flex items-center justify-center gap-2 py-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1.5 transition-transform hover:scale-110 cursor-pointer"
                    >
                      <Star
                        className={`w-8 h-8 ${
                          star <= reviewRating
                            ? "fill-amber-400 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]"
                            : "text-zinc-600"
                        }`}
                      />
                    </button>
                  ))}
                </div>

                {!client && (
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">Tu Nombre (Opcional)</label>
                    <input
                      type="text"
                      value={reviewAuthor}
                      onChange={(e) => setReviewAuthor(e.target.value)}
                      placeholder="Ej: Sofía"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                    Comentario sobre música, atención o ambiente (Opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="¿Qué te gustó más o qué podría mejorar?"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {submittingReview ? "Enviando..." : "Enviar Calificación"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
