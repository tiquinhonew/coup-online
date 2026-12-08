import {
  ACTION_METADATA,
  ASSASSINATE_COST,
  COUP_COST,
  DEFAULT_REACTION_TIMEOUT_SEC,
  DEFAULT_TURN_TIMEOUT_SEC,
  FOREIGN_AID_AMOUNT,
  INCOME_AMOUNT,
  INITIAL_COINS,
  MANDATORY_COUP_COINS,
  STEAL_MAX_AMOUNT,
  TAX_AMOUNT,
  TREASURY_TOTAL,
  TWO_PLAYER_FIRST_COINS,
  actionLabel,
  roleLabel,
} from "./constants";
import { createInitialDeck, drawFromDeck, returnCardsToDeck, type RandomFn } from "./deck";
import type {
  ActionType,
  GameConfig,
  GameLogEntry,
  GameState,
  InfluenceCard,
  InfluenceLossReason,
  PlayerState,
  PostLossStep,
  Role,
} from "./types";

export class EngineError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}

export interface InitialPlayerInput {
  id: string;
  name: string;
  isBot?: boolean;
}

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function appendLog(
  state: GameState,
  now: number,
  entry: Omit<GameLogEntry, "id" | "turn" | "timestamp">
): void {
  const id = `log-${state.turnNumber}-${state.logs.length + 1}-${now}`;
  state.logs.push({
    id,
    turn: state.turnNumber,
    timestamp: now,
    ...entry,
  });
  if (state.logs.length > 120) {
    state.logs = state.logs.slice(-120);
  }
}

function getPlayer(state: GameState, playerId: string): PlayerState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    throw new EngineError("PLAYER_NOT_FOUND", "Jogador não encontrado na partida.");
  }
  return player;
}

export function getAliveCards(player: PlayerState): InfluenceCard[] {
  return player.cards.filter((c) => !c.revealed);
}

export function getAlivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.eliminated);
}

export function getCurrentPlayer(state: GameState): PlayerState {
  return state.players[state.currentTurnIndex];
}

function giveCoinsFromTreasury(state: GameState, player: PlayerState, amount: number): number {
  const actual = Math.min(amount, state.treasury);
  state.treasury -= actual;
  player.coins += actual;
  return actual;
}

function payCoinsToTreasury(state: GameState, player: PlayerState, amount: number): void {
  if (player.coins < amount) {
    throw new EngineError("INSUFFICIENT_COINS", `Moedas insuficientes (necessário: ${amount}).`);
  }
  player.coins -= amount;
  state.treasury += amount;
}

function checkWinner(state: GameState, now: number): boolean {
  const alive = getAlivePlayers(state);
  if (alive.length <= 1) {
    const winner = alive[0] ?? null;
    state.phase = "GAME_OVER";
    state.winnerId = winner ? winner.id : null;
    state.pendingAction = null;
    state.pendingLoss = null;
    state.pendingExchange = null;
    state.phaseStartedAt = now;
    state.phaseExpiresAt = null;
    if (winner) {
      appendLog(state, now, {
        kind: "WIN",
        actorId: winner.id,
        message: `${winner.name} venceu a partida e tomou o controle da Corte!`,
      });
    }
    return true;
  }
  return false;
}

function advanceTurn(state: GameState, now: number): GameState {
  if (checkWinner(state, now)) {
    return state;
  }

  const total = state.players.length;
  let nextIdx = (state.currentTurnIndex + 1) % total;
  let guard = 0;
  while (state.players[nextIdx].eliminated && guard < total) {
    nextIdx = (nextIdx + 1) % total;
    guard += 1;
  }

  state.currentTurnIndex = nextIdx;
  state.turnNumber += 1;
  state.phase = "TURN_ACTION";
  state.pendingAction = null;
  state.pendingLoss = null;
  state.pendingExchange = null;
  state.phaseStartedAt = now;
  state.phaseExpiresAt = now + state.config.turnTimeoutSec * 1000;
  return state;
}

