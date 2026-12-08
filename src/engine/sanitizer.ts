import {
  ACTION_METADATA,
  ASSASSINATE_COST,
  COUP_COST,
  MANDATORY_COUP_COINS,
} from "./constants";
import { getAliveCards, getCurrentPlayer, getEligibleReactors } from "./gameEngine";
import type {
  ActionType,
  GameState,
  PublicPlayerView,
  Role,
  SanitizedGameState,
  ViewerPermissions,
} from "./types";

export function computeViewerPermissions(
  state: GameState,
  viewerId: string | null,
  isSpectator: boolean
): ViewerPermissions {
  const empty: ViewerPermissions = {
    isMyTurn: false,
    allowedActions: [],
    mustCoup: false,
    canPass: false,
    canChallenge: false,
    validBlockRoles: [],
    mustChooseInfluenceLoss: false,
    mustChooseExchange: false,
  };

  if (!viewerId || isSpectator || state.phase === "GAME_OVER") {
    return empty;
  }

  const viewer = state.players.find((p) => p.id === viewerId);
  if (!viewer || viewer.eliminated) {
    return empty;
  }

  const current = getCurrentPlayer(state);
  const isMyTurn = current.id === viewer.id;

  if (state.phase === "TURN_ACTION" && isMyTurn) {
    const mustCoup = viewer.coins >= MANDATORY_COUP_COINS;
    if (mustCoup) {
      return {
        ...empty,
        isMyTurn: true,
        mustCoup: true,
        allowedActions: ["COUP"],
      };
    }

    const allowedActions: ActionType[] = ["INCOME", "FOREIGN_AID", "TAX", "STEAL", "EXCHANGE"];
    if (viewer.coins >= ASSASSINATE_COST) {
      allowedActions.push("ASSASSINATE");
    }
    if (viewer.coins >= COUP_COST) {
      allowedActions.push("COUP");
    }

    return {
      ...empty,
      isMyTurn: true,
      allowedActions,
    };
  }

  if (state.phase === "ACTION_REACTION" && state.pendingAction) {
    const eligible = getEligibleReactors(state);
    if (!eligible.includes(viewer.id)) {
      return { ...empty, isMyTurn };
    }

    const pending = state.pendingAction;
    const meta = ACTION_METADATA[pending.type];
    const alreadyPassed = pending.passedPlayerIds.includes(viewer.id);

    const canChallenge = !pending.challengeResolved && meta.challengeable && pending.actorId !== viewer.id;
    let validBlockRoles: Role[] = [];
    if (meta.blockableBy.length > 0 && pending.actorId !== viewer.id) {
      if (!meta.blockTargetOnly || pending.targetId === viewer.id) {
        validBlockRoles = [...meta.blockableBy];
      }
    }

    return {
      ...empty,
      isMyTurn,
      canPass: !alreadyPassed,
      canChallenge,
      validBlockRoles,
    };
  }

  if (state.phase === "BLOCK_REACTION" && state.pendingAction?.block) {
    const eligible = getEligibleReactors(state);
    if (!eligible.includes(viewer.id)) {
      return { ...empty, isMyTurn };
    }
    const block = state.pendingAction.block;
    const alreadyPassed = block.passedPlayerIds.includes(viewer.id);
    return {
      ...empty,
      isMyTurn,
      canPass: !alreadyPassed,
      canChallenge: block.blockerId !== viewer.id,
    };
  }

  if (state.phase === "CHOOSE_LOSE_INFLUENCE" && state.pendingLoss?.playerId === viewer.id) {
    return {
      ...empty,
      isMyTurn,
      mustChooseInfluenceLoss: true,
    };
  }

  if (state.phase === "AMBASSADOR_EXCHANGE" && state.pendingExchange?.playerId === viewer.id) {
    return {
      ...empty,
      isMyTurn,
      mustChooseExchange: true,
    };
  }

  return { ...empty, isMyTurn };
}

export function sanitizeGameStateForViewer(
  state: GameState,
  viewerId: string | null,
  isSpectator: boolean
): SanitizedGameState {
  const players: PublicPlayerView[] = state.players.map((player) => {
    const canSeeHidden = !isSpectator && viewerId === player.id;
    return {
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      seatIndex: player.seatIndex,
      coins: player.coins,
      aliveCount: getAliveCards(player).length,
      eliminated: player.eliminated,
      stats: player.stats,
      cards: player.cards.map((card, index) => {
        if (card.revealed || canSeeHidden) {
          return {
            id: card.id,
            role: card.role,
            revealed: card.revealed,
          };
        }
        return {
          id: `hidden-${player.id}-${index}`,
          role: null,
          revealed: false,
        };
      }),
    };
  });

  const current = getCurrentPlayer(state);
  const showExchangeOptions =
    !isSpectator &&
    state.pendingExchange !== null &&
    viewerId === state.pendingExchange.playerId;

  let exchangeOptions = null;
  if (showExchangeOptions && state.pendingExchange) {
    const actor = state.players.find((p) => p.id === state.pendingExchange!.playerId);
    if (actor) {
      exchangeOptions = [...getAliveCards(actor), ...state.pendingExchange.drawnCards];
    }
  }

  return {
    phase: state.phase,
    turnNumber: state.turnNumber,
    currentTurnPlayerId: current.id,
    treasury: state.treasury,
    deckCount: state.deck.length,
    players,
    pendingAction: state.pendingAction,
    pendingLoss: state.pendingLoss
      ? {
          playerId: state.pendingLoss.playerId,
          reason: state.pendingLoss.reason,
        }
      : null,
    pendingExchange: state.pendingExchange
      ? {
          playerId: state.pendingExchange.playerId,
          keepCount: state.pendingExchange.keepCount,
          options: exchangeOptions,
        }
      : null,
    winnerId: state.winnerId,
    config: state.config,
    phaseStartedAt: state.phaseStartedAt,
    phaseExpiresAt: state.phaseExpiresAt,
    logs: state.logs,
    permissions: computeViewerPermissions(state, viewerId, isSpectator),
  };
}
