import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Carta Digital QR & Pedidos Gastronómicos",
  description:
    "Consulta la carta digital interactiva, pide platos y tragos directamente desde tu mesa o para delivery con seguimiento en tiempo real en CYNKO OS.",
  alternates: {
    canonical: "https://cynko.app/menu",
  },
};

export default function MenuLayout({ children }: { children: React.ReactNode }) {
  return children;
}
