import {
  ACTION_METADATA,
  ASSASSINATE_COST,
  COPIES_PER_ROLE,
  COUP_COST,
  MANDATORY_COUP_COINS,
} from "./constants";
import type { RandomFn } from "./deck";
import { getAliveCards, getCurrentPlayer, getEligibleReactors } from "./gameEngine";
import type { ActionType, GameState, PlayerState, Role } from "./types";

export type BotMove =
  | { type: "ACTION"; action: ActionType; targetId?: string | null }
  | { type: "PASS" }
  | { type: "CHALLENGE_ACTION" }
  | { type: "BLOCK"; role: Role }
  | { type: "CHALLENGE_BLOCK" }
  | { type: "CHOOSE_LOSE"; cardId: string }
  | { type: "EXCHANGE"; keepCardIds: string[] };

const ROLE_PRIORITY: Record<Role, number> = {
  DUKE: 5,
  ASSASSIN: 4,
  CAPTAIN: 4,
  CONTESSA: 3,
  AMBASSADOR: 2,
};

function countKnownCopiesOfRole(state: GameState, bot: PlayerState, role: Role): number {
  let count = 0;
  for (const p of state.players) {
    for (const c of p.cards) {
      if (c.role === role && (c.revealed || p.id === bot.id)) {
        count += 1;
      }
    }
  }
  return count;
}

function pickStrongestTarget(opponents: PlayerState[], preferRich = false): PlayerState {
  const sorted = [...opponents].sort((a, b) => {
    if (preferRich && b.coins !== a.coins) {
      return b.coins - a.coins;
    }
    const aAlive = getAliveCards(a).length;
    const bAlive = getAliveCards(b).length;
    if (bAlive !== aAlive) return bAlive - aAlive;
    return b.coins - a.coins;
  });
  return sorted[0];
}

