"use client";

import { X } from "lucide-react";
import { RoleCard } from "@/components/game/RoleCard";
import { ACTION_METADATA, ALL_ROLES, ROLE_METADATA } from "@/engine/constants";

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="court-panel relative max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-lg p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start justify-between border-b border-[#c8a055]/25 pb-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.22em] text-[#c8a055] uppercase">
              Cartilha da Corte
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold tracking-wide text-[#f3ead8]">
              Regras Oficiais do Coup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[#a99d88] transition hover:bg-white/5 hover:text-[#f3ead8]"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-7 text-sm text-[#d9cfbc]">
          <section className="grid gap-4 border-b border-[#c8a055]/15 pb-6 sm:grid-cols-3">
            <div className="court-panel-subtle rounded p-4">
              <div className="font-mono text-[10px] tracking-[0.2em] text-[#c8a055] uppercase">
                Preparação
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cfc4b0]">
                Cada jogador recebe <strong>2 influências ocultas</strong> e{" "}
                <strong>2 moedas</strong> (em 2 jogadores, o primeiro começa com 1 moeda).
              </p>
            </div>
            <div className="court-panel-subtle rounded p-4">
              <div className="font-mono text-[10px] tracking-[0.2em] text-[#c8a055] uppercase">
                Blefe & Contestação
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cfc4b0]">
                Você pode reivindicar qualquer personagem. Se contestado e provar a carta, ela
                volta ao baralho e você compra outra.
              </p>
            </div>
            <div className="court-panel-subtle rounded p-4">
              <div className="font-mono text-[10px] tracking-[0.2em] text-[#c8a055] uppercase">
                Regra das 10 Moedas
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cfc4b0]">
                Ao iniciar o turno com <strong>10+ moedas</strong>, aplicar um{" "}
                <strong>Golpe de Estado</strong> (7 moedas) é obrigatório.
              </p>
            </div>
          </section>

          {/* Os 5 Personagens com suas cartas reais */}
          <section>
            <h3 className="font-display mb-3 text-xl font-semibold tracking-wide text-[#e2be76]">
              Personagens da Corte (3 cópias cada)
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ALL_ROLES.map((role) => {
                const meta = ROLE_METADATA[role];
                return (
                  <div
                    key={role}
                    className="court-panel-subtle flex items-center gap-3.5 rounded p-3"
                  >
                    <div className="shrink-0">
                      <RoleCard role={role} size="xs" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base font-bold tracking-wide text-[#f3ead8]">
                        {meta.name}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#d6cbb6]">
                        {meta.actionLabel}
                      </p>
                      <p className="mt-1 text-[11px] leading-snug text-[#9b8f79]">
                        {meta.blockLabel}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Ações Gerais */}
          <section>
            <h3 className="font-display mb-3 text-xl font-semibold tracking-wide text-[#e2be76]">
              Ações Gerais (Sem Personagem)
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              {(["INCOME", "FOREIGN_AID", "COUP"] as const).map((key) => {
                const act = ACTION_METADATA[key];
                return (
                  <div key={key} className="court-panel-subtle rounded p-3.5">
                    <div className="font-display text-base font-bold text-[#f3ead8]">
                      {act.name}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#b9ae98]">
                      {act.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Edge Cases Oficiais */}
          <section className="rounded border border-[#c8a055]/25 bg-[#12100d] p-4">
            <h3 className="font-display text-lg font-semibold text-[#e2be76]">
              Detalhes Cruciais das Regras Oficiais
            </h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[#c6baa4]">
              <li>
                <strong>Pagamento do Assassino:</strong> as 3 moedas são pagas na declaração. Se o
                Assassino for <em>contestado e perder</em>, as 3 moedas são devolvidas; se for{" "}
                <em>bloqueado pela Condessa</em>, as 3 moedas são perdidas.
              </li>
              <li>
                <strong>Morte dupla no Assassinato:</strong> se o alvo contestar o Assassino e
                perder a contestação, perde 1 influência pela contestação e sofre o assassinato na
                segunda (sem direito a bloquear depois).
              </li>
              <li>
                <strong>Bloqueio de Extorsão / Assassinato:</strong> apenas o alvo da ação pode
                declarar bloqueio. Já a <strong>Ajuda Externa</strong> pode ser bloqueada por
                qualquer jogador vivo como Duque.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
