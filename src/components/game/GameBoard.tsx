"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  Check,
  Eye,
  RotateCcw,
  ShieldAlert,
  Swords,
  Trophy,
} from "lucide-react";
import { ACTION_METADATA, actionLabel, roleLabel } from "@/engine/constants";
import type { ActionType, PublicPlayerView, Role, SanitizedGameState } from "@/engine/types";
import type { GameActionCommand } from "@/server/roomService";
import { RoleCard } from "./RoleCard";

interface GameBoardProps {
  game: SanitizedGameState;
  viewerId: string | null;
  isSpectator: boolean;
  isHost: boolean;
  clockOffsetMs: number;
  busy: boolean;
  onCommand: (cmd: GameActionCommand) => Promise<void>;
  onRematch: () => Promise<void>;
}

const GENERAL_ACTIONS: ActionType[] = ["INCOME", "FOREIGN_AID", "COUP"];
const CHARACTER_ACTIONS: Array<{ action: ActionType; stripe: string }> = [
  { action: "TAX", stripe: "#8f54b3" },
  { action: "STEAL", stripe: "#4a82c4" },
  { action: "EXCHANGE", stripe: "#439972" },
  { action: "ASSASSINATE", stripe: "#b34040" },
];

function useCountdownSeconds(expiresAt: number | null, clockOffsetMs: number) {
  const [remainingMs, setRemainingMs] = useState<number>(0);

  useEffect(() => {
    if (!expiresAt) {
      setRemainingMs(0);
      return;
    }
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      setRemainingMs(Math.max(0, expiresAt - serverNow));
    };
    update();
    const id = setInterval(update, 150);
    return () => clearInterval(id);
  }, [expiresAt, clockOffsetMs]);

  return Math.ceil(remainingMs / 1000);
}

