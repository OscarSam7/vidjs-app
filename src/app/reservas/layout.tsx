import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reservas de Mesas VIP, Salones & Experiencias",
  description:
    "Reserva tu mesa VIP, sector preferencial o celebración especial con confirmación digital instantánea y beneficios exclusivos en los locales CYNKO.",
  alternates: {
    canonical: "https://cynko.app/reservas",
  },
};

export default function ReservasLayout({ children }: { children: React.ReactNode }) {
  return children;
}
