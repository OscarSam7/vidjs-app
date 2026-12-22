import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "CYNKO Live — Pide Música, Karaoke en Vivo, Menú & Entradas QR",
  description:
    "Escanea el QR de tu mesa en CYNKO para pedir canciones y pistas de karaoke en vivo, ordenar de la carta gastronómica, reservar mesas VIP y sumar puntos Club.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function GuestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col items-center overflow-x-hidden w-full">
      <div className="w-full max-w-lg min-h-screen flex flex-col bg-zinc-950 shadow-2xl border-x border-zinc-800/50 overflow-x-hidden">
        {children}
      </div>
    </div>
  );
}
