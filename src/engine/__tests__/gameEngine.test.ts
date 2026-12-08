import { describe, expect, it } from "vitest";
import { decideBotMove } from "../botAI";
import {
  EngineError,
  challengeAction,
  challengeBlock,
  chooseInfluenceToLose,
  createGameState,
  declareAction,
  declareBlock,
  passReaction,
  resolveExchange,
  resolveTimeoutIfExpired,
} from "../gameEngine";
import { sanitizeGameStateForViewer } from "../sanitizer";
import type { GameState, Role } from "../types";

function fixedRng(value = 0.25) {
  return () => value;
}

function setHand(state: GameState, playerId: string, roles: [Role, Role]): void {
  const player = state.players.find((p) => p.id === playerId)!;
  player.cards = roles.map((role, idx) => ({
    id: `${playerId}-${role.toLowerCase()}-${idx}`,
    role,
    revealed: false,
  }));
}

describe("Coup Official Game Engine", () => {
  it("applies official 2-player starting coins rule (1 coin for first player, 2 for second)", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      undefined,
      1000,
      fixedRng()
    );

    expect(state.players[0].coins).toBe(1);
    expect(state.players[1].coins).toBe(2);
    expect(state.deck).toHaveLength(11);
    expect(state.treasury).toBe(47);
  });

  it("enforces mandatory Coup when starting turn with 10+ coins", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
        { id: "p3", name: "Carol" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    state.players[0].coins = 10;

    expect(() => declareAction(state, "p1", "INCOME", null, 1100)).toThrow(EngineError);
    expect(() => declareAction(state, "p1", "TAX", null, 1100)).toThrow(EngineError);

    const afterCoup = declareAction(state, "p1", "COUP", "p2", 1100);
    expect(afterCoup.players[0].coins).toBe(3);
    expect(afterCoup.phase).toBe("CHOOSE_LOSE_INFLUENCE");
    expect(afterCoup.pendingLoss?.playerId).toBe("p2");
  });

  it("resolves Tax (Duke) when challenged and actor proves having Duke (swaps card)", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
        { id: "p3", name: "Carol" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    setHand(state, "p1", ["DUKE", "CAPTAIN"]);
    setHand(state, "p2", ["ASSASSIN", "CONTESSA"]);

    let next = declareAction(state, "p1", "TAX", null, 1100);
    expect(next.phase).toBe("ACTION_REACTION");

    next = challengeAction(next, "p2", 1200, fixedRng());
    expect(next.phase).toBe("CHOOSE_LOSE_INFLUENCE");
    expect(next.pendingLoss?.playerId).toBe("p2");
    expect(next.players[0].stats.challengesWon).toBe(1);

    // Bob escolhe perder Assassino -> Alice recebe +3 moedas do Taxar
    const bobCardId = next.players[1].cards[0].id;
    next = chooseInfluenceToLose(next, "p2", bobCardId, 1300);

    expect(next.players[1].cards[0].revealed).toBe(true);
    expect(next.players[0].coins).toBe(5);
    expect(next.phase).toBe("TURN_ACTION");
    expect(next.currentTurnIndex).toBe(1);
  });

  it("refunds 3 coins if Assassin is challenged and actor bluffed", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    state.players[0].coins = 4;
    setHand(state, "p1", ["DUKE", "CAPTAIN"]);
    setHand(state, "p2", ["AMBASSADOR", "CONTESSA"]);

    let next = declareAction(state, "p1", "ASSASSINATE", "p2", 1100);
    expect(next.players[0].coins).toBe(1); // Pagou 3 moedas na declaração

    next = challengeAction(next, "p2", 1200, fixedRng());
    expect(next.players[0].coins).toBe(4); // 3 moedas devolvidas!
    expect(next.phase).toBe("CHOOSE_LOSE_INFLUENCE");
    expect(next.pendingLoss?.playerId).toBe("p1");

    const aliceCardId = next.players[0].cards[0].id;
    next = chooseInfluenceToLose(next, "p1", aliceCardId, 1300);
    expect(next.players[1].cards.every((c) => !c.revealed)).toBe(true);
    expect(next.phase).toBe("TURN_ACTION");
  });

  it("does NOT refund 3 coins when Assassin is blocked by Contessa", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    state.players[0].coins = 4;
    setHand(state, "p1", ["ASSASSIN", "CAPTAIN"]);
    setHand(state, "p2", ["CONTESSA", "DUKE"]);

    let next = declareAction(state, "p1", "ASSASSINATE", "p2", 1100);
    expect(next.players[0].coins).toBe(1);

    next = declareBlock(next, "p2", "CONTESSA", 1200);
    expect(next.phase).toBe("BLOCK_REACTION");

    next = passReaction(next, "p1", 1300);
    expect(next.players[0].coins).toBe(1); // Moedas NÃO devolvidas
    expect(next.players[1].eliminated).toBe(false);
    expect(next.phase).toBe("TURN_ACTION");
  });

  it("eliminates target (double loss) if target challenges Assassin and loses", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
        { id: "p3", name: "Carol" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    state.players[0].coins = 3;
    setHand(state, "p1", ["ASSASSIN", "DUKE"]);
    setHand(state, "p2", ["CONTESSA", "CAPTAIN"]);

    let next = declareAction(state, "p1", "ASSASSINATE", "p2", 1100);
    next = challengeAction(next, "p2", 1200, fixedRng());

    // Bob escolhe perder sua 1ª carta pela contestação -> sofre assassinato na 2ª e é eliminado!
    const bobFirstCard = next.players[1].cards[0].id;
    next = chooseInfluenceToLose(next, "p2", bobFirstCard, 1300);

    expect(next.players[1].eliminated).toBe(true);
    expect(next.players[1].cards.every((c) => c.revealed)).toBe(true);
    expect(next.phase).toBe("TURN_ACTION");
  });

  it("gives target a block window when a third player challenges Assassin and fails", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
        { id: "p3", name: "Carol" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    state.players[0].coins = 3;
    setHand(state, "p1", ["ASSASSIN", "DUKE"]);
    setHand(state, "p2", ["CONTESSA", "CAPTAIN"]);
    setHand(state, "p3", ["DUKE", "AMBASSADOR"]);

    let next = declareAction(state, "p1", "ASSASSINATE", "p2", 1100);
    next = challengeAction(next, "p3", 1200, fixedRng());

    // Carol escolhe perder 1 influência
    const carolCard = next.players[2].cards[0].id;
    next = chooseInfluenceToLose(next, "p3", carolCard, 1300);

    // Agora Bob (alvo) ainda pode bloquear com Condessa!
    expect(next.phase).toBe("ACTION_REACTION");
    expect(next.pendingAction?.challengeResolved).toBe(true);

    next = declareBlock(next, "p2", "CONTESSA", 1400);
    expect(next.phase).toBe("BLOCK_REACTION");
  });

  it("resolves Ambassador exchange keeping deck size intact (15 total cards)", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    setHand(state, "p1", ["AMBASSADOR", "DUKE"]);

    let next = declareAction(state, "p1", "EXCHANGE", null, 1100);
    next = passReaction(next, "p2", 1200);
    expect(next.phase).toBe("AMBASSADOR_EXCHANGE");
    expect(next.pendingExchange?.drawnCards).toHaveLength(2);

    const drawn = next.pendingExchange!.drawnCards;
    const keepIds = [next.players[0].cards[1].id, drawn[0].id];
    next = resolveExchange(next, "p1", keepIds, 1300, fixedRng());

    const totalCards =
      next.deck.length + next.players.reduce((sum, p) => sum + p.cards.length, 0);
    expect(totalCards).toBe(15);
    expect(next.players[0].cards).toHaveLength(2);
    expect(next.phase).toBe("TURN_ACTION");
  });

  it("handles Foreign Aid blocked by Duke and block challenged successfully (bluffer caught)", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    setHand(state, "p1", ["CAPTAIN", "ASSASSIN"]);
    setHand(state, "p2", ["CAPTAIN", "CONTESSA"]);

    let next = declareAction(state, "p1", "FOREIGN_AID", null, 1100);
    next = declareBlock(next, "p2", "DUKE", 1200);
    next = challengeBlock(next, "p1", 1300, fixedRng());

    expect(next.phase).toBe("CHOOSE_LOSE_INFLUENCE");
    expect(next.pendingLoss?.playerId).toBe("p2");

    next = chooseInfluenceToLose(next, "p2", next.players[1].cards[0].id, 1400);
    expect(next.players[0].coins).toBe(3); // 1 inicial (2p) + 2 da Ajuda Externa
    expect(next.phase).toBe("TURN_ACTION");
  });

  it("never leaks hidden cards or exchange pool to opponents or spectators", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      undefined,
      1000,
      fixedRng()
    );
    let next = declareAction(state, "p1", "EXCHANGE", null, 1100);
    next = passReaction(next, "p2", 1200);

    const bobView = sanitizeGameStateForViewer(next, "p2", false);
    const specView = sanitizeGameStateForViewer(next, "spec-1", true);

    expect(bobView.players[0].cards.every((c) => c.role === null)).toBe(true);
    expect(bobView.players[1].cards.every((c) => c.role !== null)).toBe(true);
    expect(bobView.pendingExchange?.options).toBeNull();

    expect(specView.players.every((p) => p.cards.every((c) => c.role === null))).toBe(true);
    expect(specView.pendingExchange?.options).toBeNull();
  });

  it("resolves reaction timeouts automatically when expired", () => {
    const state = createGameState(
      [
        { id: "p1", name: "Alice" },
        { id: "p2", name: "Bob" },
      ],
      { reactionTimeoutSec: 10 },
      1000,
      fixedRng()
    );
    const pending = declareAction(state, "p1", "TAX", null, 1000);
    const { state: resolved, changed } = resolveTimeoutIfExpired(pending, 12000, fixedRng());

    expect(changed).toBe(true);
    expect(resolved.players[0].coins).toBe(4); // 1 inicial + 3 de Taxar
    expect(resolved.phase).toBe("TURN_ACTION");
  });

  it("completes a full 4-bot match cleanly until GAME_OVER", () => {
    let seed = 42;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    let state = createGameState(
      [
        { id: "b1", name: "Bot Alpha", isBot: true },
        { id: "b2", name: "Bot Beta", isBot: true },
        { id: "b3", name: "Bot Gamma", isBot: true },
        { id: "b4", name: "Bot Delta", isBot: true },
      ],
      undefined,
      1000,
      seededRng
    );

    let steps = 0;
    let now = 1000;
    while (state.phase !== "GAME_OVER" && steps < 500) {
      steps += 1;
      now += 500;
      let acted = false;
      for (const player of state.players) {
        const move = decideBotMove(state, player.id, seededRng);
        if (!move) continue;

        if (move.type === "ACTION") {
          state = declareAction(state, player.id, move.action, move.targetId, now);
        } else if (move.type === "PASS") {
          state = passReaction(state, player.id, now);
        } else if (move.type === "CHALLENGE_ACTION") {
          state = challengeAction(state, player.id, now, seededRng);
        } else if (move.type === "BLOCK") {
          state = declareBlock(state, player.id, move.role, now);
        } else if (move.type === "CHALLENGE_BLOCK") {
          state = challengeBlock(state, player.id, now, seededRng);
        } else if (move.type === "CHOOSE_LOSE") {
          state = chooseInfluenceToLose(state, player.id, move.cardId, now);
        } else if (move.type === "EXCHANGE") {
          state = resolveExchange(state, player.id, move.keepCardIds, now, seededRng);
        }
        acted = true;
        break;
      }
      if (!acted) {
        state = resolveTimeoutIfExpired(state, now + 999999, seededRng).state;
      }
    }

    expect(state.phase).toBe("GAME_OVER");
    expect(state.winnerId).not.toBeNull();
    expect(state.players.filter((p) => !p.eliminated)).toHaveLength(1);
  });
});
