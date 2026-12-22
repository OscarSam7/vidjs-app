import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegistrar from "@/components/pwa/PwaRegistrar";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";

export const viewport: Viewport = {
  themeColor: "#040406",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://cynko.app"),
  applicationName: "CYNKO OS",
  category: "entertainment",
  title: {
    default: "CYNKO OS — Super App para Bares, Discotecas, Eventos & Cabina DJ",
    template: "%s | CYNKO OS",
  },
  description:
    "CYNKO OS es la Super App y sistema operativo para bares, discotecas, restaurantes y eventos: descubre fiestas, compra entradas QR, pide canciones y karaoke desde tu mesa, mezcla en Cabina DJ con Auto-DJ, acumula puntos CYNKO Club VIP y gestiona gastronomía POS/KDS.",
  keywords: [
    "CYNKO",
    "CYNKO OS",
    "CYNKO App",
    "cynko.app",
    "NIGHTLIFE OPERATING SYSTEM",
    "super app bares y discotecas",
    "pide tu cancion qr",
    "karaoke en vivo qr",
    "entradas qr eventos",
    "cabina auto dj online",
    "cynko club vip",
    "pos restaurantes kds",
    "beeper digital qr",
    "reservas vip discotecas",
    "control de asistencia staff gps",
  ],
  authors: [{ name: "CYNKO Team", url: "https://cynko.app" }],
  creator: "CYNKO OS",
  publisher: "CYNKO OS",
  alternates: {
    canonical: "https://cynko.app",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "es_LA",
    url: "https://cynko.app",
    title: "CYNKO OS — Super App para Bares, Discotecas, Eventos & Cabina DJ",
    description:
      "Explora eventos y bares, compra entradas QR, pide canciones y karaoke desde tu mesa, usa la Cabina Auto-DJ y acumula puntos en CYNKO Club VIP.",
    siteName: "CYNKO OS",
    images: [
      {
        url: "/icons/og-cynko.png?v=4",
        width: 1200,
        height: 630,
        alt: "CYNKO OS — Venues & Entertainment Operating System",
      },
      {
        url: "/icons/icon-512x512.png?v=4",
        width: 512,
        height: 512,
        alt: "CYNKO OS Logo Oficial",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CYNKO OS — Super App para Bares, Discotecas, Eventos & Cabina DJ",
    description:
      "Eventos, entradas QR, pedidos de música y karaoke desde tu mesa, Cabina DJ, Gastronomía POS/KDS y CYNKO Club VIP.",
    images: ["/icons/og-cynko.png?v=4"],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CYNKO OS",
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=4", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/icons/icon-48x48.png?v=4", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-96x96.png?v=4", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-192x192.png?v=4", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png?v=4", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg?v=4", type: "image/svg+xml" },
    ],
    shortcut: [{ url: "/favicon.ico?v=4", type: "image/x-icon" }],
    apple: [{ url: "/apple-touch-icon.png?v=4", sizes: "180x180", type: "image/png" }],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://cynko.app/#organization",
      name: "CYNKO OS",
      alternateName: ["CYNKO", "CYNKO App"],
      url: "https://cynko.app",
      logo: {
        "@type": "ImageObject",
        url: "https://cynko.app/icons/icon-512x512.png",
        width: 512,
        height: 512,
      },
      image: "https://cynko.app/icons/og-cynko.png",
      description:
        "Sistema operativo y Super App para bares, discotecas, restaurantes y eventos en vivo.",
    },
    {
      "@type": "WebSite",
      "@id": "https://cynko.app/#website",
      url: "https://cynko.app",
      name: "CYNKO OS",
      alternateName: "CYNKO",
      description:
        "Super App para descubrir eventos, comprar entradas QR, pedir canciones y karaoke desde tu mesa, mezclar en Cabina DJ y gestionar locales nocturnos.",
      publisher: { "@id": "https://cynko.app/#organization" },
      inLanguage: ["es", "pt", "en"],
      potentialAction: {
        "@type": "SearchAction",
        target: "https://cynko.app/eventos?q={search_term_string}",
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://cynko.app/#app",
      name: "CYNKO OS",
      operatingSystem: "Web, Android, iOS",
      applicationCategory: "EntertainmentApplication",
      url: "https://cynko.app",
      image: "https://cynko.app/icons/og-cynko.png",
      description:
        "Plataforma integral de entretenimiento y gestión en tiempo real para locales: Cabina Auto-DJ Dual-Deck, Karaoke & Pedidos QR desde Mesa, Entradas Digitales, CYNKO Club VIP, Gastronomía POS/KDS, Beeper Digital, Reservas VIP y Control Staff GPS.",
      featureList: [
        "Explorar Eventos, Discotecas y Bares en vivo",
        "Entradas Digitales QR y CYNKO Club VIP con puntos y Flash Deals",
        "Pedidos de Música y Karaoke en vivo desde la mesa QR",
        "Cabina DJ Dual-Deck con Auto-DJ inteligente",
        "Carta Digital QR, Gastronomía POS & KDS y Beeper Digital",
        "Reservas de Mesas VIP y Control de Asistencia Staff por GPS",
      ],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      publisher: { "@id": "https://cynko.app/#organization" },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark notranslate" translate="no" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.__PWA_DEFERRED_PROMPT__ = null;
              window.addEventListener('beforeinstallprompt', function(e) {
                e.preventDefault();
                window.__PWA_DEFERRED_PROMPT__ = e;
                window.dispatchEvent(new Event('pwa-prompt-ready'));
              });
              window.addEventListener('appinstalled', function() {
                window.__PWA_DEFERRED_PROMPT__ = null;
                window.dispatchEvent(new Event('pwa-installed'));
              });
              try {
                const storedTheme = localStorage.getItem('vidjeis_theme') || 'dark';
                if (storedTheme === 'light') {
                  document.documentElement.classList.remove('dark', 'blue');
                  document.documentElement.classList.add('light');
                } else if (storedTheme === 'blue' || storedTheme === 'french-blue') {
                  document.documentElement.classList.remove('dark', 'light');
                  document.documentElement.classList.add('blue');
                } else {
                  document.documentElement.classList.remove('blue', 'light');
                  document.documentElement.classList.add('dark');
                }
                const storedLang = localStorage.getItem('cynko_locale');
                if (storedLang === 'pt' || storedLang === 'en' || storedLang === 'es') {
                  document.documentElement.lang = storedLang;
                }
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="bg-[var(--background)] text-[var(--foreground)] antialiased selection:bg-purple-600 selection:text-white transition-colors duration-200">
        <ThemeProvider>
          <LanguageProvider>
            <PwaRegistrar />
            {children}
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
