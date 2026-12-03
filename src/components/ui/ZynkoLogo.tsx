"use client";

import React from "react";

interface ZynkoLogoProps {
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  variant?: "full" | "icon";
  subtitle?: string;
  module?: "MUSIC" | "GASTRO" | "BEEPER" | "STAFF" | "PASS" | "CAST";
  className?: string;
}

export function ZynkoLogo({
  size = "md",
  variant = "full",
  subtitle,
  module,
  className = "",
}: ZynkoLogoProps) {
  // Dimensiones según tamaño
  const sizeConfig = {
    xs: { text: "text-base tracking-wider", oSize: 22, containerH: "h-6" },
    sm: { text: "text-lg tracking-wider", oSize: 28, containerH: "h-7" },
    md: { text: "text-2xl tracking-widest", oSize: 34, containerH: "h-9" },
    lg: { text: "text-4xl tracking-widest", oSize: 48, containerH: "h-12" },
    xl: { text: "text-5xl tracking-[0.2em]", oSize: 64, containerH: "h-16" },
  }[size];

  // Configuración de módulos multicolor
  const moduleConfig = module
    ? {
        MUSIC: { name: "MUSIC", color: "text-fuchsia-400 border-fuchsia-500/40 bg-fuchsia-500/10" },
        GASTRO: { name: "GASTRO", color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" },
        BEEPER: { name: "BEEPER", color: "text-amber-400 border-amber-500/40 bg-amber-500/10" },
        STAFF: { name: "STAFF GPS", color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10" },
        PASS: { name: "TICKETS", color: "text-violet-400 border-violet-500/40 bg-violet-500/10" },
        CAST: { name: "CAST TV", color: "text-rose-400 border-rose-500/40 bg-rose-500/10" },
      }[module]
    : null;

  // Emblema Oficial CYNKO: 3 Nodos QR (Cian, Verde Esmeralda, Ámbar) + Vinilo Obsidiana y Brazo Oscuro sobre fondo blanco
  const VinylIcon = ({ pxSize }: { pxSize: number }) => (
    <img
      src="/icons/icon-192x192.png?v=3"
      alt="CYNKO"
      width={pxSize}
      height={pxSize}
      style={{ width: pxSize, height: pxSize }}
      className="inline-block shrink-0 rounded-[22%] object-cover bg-white ring-1 ring-black/10 shadow-[0_2px_10px_rgba(0,0,0,0.22)] transition-transform duration-300 hover:scale-105"
    />
  );

  if (variant === "icon") {
    return (
      <div className={`inline-flex items-center justify-center ${className}`}>
        <VinylIcon pxSize={sizeConfig.oSize * 1.25} />
      </div>
    );
  }

  return (
    <div className={`inline-flex flex-col ${className}`}>
      <div className={`flex items-center gap-1.5 leading-none select-none font-black ${sizeConfig.containerH}`}>
        {/* Letras C Y N K en Blanco Titanio Pulido */}
        <span
          className={`text-white font-sans ${sizeConfig.text} uppercase font-extrabold tracking-[0.14em] drop-shadow-[0_2px_10px_rgba(255,255,255,0.15)]`}
          style={{ letterSpacing: "0.14em" }}
        >
          CYNK
        </span>

        {/* La "O" de Vinilo Neón con Brazo de Tornamesa */}
        <div className="relative flex items-center justify-center -ml-0.5">
          <VinylIcon pxSize={sizeConfig.oSize} />
        </div>

        {/* Badge de Módulo Opcional */}
        {moduleConfig && (
          <span
            className={`ml-2 text-[9px] font-black px-2 py-0.5 rounded-full border uppercase tracking-wider ${moduleConfig.color}`}
          >
            {moduleConfig.name}
          </span>
        )}
      </div>

      {/* Subtítulo o Tagline si se requiere */}
      {subtitle && (
        <span className="text-[9px] font-bold uppercase tracking-[0.25em] text-slate-400 mt-1 block">
          {subtitle}
        </span>
      )}
    </div>
  );
}

export const CynkoLogo = ZynkoLogo;

