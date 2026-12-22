import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import ClientSuperApp from "@/components/client/ClientSuperApp";

export const metadata: Metadata = {
  title: "CYNKO OS — Super App para Bares, Discotecas, Eventos & Cabina DJ",
  description:
    "Explora eventos, compra entradas QR, pide canciones y karaoke en vivo desde tu mesa, mezcla con la Cabina Auto-DJ y acumula puntos en CYNKO Club VIP.",
  alternates: {
    canonical: "https://cynko.app",
  },
};

export default async function HomePage() {
  const staffSession = await getCurrentSession();

  // Si es personal del establecimiento (Owner, DJ, Manager, Super Admin)
  if (staffSession) {
    if (staffSession.role === "DJ") {
      redirect("/dashboard/dj");
    }
    redirect("/dashboard");
  }

  // Por defecto para clientes y visitantes -> renderizar CYNKO Super App directo en `/` (200 OK para SEO y carga inmediata)
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#06060b] text-zinc-400 flex items-center justify-center text-xs">
          Cargando CYNKO OS...
        </div>
      }
    >
      <ClientSuperApp />
    </Suspense>
  );
}
