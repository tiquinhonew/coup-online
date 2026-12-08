export type Role = "DUKE" | "ASSASSIN" | "CAPTAIN" | "AMBASSADOR" | "CONTESSA";

export type ActionType =
  | "INCOME"
  | "FOREIGN_AID"
  | "COUP"
  | "TAX"
  | "ASSASSINATE"
  | "STEAL"
  | "EXCHANGE";

export type GamePhase =
  | "TURN_ACTION"
  | "ACTION_REACTION"
  | "BLOCK_REACTION"
  | "CHOOSE_LOSE_INFLUENCE"
  | "AMBASSADOR_EXCHANGE"
  | "GAME_OVER";

export interface InfluenceCard {
  id: string;
  role: Role;
  revealed: boolean;
}

export interface PlayerStats {
  challengesWon: number;
  challengesLost: number;
  bluffsSucceeded: number;
}

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  coins: number;
  cards: InfluenceCard[];
  eliminated: boolean;
  stats: PlayerStats;
}

export interface PendingBlock {
  blockerId: string;
  claimedRole: Role;
  passedPlayerIds: string[];
}

export interface PendingAction {
  actorId: string;
  type: ActionType;
  targetId: string | null;
  claimedRole: Role | null;
  passedPlayerIds: string[];
  /** Se true, a ação já foi contestada e provada; apenas bloqueio ainda é possível (ex: terceiro contestou Assassino/Capitão). */
  challengeResolved: boolean;
  block: PendingBlock | null;
}

export type InfluenceLossReason =
  | "COUP"
  | "ASSASSINATE"
  | "CHALLENGE_FAILED"
  | "CHALLENGE_LOST_AS_ACTOR"
  | "BLOCK_CHALLENGE_FAILED"
  | "BLOCK_CHALLENGE_LOST_AS_BLOCKER";

export type PostLossStep =
  | "END_TURN"
  | "RESOLVE_ACTION"
  | "OPEN_BLOCK_WINDOW"
  | "APPLY_ASSASSINATION_DIRECT";

export interface PendingInfluenceLoss {
  playerId: string;
  reason: InfluenceLossReason;
  nextStep: PostLossStep;
}

export interface PendingExchange {
  playerId: string;
  drawnCards: InfluenceCard[];
  keepCount: number;
}

export interface GameLogEntry {
  id: string;
  turn: number;
  timestamp: number;
  kind: "ACTION" | "BLOCK" | "CHALLENGE" | "LOSS" | "EXCHANGE" | "SYSTEM" | "WIN";
  message: string;
  actorId?: string;
  targetId?: string;
  role?: Role;
}

export interface GameConfig {
  reactionTimeoutSec: number;
  turnTimeoutSec: number;
}

export interface GameState {
  phase: GamePhase;
  turnNumber: number;
  currentTurnIndex: number;
  treasury: number;
  deck: InfluenceCard[];
  players: PlayerState[];
  pendingAction: PendingAction | null;
  pendingLoss: PendingInfluenceLoss | null;
  pendingExchange: PendingExchange | null;
  winnerId: string | null;
  config: GameConfig;
  phaseStartedAt: number;
  phaseExpiresAt: number | null;
  logs: GameLogEntry[];
}

export interface PublicCardView {
  id: string;
  role: Role | null;
  revealed: boolean;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  isBot: boolean;
  seatIndex: number;
  coins: number;
  cards: PublicCardView[];
  aliveCount: number;
  eliminated: boolean;
  stats: PlayerStats;
}

export interface ViewerPermissions {
  isMyTurn: boolean;
  allowedActions: ActionType[];
  mustCoup: boolean;
  canPass: boolean;
  canChallenge: boolean;
  validBlockRoles: Role[];
  mustChooseInfluenceLoss: boolean;
  mustChooseExchange: boolean;
}

export interface SanitizedGameState {
  phase: GamePhase;
  turnNumber: number;
  currentTurnPlayerId: string;
  treasury: number;
  deckCount: number;
  players: PublicPlayerView[];
  pendingAction: PendingAction | null;
  pendingLoss: {
    playerId: string;
    reason: InfluenceLossReason;
  } | null;
  pendingExchange: {
    playerId: string;
    keepCount: number;
    options: InfluenceCard[] | null;
  } | null;
  winnerId: string | null;
  config: GameConfig;
  phaseStartedAt: number;
  phaseExpiresAt: number | null;
  logs: GameLogEntry[];
  permissions: ViewerPermissions;
}