export function getEligibleReactors(state: GameState): string[] {
  if (state.phase === "ACTION_REACTION" && state.pendingAction) {
    const pending = state.pendingAction;
    if (pending.challengeResolved) {
      if (!pending.targetId) return [];
      const target = state.players.find((p) => p.id === pending.targetId);
      return target && !target.eliminated ? [target.id] : [];
    }
    return state.players
      .filter((p) => !p.eliminated && p.id !== pending.actorId)
      .map((p) => p.id);
  }

  if (state.phase === "BLOCK_REACTION" && state.pendingAction?.block) {
    const blockerId = state.pendingAction.block.blockerId;
    return state.players
      .filter((p) => !p.eliminated && p.id !== blockerId)
      .map((p) => p.id);
  }

  return [];
}

function swapProvenCard(
  state: GameState,
  player: PlayerState,
  role: Role,
  rng: RandomFn
): void {
  const cardIndex = player.cards.findIndex((c) => !c.revealed && c.role === role);
  if (cardIndex === -1) return;

  const [revealedCard] = player.cards.splice(cardIndex, 1);
  state.deck = returnCardsToDeck(state.deck, [revealedCard], rng);
  const { drawn, remaining } = drawFromDeck(state.deck, 1);
  state.deck = remaining;
  if (drawn[0]) {
    player.cards.push(drawn[0]);
  }
}

function requestInfluenceLoss(
  state: GameState,
  playerId: string,
  reason: InfluenceLossReason,
  nextStep: PostLossStep,
  now: number
): GameState {
  const player = getPlayer(state, playerId);
  const aliveCards = getAliveCards(player);

  if (aliveCards.length === 0) {
    return continueAfterInfluenceLoss(state, nextStep, now);
  }

  if (aliveCards.length === 1) {
    const onlyCard = aliveCards[0];
    onlyCard.revealed = true;
    player.eliminated = true;
    appendLog(state, now, {
      kind: "LOSS",
      actorId: player.id,
      role: onlyCard.role,
      message: `${player.name} perdeu sua última influência (${roleLabel(onlyCard.role)}) e foi eliminado.`,
    });
    if (checkWinner(state, now)) {
      return state;
    }
    return continueAfterInfluenceLoss(state, nextStep, now);
  }

  state.phase = "CHOOSE_LOSE_INFLUENCE";
  state.pendingLoss = {
    playerId,
    reason,
    nextStep,
  };
  state.phaseStartedAt = now;
  state.phaseExpiresAt = now + state.config.reactionTimeoutSec * 1000;
  return state;
}

function continueAfterInfluenceLoss(
  state: GameState,
  nextStep: PostLossStep,
  now: number
): GameState {
  if (checkWinner(state, now)) {
    return state;
  }

  state.pendingLoss = null;

  if (nextStep === "END_TURN") {
    return advanceTurn(state, now);
  }

  if (nextStep === "APPLY_ASSASSINATION_DIRECT") {
    const pending = state.pendingAction;
    if (!pending || !pending.targetId) {
      return advanceTurn(state, now);
    }
    const target = getPlayer(state, pending.targetId);
    if (target.eliminated) {
      return advanceTurn(state, now);
    }
    appendLog(state, now, {
      kind: "ACTION",
      actorId: pending.actorId,
      targetId: target.id,
      role: "ASSASSIN",
      message: `O assassinato prossegue contra ${target.name}.`,
    });
    return requestInfluenceLoss(state, target.id, "ASSASSINATE", "END_TURN", now);
  }

  if (nextStep === "OPEN_BLOCK_WINDOW") {
    const pending = state.pendingAction;
    if (!pending || !pending.targetId) {
      return advanceTurn(state, now);
    }
    const target = getPlayer(state, pending.targetId);
    if (target.eliminated) {
      return advanceTurn(state, now);
    }
    pending.challengeResolved = true;
    pending.passedPlayerIds = [];
    pending.block = null;
    state.phase = "ACTION_REACTION";
    state.phaseStartedAt = now;
    state.phaseExpiresAt = now + state.config.reactionTimeoutSec * 1000;
    appendLog(state, now, {
      kind: "SYSTEM",
      targetId: target.id,
      message: `${target.name} ainda pode tentar bloquear a ação.`,
    });
    return state;
  }

  return resolvePendingAction(state, now);
}

