import type { Metadata } from "next";
import { Suspense } from "react";
import ClientSuperApp from "@/components/client/ClientSuperApp";

export const metadata: Metadata = {
  title: "CYNKO App — Eventos, Entradas QR, Karaoke, Cabina DJ & Club VIP",
  description:
    "Descubre eventos y fiestas, compra entradas QR, pide música y karaoke desde tu mesa, usa tu Cabina DJ (Bandeja A & B) y acumula puntos CYNKO Club VIP.",
  alternates: {
    canonical: "https://cynko.app/app",
  },
};

export default function ClientAppPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#06060b] text-zinc-400 flex items-center justify-center text-xs">
          Cargando CYNKO Super App...
        </div>
      }
    >
      <ClientSuperApp />
    </Suspense>
  );
}
