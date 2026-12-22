import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Iniciar Sesión — Panel de Locales & CYNKO OS",
  description:
    "Accede a tu cuenta de CYNKO OS con tu correo, PIN o Google Sign-In para gestionar tu local, Cabina DJ, POS, entradas QR y asistencia del equipo.",
  alternates: {
    canonical: "https://cynko.app/login",
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