function resolvePendingAction(state: GameState, now: number): GameState {
  const pending = state.pendingAction;
  if (!pending) {
    return advanceTurn(state, now);
  }

  const actor = getPlayer(state, pending.actorId);
  if (actor.eliminated) {
    return advanceTurn(state, now);
  }

  switch (pending.type) {
    case "FOREIGN_AID": {
      const gained = giveCoinsFromTreasury(state, actor, FOREIGN_AID_AMOUNT);
      appendLog(state, now, {
        kind: "ACTION",
        actorId: actor.id,
        message: `${actor.name} recebeu +${gained} moedas por Ajuda Externa.`,
      });
      return advanceTurn(state, now);
    }

    case "TAX": {
      const gained = giveCoinsFromTreasury(state, actor, TAX_AMOUNT);
      appendLog(state, now, {
        kind: "ACTION",
        actorId: actor.id,
        role: "DUKE",
        message: `${actor.name} coletou +${gained} moedas taxando como Duque.`,
      });
      return advanceTurn(state, now);
    }

    case "STEAL": {
      if (!pending.targetId) return advanceTurn(state, now);
      const target = getPlayer(state, pending.targetId);
      if (target.eliminated) return advanceTurn(state, now);

      const stolen = Math.min(STEAL_MAX_AMOUNT, target.coins);
      target.coins -= stolen;
      actor.coins += stolen;
      appendLog(state, now, {
        kind: "ACTION",
        actorId: actor.id,
        targetId: target.id,
        role: "CAPTAIN",
        message:
          stolen > 0
            ? `${actor.name} extorquiu ${stolen} moeda(s) de ${target.name}.`
            : `${actor.name} tentou extorquir ${target.name}, mas o alvo não tinha moedas.`,
      });
      return advanceTurn(state, now);
    }

    case "ASSASSINATE": {
      if (!pending.targetId) return advanceTurn(state, now);
      const target = getPlayer(state, pending.targetId);
      if (target.eliminated) return advanceTurn(state, now);

      appendLog(state, now, {
        kind: "ACTION",
        actorId: actor.id,
        targetId: target.id,
        role: "ASSASSIN",
        message: `${actor.name} executou o assassinato contra ${target.name}!`,
      });
      return requestInfluenceLoss(state, target.id, "ASSASSINATE", "END_TURN", now);
    }

    case "EXCHANGE": {
      const aliveCount = getAliveCards(actor).length;
      const { drawn, remaining } = drawFromDeck(state.deck, 2);
      state.deck = remaining;
      state.phase = "AMBASSADOR_EXCHANGE";
      state.pendingExchange = {
        playerId: actor.id,
        drawnCards: drawn,
        keepCount: aliveCount,
      };
      state.phaseStartedAt = now;
      state.phaseExpiresAt = now + state.config.reactionTimeoutSec * 1000;
      appendLog(state, now, {
        kind: "EXCHANGE",
        actorId: actor.id,
        role: "AMBASSADOR",
        message: `${actor.name} comprou 2 cartas do Baralho da Corte para trocar.`,
      });
      return state;
    }

    default:
      return advanceTurn(state, now);
  }
}