export function decideBotMove(
  state: GameState,
  botId: string,
  rng: RandomFn = Math.random
): BotMove | null {
  if (state.phase === "GAME_OVER") return null;

  const bot = state.players.find((p) => p.id === botId);
  if (!bot || bot.eliminated || !bot.isBot) return null;

  const myAliveCards = getAliveCards(bot);
  const hasRole = (role: Role) => myAliveCards.some((c) => c.role === role);
  const opponents = state.players.filter((p) => !p.eliminated && p.id !== bot.id);

  if (state.phase === "CHOOSE_LOSE_INFLUENCE" && state.pendingLoss?.playerId === bot.id) {
    const sorted = [...myAliveCards].sort((a, b) => ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role]);
    return { type: "CHOOSE_LOSE", cardId: sorted[0].id };
  }

  if (state.phase === "AMBASSADOR_EXCHANGE" && state.pendingExchange?.playerId === bot.id) {
    const pool = [...myAliveCards, ...state.pendingExchange.drawnCards];
    const ranked = [...pool].sort((a, b) => {
      const bonusA = a.role === "ASSASSIN" && bot.coins >= 3 ? 2 : 0;
      const bonusB = b.role === "ASSASSIN" && bot.coins >= 3 ? 2 : 0;
      return ROLE_PRIORITY[b.role] + bonusB - (ROLE_PRIORITY[a.role] + bonusA);
    });
    const keepCardIds = ranked.slice(0, state.pendingExchange.keepCount).map((c) => c.id);
    return { type: "EXCHANGE", keepCardIds };
  }

  if (state.phase === "TURN_ACTION" && getCurrentPlayer(state).id === bot.id) {
    if (opponents.length === 0) return null;

    // 10+ moedas: Golpe obrigatório
    if (bot.coins >= MANDATORY_COUP_COINS) {
      return { type: "ACTION", action: "COUP", targetId: pickStrongestTarget(opponents).id };
    }

    // 7+ moedas: Golpe estratégico na maioria das vezes
    if (bot.coins >= COUP_COST && rng() < 0.85) {
      return { type: "ACTION", action: "COUP", targetId: pickStrongestTarget(opponents).id };
    }

    // Assassinar se tem carta (ou blefe raro) e 3+ moedas
    if (bot.coins >= ASSASSINATE_COST && (hasRole("ASSASSIN") || rng() < 0.1)) {
      return {
        type: "ACTION",
        action: "ASSASSINATE",
        targetId: pickStrongestTarget(opponents).id,
      };
    }

    // Taxar com Duque (real ou blefe clássico)
    if (hasRole("DUKE") || (rng() < 0.22 && countKnownCopiesOfRole(state, bot, "DUKE") < 3)) {
      return { type: "ACTION", action: "TAX" };
    }

    // Extorquir se houver alvo com moedas
    const richOpponents = opponents.filter((o) => o.coins >= 1);
    if (
      richOpponents.length > 0 &&
      (hasRole("CAPTAIN") || (rng() < 0.14 && countKnownCopiesOfRole(state, bot, "CAPTAIN") < 3))
    ) {
      return {
        type: "ACTION",
        action: "STEAL",
        targetId: pickStrongestTarget(richOpponents, true).id,
      };
    }

    // Trocar com Embaixador
    if (hasRole("AMBASSADOR") && rng() < 0.4) {
      return { type: "ACTION", action: "EXCHANGE" };
    }

    // Ajuda externa vs Renda
    if (rng() < 0.55) {
      return { type: "ACTION", action: "FOREIGN_AID" };
    }
    return { type: "ACTION", action: "INCOME" };
  }

  if (state.phase === "ACTION_REACTION" && state.pendingAction) {
    const eligible = getEligibleReactors(state);
    if (!eligible.includes(bot.id) || state.pendingAction.passedPlayerIds.includes(bot.id)) {
      return null;
    }

    const pending = state.pendingAction;
    const meta = ACTION_METADATA[pending.type];

    // Contagem perfeita de cartas: se todas as 3 cópias já estão visíveis, contesta imediatamente!
    if (
      !pending.challengeResolved &&
      meta.challengeable &&
      pending.claimedRole &&
      countKnownCopiesOfRole(state, bot, pending.claimedRole) >= COPIES_PER_ROLE
    ) {
      return { type: "CHALLENGE_ACTION" };
    }

    // Se for alvo de Assassinato
    if (pending.type === "ASSASSINATE" && pending.targetId === bot.id) {
      if (hasRole("CONTESSA")) {
        return { type: "BLOCK", role: "CONTESSA" };
      }
      // Se só resta 1 carta, vale blefar Condessa ou contestar já que não fazer nada é morte certa
      if (myAliveCards.length === 1) {
        if (!pending.challengeResolved && rng() < 0.35) {
          return { type: "CHALLENGE_ACTION" };
        }
        if (rng() < 0.55) {
          return { type: "BLOCK", role: "CONTESSA" };
        }
      } else if (!pending.challengeResolved && rng() < 0.18) {
        return { type: "CHALLENGE_ACTION" };
      }
      return { type: "PASS" };
    }

    // Se for alvo de Extorsão
    if (pending.type === "STEAL" && pending.targetId === bot.id) {
      if (hasRole("CAPTAIN")) return { type: "BLOCK", role: "CAPTAIN" };
      if (hasRole("AMBASSADOR")) return { type: "BLOCK", role: "AMBASSADOR" };
      if (rng() < 0.14) return { type: "BLOCK", role: rng() < 0.5 ? "CAPTAIN" : "AMBASSADOR" };
      if (!pending.challengeResolved && rng() < 0.15) return { type: "CHALLENGE_ACTION" };
      return { type: "PASS" };
    }

    // Ajuda externa: bloqueia se tem Duque (ou blefe ocasional)
    if (pending.type === "FOREIGN_AID") {
      if (hasRole("DUKE") && rng() < 0.85) {
        return { type: "BLOCK", role: "DUKE" };
      }
      if (rng() < 0.08 && countKnownCopiesOfRole(state, bot, "DUKE") < 3) {
        return { type: "BLOCK", role: "DUKE" };
      }
      return { type: "PASS" };
    }

    // Contestação ocasional de outras ações de personagem
    if (!pending.challengeResolved && meta.challengeable && pending.claimedRole) {
      const known = countKnownCopiesOfRole(state, bot, pending.claimedRole);
      const suspicion = known === 2 ? 0.35 : 0.1;
      if (rng() < suspicion) {
        return { type: "CHALLENGE_ACTION" };
      }
    }

    return { type: "PASS" };
  }

  if (state.phase === "BLOCK_REACTION" && state.pendingAction?.block) {
    const eligible = getEligibleReactors(state);
    const block = state.pendingAction.block;
    if (!eligible.includes(bot.id) || block.passedPlayerIds.includes(bot.id)) {
      return null;
    }

    if (countKnownCopiesOfRole(state, bot, block.claimedRole) >= COPIES_PER_ROLE) {
      return { type: "CHALLENGE_BLOCK" };
    }

    if (state.pendingAction.actorId === bot.id) {
      const known = countKnownCopiesOfRole(state, bot, block.claimedRole);
      const suspicion = known === 2 ? 0.4 : 0.16;
      if (rng() < suspicion) {
        return { type: "CHALLENGE_BLOCK" };
      }
    }

    return { type: "PASS" };
  }

  return null;
}
