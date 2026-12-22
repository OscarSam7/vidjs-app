import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Eventos, Fiestas, Conciertos & Entradas QR",
  description:
    "Explora la cartelera oficial de eventos, fiestas, conciertos y festivales en CYNKO. Compra entradas digitales QR y accede con tus beneficios CYNKO Club VIP.",
  alternates: {
    canonical: "https://cynko.app/eventos",
  },
};

export default function EventosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
