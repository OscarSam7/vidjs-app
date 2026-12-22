import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Registrar Local — Activa CYNKO OS en tu Negocio",
  description:
    "Crea tu cuenta empresarial en CYNKO OS y activa en minutos Cabina DJ & Karaoke QR, Entradas Digitales, Gastronomía POS/KDS, Beeper y Club VIP para tu local.",
  alternates: {
    canonical: "https://cynko.app/register",
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
