import { ALL_ROLES, COPIES_PER_ROLE } from "./constants";
import type { InfluenceCard } from "./types";

export type RandomFn = () => number;

export function shuffleCards<T>(items: readonly T[], rng: RandomFn = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createInitialDeck(rng: RandomFn = Math.random): InfluenceCard[] {
  const deck: InfluenceCard[] = [];
  for (const role of ALL_ROLES) {
    for (let i = 1; i <= COPIES_PER_ROLE; i += 1) {
      deck.push({
        id: `${role.toLowerCase()}-${i}`,
        role,
        revealed: false,
      });
    }
  }
  return shuffleCards(deck, rng);
}

export function drawFromDeck(
  deck: readonly InfluenceCard[],
  count: number
): { drawn: InfluenceCard[]; remaining: InfluenceCard[] } {
  const drawn = deck.slice(0, count).map((c) => ({ ...c, revealed: false }));
  const remaining = deck.slice(count);
  return { drawn, remaining };
}

export function returnCardsToDeck(
  deck: readonly InfluenceCard[],
  returned: readonly InfluenceCard[],
  rng: RandomFn = Math.random
): InfluenceCard[] {
  const reset = returned.map((c) => ({ ...c, revealed: false }));
  return shuffleCards([...deck, ...reset], rng);
}