export function createGameState(
  playersInput: readonly InitialPlayerInput[],
  configInput?: Partial<GameConfig>,
  now: number = Date.now(),
  rng: RandomFn = Math.random
): GameState {
  if (playersInput.length < 2 || playersInput.length > 6) {
    throw new EngineError("INVALID_PLAYER_COUNT", "O Coup suporta de 2 a 6 jogadores.");
  }

  const config: GameConfig = {
    reactionTimeoutSec: configInput?.reactionTimeoutSec ?? DEFAULT_REACTION_TIMEOUT_SEC,
    turnTimeoutSec: configInput?.turnTimeoutSec ?? DEFAULT_TURN_TIMEOUT_SEC,
  };

  let deck = createInitialDeck(rng);
  let treasury = TREASURY_TOTAL;
  const isTwoPlayer = playersInput.length === 2;

  const players: PlayerState[] = playersInput.map((input, idx) => {
    const { drawn, remaining } = drawFromDeck(deck, 2);
    deck = remaining;
    const startCoins = isTwoPlayer && idx === 0 ? TWO_PLAYER_FIRST_COINS : INITIAL_COINS;
    treasury -= startCoins;
    return {
      id: input.id,
      name: input.name,
      isBot: Boolean(input.isBot),
      seatIndex: idx,
      coins: startCoins,
      cards: drawn,
      eliminated: false,
      stats: {
        challengesWon: 0,
        challengesLost: 0,
        bluffsSucceeded: 0,
      },
    };
  });

  const state: GameState = {
    phase: "TURN_ACTION",
    turnNumber: 1,
    currentTurnIndex: 0,
    treasury,
    deck,
    players,
    pendingAction: null,
    pendingLoss: null,
    pendingExchange: null,
    winnerId: null,
    config,
    phaseStartedAt: now,
    phaseExpiresAt: now + config.turnTimeoutSec * 1000,
    logs: [],
  };

  appendLog(state, now, {
    kind: "SYSTEM",
    message: isTwoPlayer
      ? `Partida iniciada (2 jogadores: ${players[0].name} começa com 1 moeda pela regra oficial).`
      : `Partida iniciada com ${players.length} jogadores. Turno de ${players[0].name}.`,
  });

  return state;
}

export function declareAction(
  prevState: GameState,
  playerId: string,
  action: ActionType,
  targetId?: string | null,
  now: number = Date.now()
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "TURN_ACTION") {
    throw new EngineError("INVALID_PHASE", "Não é o momento de declarar uma ação.");
  }

  const current = getCurrentPlayer(state);
  if (current.id !== playerId || current.eliminated) {
    throw new EngineError("NOT_YOUR_TURN", "Apenas o jogador da vez pode agir.");
  }

  if (current.coins >= MANDATORY_COUP_COINS && action !== "COUP") {
    throw new EngineError(
      "MANDATORY_COUP",
      "Com 10 ou mais moedas você é obrigado a aplicar um Golpe de Estado."
    );
  }

  const meta = ACTION_METADATA[action];
  let resolvedTarget: PlayerState | null = null;

  if (meta.requiresTarget) {
    if (!targetId) {
      throw new EngineError("TARGET_REQUIRED", "Escolha um jogador alvo para esta ação.");
    }
    if (targetId === playerId) {
      throw new EngineError("INVALID_TARGET", "Você não pode escolher a si mesmo como alvo.");
    }
    resolvedTarget = getPlayer(state, targetId);
    if (resolvedTarget.eliminated) {
      throw new EngineError("TARGET_ELIMINATED", "Este jogador já foi eliminado.");
    }
  }

  if (action === "INCOME") {
    const gained = giveCoinsFromTreasury(state, current, INCOME_AMOUNT);
    appendLog(state, now, {
      kind: "ACTION",
      actorId: current.id,
      message: `${current.name} coletou Renda (+${gained} moeda).`,
    });
    return advanceTurn(state, now);
  }

  if (action === "COUP") {
    payCoinsToTreasury(state, current, COUP_COST);
    appendLog(state, now, {
      kind: "ACTION",
      actorId: current.id,
      targetId: resolvedTarget!.id,
      message: `${current.name} pagou 7 moedas e aplicou um Golpe de Estado em ${resolvedTarget!.name}!`,
    });
    return requestInfluenceLoss(state, resolvedTarget!.id, "COUP", "END_TURN", now);
  }

  if (action === "ASSASSINATE") {
    payCoinsToTreasury(state, current, ASSASSINATE_COST);
  }

  state.pendingAction = {
    actorId: current.id,
    type: action,
    targetId: resolvedTarget ? resolvedTarget.id : null,
    claimedRole: meta.claimedRole,
    passedPlayerIds: [],
    challengeResolved: false,
    block: null,
  };

  state.phase = "ACTION_REACTION";
  state.phaseStartedAt = now;
  state.phaseExpiresAt = now + state.config.reactionTimeoutSec * 1000;

  const targetSuffix = resolvedTarget ? ` em ${resolvedTarget.name}` : "";
  const claimSuffix = meta.claimedRole ? ` (reivindicando ${roleLabel(meta.claimedRole)})` : "";
  appendLog(state, now, {
    kind: "ACTION",
    actorId: current.id,
    targetId: resolvedTarget?.id,
    role: meta.claimedRole ?? undefined,
    message: `${current.name} declarou ${actionLabel(action)}${targetSuffix}${claimSuffix}.`,
  });

  return state;
}

