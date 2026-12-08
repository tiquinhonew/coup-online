"use client";

import { motion } from "framer-motion";
import { ROLE_METADATA } from "@/engine/constants";
import type { Role } from "@/engine/types";

interface RoleCardProps {
  role: Role | null;
  revealed?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  selected?: boolean;
  selectable?: boolean;
  tilt?: "left" | "right" | "none";
  onClick?: () => void;
}

const ROLE_ART: Record<
  Role,
  {
    src: string;
    stripBg: string;
    accent: string;
    shortPower: string;
    shortBlock: string;
  }
> = {
  DUKE: {
    src: "/cards/duke.jpg",
    stripBg: "#3b1c4a",
    accent: "#b983d8",
    shortPower: "Taxar +3 moedas",
    shortBlock: "Bloqueia Ajuda Externa",
  },
  ASSASSIN: {
    src: "/cards/assassin.jpg",
    stripBg: "#4a1618",
    accent: "#d96b6b",
    shortPower: "Assassinar (-3 moedas)",
    shortBlock: "Sem bloqueio",
  },
  CAPTAIN: {
    src: "/cards/captain.jpg",
    stripBg: "#152b47",
    accent: "#73a9e6",
    shortPower: "Extorquir +2 moedas",
    shortBlock: "Bloqueia Extorsão",
  },
  AMBASSADOR: {
    src: "/cards/ambassador.jpg",
    stripBg: "#143829",
    accent: "#6ec49c",
    shortPower: "Trocar 2 cartas",
    shortBlock: "Bloqueia Extorsão",
  },
  CONTESSA: {
    src: "/cards/contessa.jpg",
    stripBg: "#52142b",
    accent: "#e382a3",
    shortPower: "Defesa Imperial",
    shortBlock: "Bloqueia Assassinato",
  },
};

const SIZE_MAP = {
  xs: "w-14 h-[84px] rounded-[6px]",
  sm: "w-[74px] h-[112px] rounded-[8px]",
  md: "w-[126px] h-[188px] rounded-[10px]",
  lg: "w-[154px] h-[230px] sm:w-[172px] sm:h-[258px] rounded-[12px]",
};

export function RoleCard({
  role,
  revealed = false,
  size = "md",
  selected = false,
  selectable = false,
  tilt = "none",
  onClick,
}: RoleCardProps) {
  const interactive = Boolean(selectable && onClick);
  const tiltClass =
    tilt === "left"
      ? "-rotate-2 hover:rotate-0"
      : tilt === "right"
        ? "rotate-2 hover:rotate-0"
        : "";

  // Verso físico do baralho da Corte
  if (!role) {
    return (
      <div
        className={`${SIZE_MAP[size]} ${tiltClass} relative overflow-hidden border border-[#c8a055]/50 bg-[#12100d] shadow-[0_8px_22px_rgba(0,0,0,0.65)] transition-transform select-none`}
      >
        <img
          src="/cards/card-back.jpg"
          alt="Carta oculta da Corte"
          draggable={false}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-[3px] rounded-[inherit] border border-[#e2be76]/25" />
      </div>
    );
  }

  const meta = ROLE_METADATA[role];
  const art = ROLE_ART[role];

  return (
    <motion.button
      type="button"
      disabled={!interactive}
      onClick={interactive ? onClick : undefined}
      whileHover={interactive ? { y: -10, scale: 1.03 } : size === "lg" && !revealed ? { y: -6 } : undefined}
      whileTap={interactive ? { scale: 0.98 } : undefined}
      className={`${SIZE_MAP[size]} ${tiltClass} group relative flex flex-col overflow-hidden bg-[#12100d] text-left shadow-[0_12px_28px_rgba(0,0,0,0.75)] transition-all select-none ${
        selected
          ? "ring-2 ring-[#e2be76] ring-offset-2 ring-offset-[#0d0c0a] border border-[#e2be76]"
          : "border border-[#c8a055]/55"
      } ${revealed ? "saturate-[0.25] brightness-[0.65]" : ""} ${
        interactive ? "cursor-pointer" : "cursor-default"
      }`}
    >
      {/* Arte de fundo em bleed total */}
      <img
        src={art.src}
        alt={meta.name}
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover object-top"
      />

      {/* Vinheta cinematográfica para contraste do texto da carta */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(10,9,8,0.82) 0%, rgba(10,9,8,0.12) 26%, rgba(10,9,8,0.08) 56%, rgba(10,9,8,0.92) 86%, rgba(10,9,8,0.98) 100%)",
        }}
      />

      {/* Moldura interna dupla estilo carta física */}
      <div className="pointer-events-none absolute inset-[4px] rounded-[inherit] border border-[#e2be76]/35" />

      {/* Faixa superior: Nome serifado + faixa de cor da facção */}
      <div
        className={`relative z-10 flex items-center justify-between border-b border-[#e2be76]/30 ${
          size === "xs"
            ? "px-1.5 py-0.5"
            : size === "sm"
              ? "px-2 py-1"
              : "px-2.5 py-1.5"
        }`}
        style={{ backgroundColor: `${art.stripBg}cc` }}
      >
        <span
          className={`font-display font-bold tracking-[0.14em] text-[#f4ead5] uppercase truncate ${
            size === "xs"
              ? "text-[8px]"
              : size === "sm"
                ? "text-[10px]"
                : size === "md"
                  ? "text-xs"
                  : "text-sm"
          }`}
        >
          {meta.name}
        </span>
        <span
          className="h-2 w-2 shrink-0 rotate-45 border border-[#f4ead5]/50"
          style={{ backgroundColor: art.accent }}
        />
      </div>

      {/* Espaço central livre para exibir o retrato pintado */}
      <div className="flex-1" />

      {/* Rodapé da carta (poderes) */}
      {size !== "xs" && (
        <div
          className={`relative z-10 border-t border-[#c8a055]/30 bg-[#100e0b]/90 ${
            size === "sm" ? "px-1.5 py-1" : "px-2.5 py-2"
          }`}
        >
          <p
            className={`font-semibold leading-tight text-[#f2e8d5] ${
              size === "sm" ? "text-[8px] truncate" : "text-[11px]"
            }`}
          >
            {art.shortPower}
          </p>
          {size !== "sm" && (
            <p className="mt-0.5 text-[10px] leading-tight text-[#b7aa92]">{art.shortBlock}</p>
          )}
        </div>
      )}

      {/* Carimbo de Carta Revelada / Eliminada */}
      {revealed && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/45">
          <div
            className={`-rotate-12 border-y border-[#d96b6b]/80 bg-[#3a0f11]/95 font-display font-bold tracking-[0.22em] text-[#f7d8d8] uppercase shadow-lg ${
              size === "xs" || size === "sm"
                ? "px-1.5 py-0.5 text-[8px]"
                : "px-3 py-1 text-xs"
            }`}
          >
            Eliminada
          </div>
        </div>
      )}
    </motion.button>
  );
}
