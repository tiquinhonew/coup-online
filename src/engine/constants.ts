import type { ActionType, Role } from "./types";

export const ALL_ROLES: readonly Role[] = [
  "DUKE",
  "ASSASSIN",
  "CAPTAIN",
  "AMBASSADOR",
  "CONTESSA",
] as const;

export const COPIES_PER_ROLE = 3;
export const INITIAL_COINS = 2;
export const TWO_PLAYER_FIRST_COINS = 1;
export const TREASURY_TOTAL = 50;
export const COUP_COST = 7;
export const MANDATORY_COUP_COINS = 10;
export const ASSASSINATE_COST = 3;
export const TAX_AMOUNT = 3;
export const FOREIGN_AID_AMOUNT = 2;
export const INCOME_AMOUNT = 1;
export const STEAL_MAX_AMOUNT = 2;

export const DEFAULT_REACTION_TIMEOUT_SEC = 15;
export const DEFAULT_TURN_TIMEOUT_SEC = 60;

export interface RoleMeta {
  role: Role;
  name: string;
  actionLabel: string;
  blockLabel: string;
  accentHex: string;
  tagline: string;
}

export const ROLE_METADATA: Record<Role, RoleMeta> = {
  DUKE: {
    role: "DUKE",
    name: "Duque",
    actionLabel: "Taxar (+3 moedas do Tesouro)",
    blockLabel: "Bloqueia Ajuda Externa",
    accentHex: "#a855f7",
    tagline: "Domina o Tesouro da Corte",
  },
  ASSASSIN: {
    role: "ASSASSIN",
    name: "Assassino",
    actionLabel: "Assassinar (paga 3 moedas, alvo perde 1 influência)",
    blockLabel: "Não bloqueia ações",
    accentHex: "#ef4444",
    tagline: "Silencia rivais nas sombras",
  },
  CAPTAIN: {
    role: "CAPTAIN",
    name: "Capitão",
    actionLabel: "Extorquir (rouba até 2 moedas de um alvo)",
    blockLabel: "Bloqueia Extorsão",
    accentHex: "#3b82f6",
    tagline: "Cobra tributos à força",
  },
  AMBASSADOR: {
    role: "AMBASSADOR",
    name: "Embaixador",
    actionLabel: "Trocar (compra 2 cartas e devolve 2 ao baralho)",
    blockLabel: "Bloqueia Extorsão",
    accentHex: "#10b981",
    tagline: "Manipula alianças na Corte",
  },
  CONTESSA: {
    role: "CONTESSA",
    name: "Condessa",
    actionLabel: "Sem ação ativa",
    blockLabel: "Bloqueia Assassinato",
    accentHex: "#ec4899",
    tagline: "Intocável contra assassinos",
  },
};

export interface ActionMeta {
  type: ActionType;
  name: string;
  description: string;
  cost: number;
  requiresTarget: boolean;
  claimedRole: Role | null;
  challengeable: boolean;
  blockableBy: readonly Role[];
  blockTargetOnly: boolean;
}

export const ACTION_METADATA: Record<ActionType, ActionMeta> = {
  INCOME: {
    type: "INCOME",
    name: "Renda",
    description: "Recebe 1 moeda do Tesouro. Não pode ser bloqueada nem contestada.",
    cost: 0,
    requiresTarget: false,
    claimedRole: null,
    challengeable: false,
    blockableBy: [],
    blockTargetOnly: false,
  },
  FOREIGN_AID: {
    type: "FOREIGN_AID",
    name: "Ajuda Externa",
    description: "Recebe 2 moedas do Tesouro. Pode ser bloqueada pelo Duque.",
    cost: 0,
    requiresTarget: false,
    claimedRole: null,
    challengeable: false,
    blockableBy: ["DUKE"],
    blockTargetOnly: false,
  },
  COUP: {
    type: "COUP",
    name: "Golpe de Estado",
    description: "Paga 7 moedas para forçar um alvo a perder 1 influência. Obrigatório com 10+ moedas.",
    cost: COUP_COST,
    requiresTarget: true,
    claimedRole: null,
    challengeable: false,
    blockableBy: [],
    blockTargetOnly: false,
  },
  TAX: {
    type: "TAX",
    name: "Taxar",
    description: "Reivindica o Duque para receber 3 moedas do Tesouro.",
    cost: 0,
    requiresTarget: false,
    claimedRole: "DUKE",
    challengeable: true,
    blockableBy: [],
    blockTargetOnly: false,
  },
  ASSASSINATE: {
    type: "ASSASSINATE",
    name: "Assassinar",
    description: "Paga 3 moedas e reivindica o Assassino para eliminar 1 influência do alvo. Bloqueável pela Condessa.",
    cost: ASSASSINATE_COST,
    requiresTarget: true,
    claimedRole: "ASSASSIN",
    challengeable: true,
    blockableBy: ["CONTESSA"],
    blockTargetOnly: true,
  },
  STEAL: {
    type: "STEAL",
    name: "Extorquir",
    description: "Reivindica o Capitão para roubar até 2 moedas de um alvo. Bloqueável por Capitão ou Embaixador.",
    cost: 0,
    requiresTarget: true,
    claimedRole: "CAPTAIN",
    challengeable: true,
    blockableBy: ["CAPTAIN", "AMBASSADOR"],
    blockTargetOnly: true,
  },
  EXCHANGE: {
    type: "EXCHANGE",
    name: "Trocar",
    description: "Reivindica o Embaixador para comprar 2 cartas do baralho e escolher quais manter.",
    cost: 0,
    requiresTarget: false,
    claimedRole: "AMBASSADOR",
    challengeable: true,
    blockableBy: [],
    blockTargetOnly: false,
  },
};

export function roleLabel(role: Role): string {
  return ROLE_METADATA[role].name;
}

export function actionLabel(action: ActionType): string {
  return ACTION_METADATA[action].name;
}