export function passReaction(
  prevState: GameState,
  playerId: string,
  now: number = Date.now()
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "ACTION_REACTION" && state.phase !== "BLOCK_REACTION") {
    throw new EngineError("INVALID_PHASE", "Não há janela de reação aberta no momento.");
  }

  const eligible = getEligibleReactors(state);
  if (!eligible.includes(playerId)) {
    throw new EngineError("NOT_ELIGIBLE", "Você não pode reagir nesta janela.");
  }

  if (state.phase === "ACTION_REACTION" && state.pendingAction) {
    if (!state.pendingAction.passedPlayerIds.includes(playerId)) {
      state.pendingAction.passedPlayerIds.push(playerId);
    }

    const allPassed = eligible.every((id) => state.pendingAction!.passedPlayerIds.includes(id));
    if (allPassed) {
      const actor = getPlayer(state, state.pendingAction.actorId);
      const claimed = state.pendingAction.claimedRole;
      if (claimed && !actor.cards.some((c) => !c.revealed && c.role === claimed)) {
        actor.stats.bluffsSucceeded += 1;
      }
      return resolvePendingAction(state, now);
    }
    return state;
  }

  if (state.phase === "BLOCK_REACTION" && state.pendingAction?.block) {
    const block = state.pendingAction.block;
    if (!block.passedPlayerIds.includes(playerId)) {
      block.passedPlayerIds.push(playerId);
    }

    const allPassed = eligible.every((id) => block.passedPlayerIds.includes(id));
    if (allPassed) {
      const blocker = getPlayer(state, block.blockerId);
      if (!blocker.cards.some((c) => !c.revealed && c.role === block.claimedRole)) {
        blocker.stats.bluffsSucceeded += 1;
      }
      appendLog(state, now, {
        kind: "BLOCK",
        actorId: blocker.id,
        role: block.claimedRole,
        message: `O bloqueio de ${blocker.name} como ${roleLabel(block.claimedRole)} foi aceito. Ação cancelada.`,
      });
      return advanceTurn(state, now);
    }
    return state;
  }

  return state;
}

