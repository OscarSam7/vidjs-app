import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ecosistema para Locales, Bares, Discotecas & Restaurantes",
  description:
    "Transforma tu local con CYNKO OS: Cabina Auto-DJ Dual-Deck, Karaoke QR en vivo, Entradas Digitales, Gastronomía POS & KDS, Beeper Digital, Reservas VIP y Control GPS Staff.",
  alternates: {
    canonical: "https://cynko.app/showcase",
  },
};

export default function ShowcaseLayout({ children }: { children: React.ReactNode }) {
  return children;
}
