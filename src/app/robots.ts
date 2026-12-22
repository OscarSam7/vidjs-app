import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/app",
          "/showcase",
          "/login",
          "/register",
          "/guest",
          "/staff/asistencia",
          "/menu",
          "/reservas",
          "/eventos",
          "/icons/",
          "/favicon.ico",
          "/apple-touch-icon.png",
        ],
        disallow: [
          "/dashboard/",
          "/api/",
          "/auth/qr-link",
          "/uploads/",
        ],
      },
    ],
    sitemap: "https://cynko.app/sitemap.xml",
  };
}