export function challengeAction(
  prevState: GameState,
  challengerId: string,
  now: number = Date.now(),
  rng: RandomFn = Math.random
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "ACTION_REACTION" || !state.pendingAction) {
    throw new EngineError("INVALID_PHASE", "Não há ação contestável aberta.");
  }

  const pending = state.pendingAction;
  const meta = ACTION_METADATA[pending.type];

  if (!meta.challengeable || !pending.claimedRole || pending.challengeResolved) {
    throw new EngineError("NOT_CHALLENGEABLE", "Esta ação não pode ser contestada.");
  }

  const challenger = getPlayer(state, challengerId);
  if (challenger.eliminated || challenger.id === pending.actorId) {
    throw new EngineError("INVALID_CHALLENGER", "Você não pode contestar esta ação.");
  }

  const actor = getPlayer(state, pending.actorId);
  const claimedRole = pending.claimedRole;
  const hasCard = actor.cards.some((c) => !c.revealed && c.role === claimedRole);

  if (hasCard) {
    actor.stats.challengesWon += 1;
    challenger.stats.challengesLost += 1;
    swapProvenCard(state, actor, claimedRole, rng);

    appendLog(state, now, {
      kind: "CHALLENGE",
      actorId: challenger.id,
      targetId: actor.id,
      role: claimedRole,
      message: `${challenger.name} contestou ${actor.name}, mas ${actor.name} provou ter ${roleLabel(claimedRole)} e trocou a carta no baralho!`,
    });

    let nextStep: PostLossStep = "RESOLVE_ACTION";
    if (pending.type === "ASSASSINATE" && challenger.id === pending.targetId) {
      nextStep = "APPLY_ASSASSINATION_DIRECT";
    } else if (
      meta.blockableBy.length > 0 &&
      meta.blockTargetOnly &&
      pending.targetId &&
      challenger.id !== pending.targetId
    ) {
      nextStep = "OPEN_BLOCK_WINDOW";
    }

    return requestInfluenceLoss(state, challenger.id, "CHALLENGE_FAILED", nextStep, now);
  }

  challenger.stats.challengesWon += 1;
  actor.stats.challengesLost += 1;

  // Regra oficial: se o Assassino for contestado e perder, as 3 moedas são devolvidas!
  if (pending.type === "ASSASSINATE") {
    giveCoinsFromTreasury(state, actor, ASSASSINATE_COST);
  }

  appendLog(state, now, {
    kind: "CHALLENGE",
    actorId: challenger.id,
    targetId: actor.id,
    role: claimedRole,
    message:
      pending.type === "ASSASSINATE"
        ? `${challenger.name} pegou o blefe de ${actor.name}! ${actor.name} não tinha ${roleLabel(claimedRole)} (3 moedas devolvidas) e perde uma influência.`
        : `${challenger.name} pegou o blefe de ${actor.name}! ${actor.name} não tinha ${roleLabel(claimedRole)} e perde uma influência.`,
  });

  return requestInfluenceLoss(state, actor.id, "CHALLENGE_LOST_AS_ACTOR", "END_TURN", now);
}

export function declareBlock(
  prevState: GameState,
  blockerId: string,
  claimedRole: Role,
  now: number = Date.now()
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "ACTION_REACTION" || !state.pendingAction) {
    throw new EngineError("INVALID_PHASE", "Não há ação disponível para bloqueio.");
  }

  const pending = state.pendingAction;
  const meta = ACTION_METADATA[pending.type];

  if (meta.blockableBy.length === 0 || !meta.blockableBy.includes(claimedRole)) {
    throw new EngineError("INVALID_BLOCK_ROLE", "Este personagem não bloqueia a ação atual.");
  }

  const blocker = getPlayer(state, blockerId);
  if (blocker.eliminated || blocker.id === pending.actorId) {
    throw new EngineError("INVALID_BLOCKER", "Você não pode bloquear esta ação.");
  }

  if (meta.blockTargetOnly && pending.targetId !== blocker.id) {
    throw new EngineError("TARGET_ONLY_BLOCK", "Apenas o alvo desta ação pode bloqueá-la.");
  }

  pending.block = {
    blockerId: blocker.id,
    claimedRole,
    passedPlayerIds: [],
  };

  state.phase = "BLOCK_REACTION";
  state.phaseStartedAt = now;
  state.phaseExpiresAt = now + state.config.reactionTimeoutSec * 1000;

  appendLog(state, now, {
    kind: "BLOCK",
    actorId: blocker.id,
    targetId: pending.actorId,
    role: claimedRole,
    message: `${blocker.name} declarou bloqueio reivindicando ${roleLabel(claimedRole)}!`,
  });

  return state;
}

