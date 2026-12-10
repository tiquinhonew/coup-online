import Link from "next/link";
import { Crown } from "lucide-react";

interface FooterProps {
  onOpenRules?: () => void;
}

export function Footer({ onOpenRules }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto w-full border-t border-[#c8a055]/20 bg-gradient-to-b from-transparent to-[#13110d] px-4 py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 text-center">
        {/* Marca */}
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded border border-[#c8a055]/45 bg-[#15130f] text-[#d4ab5f]">
            <Crown className="h-3.5 w-3.5" />
          </span>
          <span className="font-display text-lg font-bold tracking-[0.26em] text-[#f3ead8]">
            COUP
          </span>
        </div>

        {/* Links */}
        <nav className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 font-mono text-[11px] tracking-[0.2em] text-[#9b8f79] uppercase">
          <Link href="/" className="transition hover:text-[#e2be76]">
            Salão
          </Link>
          <Link href="/ranking" className="transition hover:text-[#e2be76]">
            Ranking
          </Link>
          {onOpenRules && (
            <button
              type="button"
              onClick={onOpenRules}
              className="cursor-pointer uppercase transition hover:text-[#e2be76]"
            >
              Regras
            </button>
          )}
          <a
            href="https://github.com/tiquinhonew/coup-online"
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-[#e2be76]"
          >
            GitHub
          </a>
        </nav>

        {/* Assinatura Ojuara Tech */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#a99d88]">
            <span>&copy; {year} Desenvolvido por</span>
            <a
              href="https://ojuara.tech/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-display text-base font-bold italic tracking-wide text-[#e2be76] transition hover:text-[#f4d68c]"
            >
              Ojuara Tech
            </a>
          </div>
          <p className="font-mono text-[10px] tracking-wider text-[#6f6555]">
            Desenvolvido com apoio da IA • Projeto educacional de portfólio
          </p>
        </div>
      </div>
    </footer>
  );
}