function CoinBadge({ count, large = false }: { count: number; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-[#c8a055]/45 bg-[#12100c]/90 font-mono font-bold text-[#f0d89d] ${
        large ? "px-3.5 py-1 text-sm" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      <span
        className={`coin-token inline-block rounded-full ${large ? "h-4 w-4" : "h-3 w-3"}`}
      />
      {count}
    </span>
  );
}

export function GameBoard({
  game,
  viewerId,
  isSpectator,
  isHost,
  clockOffsetMs,
  busy,
  onCommand,
  onRematch,
}: GameBoardProps) {
  const [selectedAction, setSelectedAction] = useState<ActionType | null>(null);
  const [exchangePicked, setExchangePicked] = useState<string[]>([]);

  const secondsLeft = useCountdownSeconds(game.phaseExpiresAt, clockOffsetMs);

  useEffect(() => {
    setSelectedAction(null);
    setExchangePicked([]);
  }, [game.phase, game.turnNumber]);

  const myPlayer = useMemo(
    () => (!isSpectator && viewerId ? game.players.find((p) => p.id === viewerId) ?? null : null),
    [game.players, viewerId, isSpectator]
  );

  const opponents = useMemo(
    () => game.players.filter((p) => p.id !== myPlayer?.id),
    [game.players, myPlayer]
  );

  const currentPlayer = game.players.find((p) => p.id === game.currentTurnPlayerId);
  const winner = game.winnerId ? game.players.find((p) => p.id === game.winnerId) : null;

  const aliveTargets = useMemo(
    () => game.players.filter((p) => !p.eliminated && p.id !== viewerId),
    [game.players, viewerId]
  );

  const { permissions } = game;

  function findName(id: string | null | undefined): string {
    if (!id) return "";
    return game.players.find((p) => p.id === id)?.name ?? "Jogador";
  }

  async function handleActionClick(action: ActionType) {
    if (busy) return;
    const meta = ACTION_METADATA[action];
    if (meta.requiresTarget) {
      if (aliveTargets.length === 1) {
        await onCommand({ kind: "DECLARE_ACTION", action, targetId: aliveTargets[0].id });
        setSelectedAction(null);
      } else {
        setSelectedAction((prev) => (prev === action ? null : action));
      }
      return;
    }
    setSelectedAction(null);
    await onCommand({ kind: "DECLARE_ACTION", action, targetId: null });
  }

  async function handleTargetConfirm(target: PublicPlayerView) {
    if (!selectedAction || busy) return;
    const action = selectedAction;
    setSelectedAction(null);
    await onCommand({ kind: "DECLARE_ACTION", action, targetId: target.id });
  }

  function toggleExchangeCard(cardId: string, keepCount: number) {
    setExchangePicked((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= keepCount) {
        return [...prev.slice(1), cardId];
      }
      return [...prev, cardId];
    });
  }

  function renderCenterAnnouncement() {
    if (game.phase === "GAME_OVER" && winner) {
      return (
        <div className="mx-auto max-w-md rounded-lg border border-[#d4ab5f]/60 bg-[#14110d]/95 p-5 text-center shadow-2xl">
          <Trophy className="mx-auto h-9 w-9 text-[#d4ab5f]" />
          <p className="mt-2 font-mono text-[10px] tracking-[0.24em] text-[#c8a055] uppercase">
            Fim de Partida • Turno {game.turnNumber}
          </p>
          <h2 className="font-display mt-1 text-3xl font-bold text-[#f4ecdc]">
            {winner.name} tomou a Corte
          </h2>
          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onRematch()}
              className="btn-brass mt-4 inline-flex items-center gap-2 rounded px-5 py-2.5 text-xs font-bold tracking-wide disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Jogar Revanche
            </button>
          )}
        </div>
      );
    }

    if (game.phase === "ACTION_REACTION" && game.pendingAction) {
      const pa = game.pendingAction;
      const actorName = findName(pa.actorId);
      const targetName = pa.targetId ? findName(pa.targetId) : null;
      return (
        <div className="w-full max-w-xl rounded-lg border border-[#d4ab5f]/55 bg-[#16130f]/95 px-5 py-4 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] text-[#d4ab5f] uppercase">
                {pa.challengeResolved ? "Janela de Bloqueio" : "Ação Declarada"}
              </p>
              <p className="font-display mt-0.5 text-xl font-bold leading-snug text-[#f4ecdc]">
                {actorName} declarou <span className="text-[#e2be76]">{actionLabel(pa.type)}</span>
                {targetName ? ` contra ${targetName}` : ""}
              </p>
              {pa.claimedRole && (
                <p className="mt-0.5 text-xs text-[#b7aa92]">
                  Reivindicando: <strong className="text-[#f3ead8]">{roleLabel(pa.claimedRole)}</strong>
                </p>
              )}
            </div>
            {game.phaseExpiresAt && (
              <span className="shrink-0 rounded border border-[#c8a055]/40 bg-[#0d0c09] px-2.5 py-1 font-mono text-sm font-bold text-[#e2be76]">
                {secondsLeft}s
              </span>
            )}
          </div>
        </div>
      );
    }

    if (game.phase === "BLOCK_REACTION" && game.pendingAction?.block) {
      const block = game.pendingAction.block;
      return (
        <div className="w-full max-w-xl rounded-lg border border-[#c9597e]/55 bg-[#1b1115]/95 px-5 py-4 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] text-[#e382a3] uppercase">
                Bloqueio Declarado
              </p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#f4ecdc]">
                {findName(block.blockerId)} bloqueou como{" "}
                <span className="text-[#f09db9]">{roleLabel(block.claimedRole)}</span>
              </p>
              <p className="mt-0.5 text-xs text-[#ccb7be]">
                Conteste se suspeitar de blefe, ou permita para encerrar o turno.
              </p>
            </div>
            {game.phaseExpiresAt && (
              <span className="shrink-0 rounded border border-[#e382a3]/40 bg-[#0d0c09] px-2.5 py-1 font-mono text-sm font-bold text-[#f09db9]">
                {secondsLeft}s
              </span>
            )}
          </div>
        </div>
      );
    }

    if (game.phase === "CHOOSE_LOSE_INFLUENCE" && game.pendingLoss) {
      return (
        <div className="w-full max-w-xl rounded-lg border border-[#b84040]/60 bg-[#1e1010]/95 px-5 py-4 shadow-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#e07070]" />
              <p className="font-display text-lg font-bold text-[#f5dede]">
                {findName(game.pendingLoss.playerId)} deve revelar uma influência.
              </p>
            </div>
            {game.phaseExpiresAt && (
              <span className="font-mono text-sm font-bold text-[#e07070]">{secondsLeft}s</span>
            )}
          </div>
        </div>
      );
    }

    if (game.phase === "AMBASSADOR_EXCHANGE" && game.pendingExchange) {
      return (
        <div className="w-full max-w-xl rounded-lg border border-[#56a882]/50 bg-[#101c16]/95 px-5 py-4 shadow-xl">
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-lg font-bold text-[#d8f2e5]">
              {findName(game.pendingExchange.playerId)} está trocando cartas no Baralho da Corte...
            </p>
            {game.phaseExpiresAt && (
              <span className="font-mono text-sm font-bold text-[#6ec49c]">{secondsLeft}s</span>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-xl rounded-lg border border-[#c8a055]/30 bg-[#12100d]/90 px-5 py-3.5 text-center shadow-lg">
        <p className="font-mono text-[10px] tracking-[0.22em] text-[#a99d88] uppercase">
          Turno #{game.turnNumber} {game.phaseExpiresAt ? `• ${secondsLeft}s` : ""}
        </p>
        <p className="font-display mt-0.5 text-xl font-bold text-[#f3ead8]">
          {permissions.isMyTurn ? (
            <span className="text-[#e2be76]">Sua vez — escolha uma jogada na mesa</span>
          ) : (
            <>
              Aguardando jogada de <span className="text-[#e2be76]">{currentPlayer?.name}</span>
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {isSpectator && (
        <div className="flex items-center gap-2 rounded border border-[#7ea7d8]/35 bg-[#121a24] px-4 py-2.5 text-xs text-[#c3daf5]">
          <Eye className="h-4 w-4 shrink-0 text-[#7ea7d8]" />
          Assistindo como <strong>Espectador</strong> — todas as cartas ocultas permanecem
          protegidas pelo servidor.
        </div>
      )}

      {/* A MESA DE FELTRO ESCURO */}
      <div className="table-felt relative rounded-2xl p-4 sm:p-6">
        {/* Assentos dos Adversários ao redor do topo */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {opponents.map((player) => {
            const isTurn = player.id === game.currentTurnPlayerId && game.phase !== "GAME_OVER";
            const isTargetCandidate =
              selectedAction !== null && !player.eliminated && player.id !== viewerId;

            return (
              <div
                key={player.id}
                onClick={isTargetCandidate ? () => void handleTargetConfirm(player) : undefined}
                className={`relative rounded-lg border p-3.5 transition ${
                  player.eliminated
                    ? "border-white/5 bg-black/35 opacity-55"
                    : isTargetCandidate
                      ? "cursor-pointer border-[#d96b6b] bg-[#2c1213]/85 ring-2 ring-[#d96b6b]/70"
                      : isTurn
                        ? "border-[#e2be76]/80 bg-[#181510]/90 shadow-[0_0_24px_rgba(200,160,85,0.18)]"
                        : "border-[#c8a055]/22 bg-[#13120f]/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {player.isBot ? (
                      <Bot className="h-3.5 w-3.5 shrink-0 text-[#c8a055]" />
                    ) : (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          player.eliminated
                            ? "bg-[#574f44]"
                            : isTurn
                              ? "bg-[#e2be76] animate-pulse"
                              : "bg-[#5fb882]"
                        }`}
                      />
                    )}
                    <span className="font-display truncate text-base font-bold text-[#f3ead8]">
                      {player.name}
                    </span>
                  </div>
                  <CoinBadge count={player.coins} />
                </div>

                <div className="mt-3 flex items-end justify-between gap-2">
                  <div className="flex gap-2">
                    {player.cards.map((card) => (
                      <RoleCard
                        key={card.id}
                        role={card.role}
                        revealed={card.revealed}
                        size="sm"
                      />
                    ))}
                  </div>

                  {isTargetCandidate && (
                    <span className="btn-crimson rounded px-2.5 py-1 text-[11px] font-bold">
                      Alvo
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Centro Físico da Mesa: Pilha do Baralho + Tesouro + Anúncio Central */}
        <div className="my-6 flex flex-col items-center gap-5 border-y border-[#c8a055]/15 py-6">
          <div className="flex flex-wrap items-center justify-center gap-8">
            {/* Pilha de cartas físicas do Baralho da Corte */}
            <div className="flex items-center gap-3.5">
              <div className="relative h-[88px] w-[58px]">
                {game.deckCount > 2 && (
                  <div className="absolute left-1 top-1 h-full w-full rounded-[6px] border border-[#c8a055]/35 bg-[#12100d]" />
                )}
                {game.deckCount > 0 ? (
                  <div className="relative h-full w-full overflow-hidden rounded-[6px] border border-[#c8a055]/60 shadow-lg">
                    <img
                      src="/cards/card-back.jpg"
                      alt="Baralho da Corte"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-[6px] border border-dashed border-[#c8a055]/30 text-[10px] text-[#8d816d]">
                    Vazio
                  </div>
                )}
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.2em] text-[#9b8f79] uppercase">
                  Baralho da Corte
                </div>
                <div className="font-display text-2xl font-bold text-[#f3ead8]">
                  {game.deckCount} <span className="text-sm font-normal text-[#a99d88]">cartas</span>
                </div>
              </div>
            </div>

            <div className="hidden h-10 w-px bg-[#c8a055]/20 sm:block" />

            {/* Tesouro de Moedas */}
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-12 w-12 items-center justify-center">
                <span className="coin-token absolute -left-1 top-1 h-8 w-8 rounded-full opacity-80" />
                <span className="coin-token relative h-9 w-9 rounded-full" />
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.2em] text-[#9b8f79] uppercase">
                  Tesouro Central
                </div>
                <div className="font-display text-2xl font-bold text-[#e2be76]">
                  {game.treasury}{" "}
                  <span className="text-sm font-normal text-[#a99d88]">moedas</span>
                </div>
              </div>
            </div>
          </div>

          {renderCenterAnnouncement()}

          {/* Barra de Reação integrada ao centro da mesa */}
          <AnimatePresence>
            {(permissions.canPass ||
              permissions.canChallenge ||
              permissions.validBlockRoles.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="flex flex-wrap items-center justify-center gap-2.5 pt-1"
              >
                {permissions.canPass && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onCommand({ kind: "PASS" })}
                    className="btn-ink inline-flex items-center gap-1.5 rounded border-[#5fb882]/45 px-4 py-2.5 text-xs font-bold text-[#bce8ce] transition disabled:opacity-50"
                  >
                    <Check className="h-4 w-4 text-[#5fb882]" />
                    Permitir
                  </button>
                )}

                {permissions.canChallenge && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void onCommand({
                        kind:
                          game.phase === "BLOCK_REACTION"
                            ? "CHALLENGE_BLOCK"
                            : "CHALLENGE_ACTION",
                      })
                    }
                    className="btn-crimson inline-flex items-center gap-1.5 rounded px-5 py-2.5 text-xs font-bold tracking-wide transition disabled:opacity-50"
                  >
                    <Swords className="h-4 w-4" />
                    {game.phase === "BLOCK_REACTION" ? "Contestar Bloqueio" : "Contestar Blefe"}
                  </button>
                )}

                {permissions.validBlockRoles.map((role: Role) => (
                  <button
                    key={role}
                    type="button"
                    disabled={busy}
                    onClick={() => void onCommand({ kind: "DECLARE_BLOCK", role })}
                    className="btn-brass inline-flex items-center gap-1.5 rounded px-4 py-2.5 text-xs font-bold transition disabled:opacity-50"
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Bloquear com {roleLabel(role)}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Assento do Jogador Local: Cartas em Destaque + Console de Ações */}
        {myPlayer && (
          <div className="flex flex-col gap-6 pt-1 lg:flex-row lg:items-end lg:justify-between">
            {/* Mão física do jogador */}
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-end">
              <div className="flex items-end gap-3">
                {myPlayer.cards.map((card, idx) => (
                  <RoleCard
                    key={card.id}
                    role={card.role}
                    revealed={card.revealed}
                    size="lg"
                    tilt={idx === 0 ? "left" : "right"}
                    selectable={permissions.mustChooseInfluenceLoss && !card.revealed}
                    onClick={
                      permissions.mustChooseInfluenceLoss && !card.revealed
                        ? () => void onCommand({ kind: "CHOOSE_LOSE", cardId: card.id })
                        : undefined
                    }
                  />
                ))}
              </div>

              <div className="pb-1 text-center sm:text-left">
                <p className="font-mono text-[10px] tracking-[0.22em] text-[#a99d88] uppercase">
                  Sua Influência
                </p>
                <div className="font-display text-2xl font-bold text-[#f4ecdc]">
                  {myPlayer.name}
                </div>
                <div className="mt-2">
                  <CoinBadge count={myPlayer.coins} large />
                </div>
                {myPlayer.eliminated && (
                  <p className="mt-2 text-xs font-semibold text-[#e07070]">
                    Eliminado da Corte
                  </p>
                )}
              </div>
            </div>

            {/* Console de Ações dividido em Gerais vs Personagens */}
            {!myPlayer.eliminated && game.phase !== "GAME_OVER" && (
              <div className="w-full lg:max-w-[460px]">
                {permissions.mustCoup && (
                  <div className="mb-3 rounded border border-[#b84040]/60 bg-[#3a1213]/80 px-3 py-2 text-xs font-semibold text-[#f5d3d3]">
                    Você possui 10+ moedas: é obrigatório aplicar um Golpe de Estado.
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 font-mono text-[10px] tracking-[0.2em] text-[#9b8f79] uppercase">
                      Ações Gerais
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {GENERAL_ACTIONS.map((action) => {
                        const meta = ACTION_METADATA[action];
                        const allowed = permissions.allowedActions.includes(action);
                        const active = selectedAction === action;
                        return (
                          <button
                            key={action}
                            type="button"
                            disabled={!allowed || busy}
                            onClick={() => void handleActionClick(action)}
                            title={meta.description}
                            className={`rounded border px-2.5 py-2 text-left transition ${
                              active
                                ? "border-[#d96b6b] bg-[#3a1415] text-[#f5dede]"
                                : allowed
                                  ? "border-[#c8a055]/35 bg-[#181511] text-[#f3ead8] hover:border-[#e2be76] hover:bg-[#231f19]"
                                  : "cursor-not-allowed border-white/5 bg-[#100f0c]/60 text-[#665d4f] opacity-55"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">{meta.name}</span>
                              {meta.cost > 0 && (
                                <span className="font-mono text-[10px] text-[#e2be76]">
                                  -{meta.cost}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10px] text-[#9b8f79]">
                              {action === "INCOME"
                                ? "+1 moeda"
                                : action === "FOREIGN_AID"
                                  ? "+2 moedas"
                                  : "Elimina 1"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-mono text-[10px] tracking-[0.2em] text-[#9b8f79] uppercase">
                      Ações de Personagem (Pode Blefar)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {CHARACTER_ACTIONS.map(({ action, stripe }) => {
                        const meta = ACTION_METADATA[action];
                        const allowed = permissions.allowedActions.includes(action);
                        const active = selectedAction === action;
                        return (
                          <button
                            key={action}
                            type="button"
                            disabled={!allowed || busy}
                            onClick={() => void handleActionClick(action)}
                            title={meta.description}
                            style={{ borderLeftColor: allowed ? stripe : undefined }}
                            className={`rounded border border-l-[3px] px-3 py-2 text-left transition ${
                              active
                                ? "border-[#d96b6b] bg-[#3a1415] text-[#f5dede]"
                                : allowed
                                  ? "border-[#c8a055]/30 bg-[#181511] text-[#f3ead8] hover:border-[#e2be76] hover:bg-[#231f19]"
                                  : "cursor-not-allowed border-white/5 bg-[#100f0c]/60 text-[#665d4f] opacity-55"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">{meta.name}</span>
                              {meta.cost > 0 && (
                                <span className="font-mono text-[10px] text-[#e2be76]">
                                  -{meta.cost}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10px] text-[#a99d88]">
                              {meta.claimedRole ? roleLabel(meta.claimedRole) : ""}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {selectedAction && (
                  <div className="mt-3 rounded border border-[#d96b6b]/50 bg-[#2b1112]/90 p-3 text-xs text-[#f5dede]">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        Escolha o alvo de <strong>{actionLabel(selectedAction)}</strong>:
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedAction(null)}
                        className="text-[#c9b2b2] underline hover:text-white"
                      >
                        Cancelar
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {aliveTargets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTargetConfirm(t)}
                          className="btn-crimson rounded px-3 py-1.5 text-xs font-bold"
                        >
                          {t.name} ({t.coins})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Escolher Carta para Revelar */}
      {permissions.mustChooseInfluenceLoss && myPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]">
          <div className="court-panel max-w-lg rounded-lg border-[#b84040]/50 p-6 text-center">
            <p className="font-mono text-[10px] tracking-[0.22em] text-[#e07070] uppercase">
              Influência Perdida
            </p>
            <h3 className="font-display mt-1 text-2xl font-bold text-[#f4ecdc]">
              Qual carta você vai revelar?
            </h3>
            <p className="mt-1 text-xs text-[#b7aa92]">
              A carta selecionada ficará virada para cima e fora de jogo.
            </p>
            <div className="mt-6 flex justify-center gap-5">
              {myPlayer.cards
                .filter((c) => !c.revealed)
                .map((card) => (
                  <RoleCard
                    key={card.id}
                    role={card.role}
                    size="lg"
                    selectable={!busy}
                    onClick={() => void onCommand({ kind: "CHOOSE_LOSE", cardId: card.id })}
                  />
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Troca do Embaixador */}
      {permissions.mustChooseExchange && game.pendingExchange?.options && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]">
          <div className="court-panel max-w-2xl rounded-lg border-[#56a882]/50 p-6 text-center">
            <p className="font-mono text-[10px] tracking-[0.22em] text-[#6ec49c] uppercase">
              Embaixador
            </p>
            <h3 className="font-display mt-1 text-2xl font-bold text-[#f4ecdc]">
              Escolha {game.pendingExchange.keepCount} carta(s) para manter
            </h3>
            <p className="mt-1 text-xs text-[#b7aa92]">
              As outras 2 cartas retornarão embaralhadas ao Baralho da Corte.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3.5">
              {game.pendingExchange.options.map((card) => (
                <RoleCard
                  key={card.id}
                  role={card.role}
                  size="md"
                  selectable={!busy}
                  selected={exchangePicked.includes(card.id)}
                  onClick={() => toggleExchangeCard(card.id, game.pendingExchange!.keepCount)}
                />
              ))}
            </div>

            <div className="mt-6 flex justify-center">
              <button
                type="button"
                disabled={busy || exchangePicked.length !== game.pendingExchange.keepCount}
                onClick={() =>
                  void onCommand({
                    kind: "RESOLVE_EXCHANGE",
                    keepCardIds: exchangePicked,
                  })
                }
                className="btn-brass rounded px-6 py-2.5 text-sm font-bold disabled:opacity-40"
              >
                Confirmar Escolha ({exchangePicked.length}/{game.pendingExchange.keepCount})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