export function challengeBlock(
  prevState: GameState,
  challengerId: string,
  now: number = Date.now(),
  rng: RandomFn = Math.random
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "BLOCK_REACTION" || !state.pendingAction?.block) {
    throw new EngineError("INVALID_PHASE", "Não há bloqueio aberto para contestação.");
  }

  const block = state.pendingAction.block;
  const challenger = getPlayer(state, challengerId);
  if (challenger.eliminated || challenger.id === block.blockerId) {
    throw new EngineError("INVALID_CHALLENGER", "Você não pode contestar este bloqueio.");
  }

  const blocker = getPlayer(state, block.blockerId);
  const hasCard = blocker.cards.some((c) => !c.revealed && c.role === block.claimedRole);

  if (hasCard) {
    blocker.stats.challengesWon += 1;
    challenger.stats.challengesLost += 1;
    swapProvenCard(state, blocker, block.claimedRole, rng);

    appendLog(state, now, {
      kind: "CHALLENGE",
      actorId: challenger.id,
      targetId: blocker.id,
      role: block.claimedRole,
      message: `${challenger.name} contestou o bloqueio, mas ${blocker.name} provou ter ${roleLabel(block.claimedRole)}! O bloqueio prevalece.`,
    });

    return requestInfluenceLoss(state, challenger.id, "BLOCK_CHALLENGE_FAILED", "END_TURN", now);
  }

  challenger.stats.challengesWon += 1;
  blocker.stats.challengesLost += 1;

  appendLog(state, now, {
    kind: "CHALLENGE",
    actorId: challenger.id,
    targetId: blocker.id,
    role: block.claimedRole,
    message: `${challenger.name} desmascarou o bloqueio de ${blocker.name}! ${blocker.name} não tinha ${roleLabel(block.claimedRole)} e perde uma influência.`,
  });

  state.pendingAction.block = null;
  return requestInfluenceLoss(
    state,
    blocker.id,
    "BLOCK_CHALLENGE_LOST_AS_BLOCKER",
    "RESOLVE_ACTION",
    now
  );
}

export function chooseInfluenceToLose(
  prevState: GameState,
  playerId: string,
  cardId: string,
  now: number = Date.now()
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "CHOOSE_LOSE_INFLUENCE" || !state.pendingLoss) {
    throw new EngineError("INVALID_PHASE", "Não há escolha de influência pendente.");
  }

  if (state.pendingLoss.playerId !== playerId) {
    throw new EngineError("NOT_YOUR_CHOICE", "Aguarde o jogador escolher qual carta revelar.");
  }

  const player = getPlayer(state, playerId);
  const card = player.cards.find((c) => c.id === cardId && !c.revealed);
  if (!card) {
    throw new EngineError("INVALID_CARD", "Carta inválida ou já revelada.");
  }

  card.revealed = true;
  if (getAliveCards(player).length === 0) {
    player.eliminated = true;
  }

  appendLog(state, now, {
    kind: "LOSS",
    actorId: player.id,
    role: card.role,
    message: player.eliminated
      ? `${player.name} revelou ${roleLabel(card.role)} e foi eliminado.`
      : `${player.name} revelou e perdeu sua influência de ${roleLabel(card.role)}.`,
  });

  const nextStep = state.pendingLoss.nextStep;
  return continueAfterInfluenceLoss(state, nextStep, now);
}

export function resolveExchange(
  prevState: GameState,
  playerId: string,
  keepCardIds: readonly string[],
  now: number = Date.now(),
  rng: RandomFn = Math.random
): GameState {
  const state = cloneState(prevState);

  if (state.phase !== "AMBASSADOR_EXCHANGE" || !state.pendingExchange) {
    throw new EngineError("INVALID_PHASE", "Não há troca de Embaixador pendente.");
  }

  const exchange = state.pendingExchange;
  if (exchange.playerId !== playerId) {
    throw new EngineError("NOT_YOUR_CHOICE", "Apenas o jogador da troca pode escolher as cartas.");
  }

  const uniqueKeep = Array.from(new Set(keepCardIds));
  if (uniqueKeep.length !== exchange.keepCount) {
    throw new EngineError(
      "INVALID_EXCHANGE_COUNT",
      `Escolha exatamente ${exchange.keepCount} carta(s) para manter.`
    );
  }

  const player = getPlayer(state, playerId);
  const revealedCards = player.cards.filter((c) => c.revealed);
  const aliveCards = player.cards.filter((c) => !c.revealed);
  const pool = [...aliveCards, ...exchange.drawnCards];

  const kept: InfluenceCard[] = [];
  const returned: InfluenceCard[] = [];

  for (const card of pool) {
    if (uniqueKeep.includes(card.id)) {
      kept.push({ ...card, revealed: false });
    } else {
      returned.push({ ...card, revealed: false });
    }
  }

  if (kept.length !== exchange.keepCount) {
    throw new EngineError("INVALID_CARD", "Uma ou mais cartas selecionadas são inválidas.");
  }

  player.cards = [...revealedCards, ...kept];
  state.deck = returnCardsToDeck(state.deck, returned, rng);
  state.pendingExchange = null;

  appendLog(state, now, {
    kind: "EXCHANGE",
    actorId: player.id,
    role: "AMBASSADOR",
    message: `${player.name} concluiu a troca do Embaixador e devolveu 2 cartas ao baralho.`,
  });

  return advanceTurn(state, now);
}

export function resolveTimeoutIfExpired(
  prevState: GameState,
  now: number = Date.now(),
  rng: RandomFn = Math.random
): { state: GameState; changed: boolean } {
  if (
    prevState.phase === "GAME_OVER" ||
    prevState.phaseExpiresAt === null ||
    now < prevState.phaseExpiresAt
  ) {
    return { state: prevState, changed: false };
  }

  const state = cloneState(prevState);

  if (state.phase === "ACTION_REACTION" && state.pendingAction) {
    const actor = getPlayer(state, state.pendingAction.actorId);
    const claimed = state.pendingAction.claimedRole;
    if (claimed && !actor.cards.some((c) => !c.revealed && c.role === claimed)) {
      actor.stats.bluffsSucceeded += 1;
    }
    return { state: resolvePendingAction(state, now), changed: true };
  }

  if (state.phase === "BLOCK_REACTION" && state.pendingAction?.block) {
    const block = state.pendingAction.block;
    const blocker = getPlayer(state, block.blockerId);
    if (!blocker.cards.some((c) => !c.revealed && c.role === block.claimedRole)) {
      blocker.stats.bluffsSucceeded += 1;
    }
    appendLog(state, now, {
      kind: "BLOCK",
      actorId: blocker.id,
      role: block.claimedRole,
      message: `Tempo esgotado: o bloqueio de ${blocker.name} como ${roleLabel(block.claimedRole)} prevaleceu.`,
    });
    return { state: advanceTurn(state, now), changed: true };
  }

  if (state.phase === "CHOOSE_LOSE_INFLUENCE" && state.pendingLoss) {
    const player = getPlayer(state, state.pendingLoss.playerId);
    const firstAlive = getAliveCards(player)[0];
    if (firstAlive) {
      return {
        state: chooseInfluenceToLose(state, player.id, firstAlive.id, now),
        changed: true,
      };
    }
    return { state: advanceTurn(state, now), changed: true };
  }

  if (state.phase === "AMBASSADOR_EXCHANGE" && state.pendingExchange) {
    const player = getPlayer(state, state.pendingExchange.playerId);
    const originalAliveIds = getAliveCards(player).map((c) => c.id);
    return {
      state: resolveExchange(state, player.id, originalAliveIds, now, rng),
      changed: true,
    };
  }

  if (state.phase === "TURN_ACTION") {
    const current = getCurrentPlayer(state);
    if (current.coins >= MANDATORY_COUP_COINS) {
      const target = state.players.find((p) => !p.eliminated && p.id !== current.id);
      if (target) {
        return {
          state: declareAction(state, current.id, "COUP", target.id, now),
          changed: true,
        };
      }
    }
    return {
      state: declareAction(state, current.id, "INCOME", null, now),
      changed: true,
    };
  }

  return { state: prevState, changed: false };
}
