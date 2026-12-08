import crypto from "crypto";
import { decideBotMove } from "@/engine/botAI";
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
} from "@/engine/gameEngine";
import { sanitizeGameStateForViewer } from "@/engine/sanitizer";
import type { ActionType, GameState, Role, SanitizedGameState } from "@/engine/types";
import type { SessionUser } from "./auth";
import {
  getStore,
  type LobbySeat,
  type RoomChatMessage,
  type RoomRecord,
  type RoomStatusValue,
} from "./store";

export class ServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
    this.code = code;
  }
}

const BOT_NAMES = [
  "Duque Valério",
  "Sombra",
  "Capitã Vega",
  "Barão Kael",
  "Condessa Lyra",
  "Embaixador Nox",
];

const BOT_STEP_DELAY_MS = 1100;

export interface LobbyRoomSummary {
  code: string;
  name: string;
  status: RoomStatusValue;
  isPrivate: boolean;
  allowSpectators: boolean;
  maxPlayers: number;
  playerCount: number;
  botCount: number;
  aliveCount: number | null;
  turnNumber: number | null;
  hostName: string;
  isMember: boolean;
  canSpectate: boolean;
}

export type ViewerRole = "PLAYER" | "SPECTATOR" | "VISITOR";

export interface RoomSnapshotResponse {
  unchanged?: boolean;
  version: number;
  serverNow: number;
  room?: {
    code: string;
    name: string;
    status: RoomStatusValue;
    hostUserId: string;
    isPrivate: boolean;
    allowSpectators: boolean;
    maxPlayers: number;
    reactionTimeoutSec: number;
    seats: LobbySeat[];
    chat: RoomChatMessage[];
    viewerRole: ViewerRole;
    isHost: boolean;
  };
  game?: SanitizedGameState | null;
}

function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

async function generateUniqueRoomCode(): Promise<string> {
  const store = getStore();
  for (let i = 0; i < 10; i += 1) {
    const code = generateRoomCode();
    const existing = await store.findRoomByCode(code);
    if (!existing) return code;
  }
  return generateRoomCode();
}

export async function ensureSessionUserExists(session: SessionUser): Promise<SessionUser> {
  const store = getStore();
  const existing = await store.findUserById(session.userId);
  if (existing) {
    return {
      userId: existing.id,
      username: existing.username,
      isGuest: existing.isGuest,
    };
  }
  // Em modo memory após reinício do dev server, recria o usuário convidado automaticamente
  const suffix = crypto.randomBytes(2).toString("hex");
  const candidate = (await store.findUserByUsername(session.username))
    ? `${session.username}_${suffix}`
    : session.username;
  const created = await store.createUser({
    username: candidate,
    isGuest: true,
  });
  return {
    userId: created.id,
    username: created.username,
    isGuest: created.isGuest,
  };
}

export async function listRoomsForLobby(viewer: SessionUser | null): Promise<LobbyRoomSummary[]> {
  const store = getStore();
  const rooms = await store.listActiveRooms();

  const summaries: LobbyRoomSummary[] = [];
  for (const room of rooms) {
    const isMember = Boolean(
      viewer && room.lobby.seats.some((s) => !s.isBot && s.id === viewer.userId)
    );
    if (room.isPrivate && !isMember) {
      continue;
    }

    const hostSeat = room.lobby.seats.find((s) => s.id === room.hostUserId);
    const botCount = room.lobby.seats.filter((s) => s.isBot).length;
    const aliveCount = room.state
      ? room.state.players.filter((p) => !p.eliminated).length
      : null;

    summaries.push({
      code: room.code,
      name: room.name,
      status: room.status,
      isPrivate: room.isPrivate,
      allowSpectators: room.allowSpectators,
      maxPlayers: room.maxPlayers,
      playerCount: room.lobby.seats.length,
      botCount,
      aliveCount,
      turnNumber: room.state?.turnNumber ?? null,
      hostName: hostSeat?.name ?? "Anfitrião",
      isMember,
      canSpectate: room.status === "IN_GAME" && room.allowSpectators && !isMember,
    });
  }

  return summaries;
}

export async function createRoom(
  host: SessionUser,
  input: {
    name: string;
    maxPlayers: number;
    isPrivate: boolean;
    allowSpectators: boolean;
    reactionTimeoutSec: number;
    quickBotCount?: number;
  }
): Promise<RoomRecord> {
  const store = getStore();
  const code = await generateUniqueRoomCode();

  const maxPlayers = Math.min(6, Math.max(2, Math.floor(input.maxPlayers)));
  const reactionTimeoutSec = Math.min(30, Math.max(8, Math.floor(input.reactionTimeoutSec)));

  const seats: LobbySeat[] = [
    {
      id: host.userId,
      name: host.username,
      isBot: false,
      ready: true,
    },
  ];

  const botCount = Math.min(maxPlayers - 1, Math.max(0, input.quickBotCount ?? 0));
  for (let i = 0; i < botCount; i += 1) {
    seats.push({
      id: `bot_${crypto.randomBytes(4).toString("hex")}`,
      name: `${BOT_NAMES[i % BOT_NAMES.length]} (Bot)`,
      isBot: true,
      ready: true,
    });
  }

  const room = await store.createRoom({
    code,
    name: input.name.trim().slice(0, 60) || `Mesa de ${host.username}`,
    hostUserId: host.userId,
    isPrivate: input.isPrivate,
    allowSpectators: input.allowSpectators,
    maxPlayers,
    reactionTimeoutSec,
    lobby: {
      seats,
      chat: [
        {
          id: `sys-${Date.now()}`,
          senderId: "system",
          senderName: "Corte",
          text: `Sala criada por ${host.username}.`,
          timestamp: Date.now(),
        },
      ],
      lastBotStepAt: 0,
      matchStartedAt: null,
    },
  });

  if (botCount > 0) {
    return startRoomGame(room.code, host.userId);
  }

  return room;
}

async function mutateRoom(
  code: string,
  mutator: (room: RoomRecord) => Promise<{
    patch: Parameters<ReturnType<typeof getStore>["updateRoomOptimistic"]>[2];
    deleteRoom?: boolean;
  } | null>
): Promise<RoomRecord | null> {
  const store = getStore();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const room = await store.findRoomByCode(code);
    if (!room) {
      throw new ServiceError(404, "ROOM_NOT_FOUND", "Sala não encontrada.");
    }

    const result = await mutator(room);
    if (!result) return room;

    if (result.deleteRoom) {
      await store.deleteRoom(room.id);
      return null;
    }

    const updated = await store.updateRoomOptimistic(room.id, room.version, result.patch);
    if (updated) return updated;
  }

  throw new ServiceError(409, "CONFLICT", "Muitas ações simultâneas. Tente novamente.");
}

export async function joinRoom(code: string, user: SessionUser): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    const alreadyIn = room.lobby.seats.some((s) => s.id === user.userId);
    if (alreadyIn) return null;

    if (room.status !== "WAITING") {
      throw new ServiceError(400, "ROOM_ALREADY_STARTED", "Esta partida já começou.");
    }

    if (room.lobby.seats.length >= room.maxPlayers) {
      throw new ServiceError(400, "ROOM_FULL", "A sala já está cheia.");
    }

    const nextLobby = structuredClone(room.lobby);
    nextLobby.seats.push({
      id: user.userId,
      name: user.username,
      isBot: false,
      ready: false,
    });
    nextLobby.chat.push({
      id: `sys-${Date.now()}`,
      senderId: "system",
      senderName: "Corte",
      text: `${user.username} entrou na sala.`,
      timestamp: Date.now(),
    });
    nextLobby.chat = nextLobby.chat.slice(-40);

    return { patch: { lobby: nextLobby } };
  });

  if (!updated) {
    throw new ServiceError(404, "ROOM_NOT_FOUND", "Sala não encontrada.");
  }
  return updated;
}

export async function leaveRoom(code: string, userId: string): Promise<RoomRecord | null> {
  return mutateRoom(code, async (room) => {
    const seat = room.lobby.seats.find((s) => s.id === userId && !s.isBot);
    if (!seat) return null;

    if (room.status === "IN_GAME") {
      throw new ServiceError(
        400,
        "CANNOT_LEAVE_IN_GAME",
        "Você já está em uma partida ativa."
      );
    }

    const nextLobby = structuredClone(room.lobby);
    nextLobby.seats = nextLobby.seats.filter((s) => s.id !== userId);

    const remainingHumans = nextLobby.seats.filter((s) => !s.isBot);
    if (remainingHumans.length === 0) {
      return { patch: {}, deleteRoom: true };
    }

    let nextHostId = room.hostUserId;
    if (room.hostUserId === userId) {
      nextHostId = remainingHumans[0].id;
      remainingHumans[0].ready = true;
    }

    nextLobby.chat.push({
      id: `sys-${Date.now()}`,
      senderId: "system",
      senderName: "Corte",
      text: `${seat.name} saiu da sala.`,
      timestamp: Date.now(),
    });
    nextLobby.chat = nextLobby.chat.slice(-40);

    return {
      patch: {
        hostUserId: nextHostId,
        lobby: nextLobby,
      },
    };
  });
}

export async function togglePlayerReady(code: string, userId: string): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    if (room.status !== "WAITING") {
      throw new ServiceError(400, "ROOM_ALREADY_STARTED", "A partida já começou.");
    }
    const nextLobby = structuredClone(room.lobby);
    const seat = nextLobby.seats.find((s) => s.id === userId && !s.isBot);
    if (!seat) {
      throw new ServiceError(403, "NOT_IN_ROOM", "Você não está sentado nesta sala.");
    }
    seat.ready = !seat.ready;
    return { patch: { lobby: nextLobby } };
  });
  return updated!;
}

export async function addBotToRoom(code: string, hostId: string): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    if (room.hostUserId !== hostId) {
      throw new ServiceError(403, "HOST_ONLY", "Apenas o administrador da sala pode adicionar Bots.");
    }
    if (room.status !== "WAITING") {
      throw new ServiceError(400, "ROOM_ALREADY_STARTED", "Não é possível adicionar Bots após o início.");
    }
    if (room.lobby.seats.length >= room.maxPlayers) {
      throw new ServiceError(400, "ROOM_FULL", "A sala já atingiu o limite de jogadores.");
    }

    const nextLobby = structuredClone(room.lobby);
    const usedNames = new Set(nextLobby.seats.map((s) => s.name));
    const baseName =
      BOT_NAMES.find((n) => !usedNames.has(`${n} (Bot)`)) ??
      `Agente ${nextLobby.seats.length + 1}`;
    const botName = `${baseName} (Bot)`;

    nextLobby.seats.push({
      id: `bot_${crypto.randomBytes(4).toString("hex")}`,
      name: botName,
      isBot: true,
      ready: true,
    });
    nextLobby.chat.push({
      id: `sys-${Date.now()}`,
      senderId: "system",
      senderName: "Corte",
      text: `${botName} ocupou um assento na mesa.`,
      timestamp: Date.now(),
    });
    nextLobby.chat = nextLobby.chat.slice(-40);

    return { patch: { lobby: nextLobby } };
  });
  return updated!;
}

export async function removeBotFromRoom(
  code: string,
  hostId: string,
  botId: string
): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    if (room.hostUserId !== hostId) {
      throw new ServiceError(403, "HOST_ONLY", "Apenas o administrador pode remover Bots.");
    }
    if (room.status !== "WAITING") {
      throw new ServiceError(400, "ROOM_ALREADY_STARTED", "A partida já começou.");
    }

    const nextLobby = structuredClone(room.lobby);
    const target = nextLobby.seats.find((s) => s.id === botId && s.isBot);
    if (!target) {
      throw new ServiceError(404, "BOT_NOT_FOUND", "Bot não encontrado.");
    }
    nextLobby.seats = nextLobby.seats.filter((s) => s.id !== botId);
    return { patch: { lobby: nextLobby } };
  });
  return updated!;
}

export async function updateRoomSettings(
  code: string,
  hostId: string,
  input: {
    allowSpectators?: boolean;
    isPrivate?: boolean;
    reactionTimeoutSec?: number;
  }
): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    if (room.hostUserId !== hostId) {
      throw new ServiceError(
        403,
        "HOST_ONLY",
        "Apenas o administrador da sala pode alterar configurações."
      );
    }

    const nextLobby = structuredClone(room.lobby);
    const patch: Parameters<ReturnType<typeof getStore>["updateRoomOptimistic"]>[2] = {};

    if (typeof input.allowSpectators === "boolean" && input.allowSpectators !== room.allowSpectators) {
      patch.allowSpectators = input.allowSpectators;
      nextLobby.chat.push({
        id: `sys-${Date.now()}`,
        senderId: "system",
        senderName: "Corte",
        text: input.allowSpectators
          ? "O administrador habilitou a entrada de espectadores."
          : "O administrador desabilitou espectadores nesta sala.",
        timestamp: Date.now(),
      });
    }

    if (typeof input.isPrivate === "boolean") {
      patch.isPrivate = input.isPrivate;
    }

    if (typeof input.reactionTimeoutSec === "number" && room.status === "WAITING") {
      patch.reactionTimeoutSec = Math.min(30, Math.max(8, Math.floor(input.reactionTimeoutSec)));
    }

    nextLobby.chat = nextLobby.chat.slice(-40);
    patch.lobby = nextLobby;
    return { patch };
  });

  return updated!;
}

export async function addChatMessage(
  code: string,
  user: SessionUser,
  text: string
): Promise<RoomRecord> {
  const cleaned = text.trim().slice(0, 200);
  if (!cleaned) {
    throw new ServiceError(400, "EMPTY_MESSAGE", "Mensagem vazia.");
  }

  const updated = await mutateRoom(code, async (room) => {
    const isSeated = room.lobby.seats.some((s) => !s.isBot && s.id === user.userId);
    if (!isSeated) {
      throw new ServiceError(403, "CHAT_PLAYERS_ONLY", "Apenas jogadores na sala podem enviar mensagens.");
    }

    const nextLobby = structuredClone(room.lobby);
    nextLobby.chat.push({
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      senderId: user.userId,
      senderName: user.username,
      text: cleaned,
      timestamp: Date.now(),
    });
    nextLobby.chat = nextLobby.chat.slice(-40);
    return { patch: { lobby: nextLobby } };
  });

  return updated!;
}

export async function startRoomGame(code: string, hostId: string): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    if (room.hostUserId !== hostId) {
      throw new ServiceError(403, "HOST_ONLY", "Apenas o administrador pode iniciar a partida.");
    }
    if (room.status === "IN_GAME") {
      throw new ServiceError(400, "ALREADY_STARTED", "A partida já está em andamento.");
    }
    if (room.lobby.seats.length < 2) {
      throw new ServiceError(
        400,
        "MIN_PLAYERS",
        "São necessários pelo menos 2 participantes (humanos ou Bots) para iniciar."
      );
    }

    const now = Date.now();
    const state = createGameState(
      room.lobby.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.isBot })),
      { reactionTimeoutSec: room.reactionTimeoutSec },
      now
    );

    const nextLobby = structuredClone(room.lobby);
    nextLobby.lastBotStepAt = now;
    nextLobby.matchStartedAt = now;

    return {
      patch: {
        status: "IN_GAME",
        state,
        lobby: nextLobby,
        phaseExpiresAt: state.phaseExpiresAt ? new Date(state.phaseExpiresAt) : null,
        matchRecorded: false,
      },
    };
  });

  return updated!;
}

function applyOneBotStep(state: GameState, now: number): GameState | null {
  for (const player of state.players) {
    if (!player.isBot || player.eliminated) continue;
    const move = decideBotMove(state, player.id);
    if (!move) continue;

    switch (move.type) {
      case "ACTION":
        return declareAction(state, player.id, move.action, move.targetId ?? null, now);
      case "PASS":
        return passReaction(state, player.id, now);
      case "CHALLENGE_ACTION":
        return challengeAction(state, player.id, now);
      case "BLOCK":
        return declareBlock(state, player.id, move.role, now);
      case "CHALLENGE_BLOCK":
        return challengeBlock(state, player.id, now);
      case "CHOOSE_LOSE":
        return chooseInfluenceToLose(state, player.id, move.cardId, now);
      case "EXCHANGE":
        return resolveExchange(state, player.id, move.keepCardIds, now);
    }
  }
  return null;
}

async function advanceRoomTimersAndBots(room: RoomRecord): Promise<RoomRecord> {
  if (room.status !== "IN_GAME" || !room.state) {
    return room;
  }

  const now = Date.now();
  let nextState = room.state;
  let changed = false;
  let botActed = false;

  // 1. Checar expiração do timer da fase atual
  const timeoutResult = resolveTimeoutIfExpired(nextState, now);
  if (timeoutResult.changed) {
    nextState = timeoutResult.state;
    changed = true;
  }

  // 2. Se ainda estiver em jogo e passou o intervalo humano de Bot, executar 1 ação de Bot
  if (
    !changed &&
    nextState.phase !== "GAME_OVER" &&
    now - room.lobby.lastBotStepAt >= BOT_STEP_DELAY_MS
  ) {
    // Em janela de reação, dar um pequeno respiro (1.4s) antes do Bot reagir/passar
    const reactionReady =
      (nextState.phase !== "ACTION_REACTION" && nextState.phase !== "BLOCK_REACTION") ||
      now - nextState.phaseStartedAt >= 1200;

    if (reactionReady) {
      try {
        const stepped = applyOneBotStep(nextState, now);
        if (stepped) {
          nextState = stepped;
          changed = true;
          botActed = true;
        }
      } catch {
        // Ignora caso algum estado mude concorrentemente
      }
    }
  }

  if (!changed) {
    return room;
  }

  const store = getStore();
  const nextLobby = structuredClone(room.lobby);
  if (botActed) {
    nextLobby.lastBotStepAt = now;
  }

  const isGameOver = nextState.phase === "GAME_OVER";
  const updated = await store.updateRoomOptimistic(room.id, room.version, {
    status: isGameOver ? "FINISHED" : "IN_GAME",
    state: nextState,
    lobby: nextLobby,
    phaseExpiresAt: nextState.phaseExpiresAt ? new Date(nextState.phaseExpiresAt) : null,
  });

  if (!updated) {
    // Outro request atualizou antes; recarrega versão mais recente
    const refreshed = await store.findRoomByCode(room.code);
    return refreshed ?? room;
  }

  if (isGameOver && !updated.matchRecorded) {
    await finalizeMatchRecord(updated);
    const reloaded = await store.findRoomByCode(room.code);
    return reloaded ?? updated;
  }

  return updated;
}

async function finalizeMatchRecord(room: RoomRecord): Promise<void> {
  if (!room.state || room.state.phase !== "GAME_OVER" || room.matchRecorded) return;
  const store = getStore();

  // Trava otimisticamente para gravar a partida exatamente 1 vez
  const locked = await store.updateRoomOptimistic(room.id, room.version, {
    matchRecorded: true,
    status: "FINISHED",
  });
  if (!locked) return;

  const winner = room.state.players.find((p) => p.id === room.state!.winnerId) ?? null;
  await store.recordFinishedMatch({
    roomId: room.id,
    winnerUserId: winner && !winner.isBot ? winner.id : null,
    winnerName: winner?.name ?? "Desconhecido",
    totalTurns: room.state.turnNumber,
    startedAt: new Date(room.lobby.matchStartedAt ?? room.createdAt.getTime()),
    players: room.state.players.map((p) => ({
      userId: p.isBot ? null : p.id,
      seatName: p.name,
      seatIndex: p.seatIndex,
      isBot: p.isBot,
      finalRank: p.id === winner?.id ? 1 : 2,
      challengesWon: p.stats.challengesWon,
      bluffsSucceeded: p.stats.bluffsSucceeded,
    })),
  });
}

export type GameActionCommand =
  | { kind: "DECLARE_ACTION"; action: ActionType; targetId?: string | null }
  | { kind: "PASS" }
  | { kind: "CHALLENGE_ACTION" }
  | { kind: "DECLARE_BLOCK"; role: Role }
  | { kind: "CHALLENGE_BLOCK" }
  | { kind: "CHOOSE_LOSE"; cardId: string }
  | { kind: "RESOLVE_EXCHANGE"; keepCardIds: string[] };

export async function performGameCommand(
  code: string,
  userId: string,
  command: GameActionCommand
): Promise<RoomRecord> {
  const updated = await mutateRoom(code, async (room) => {
    if (room.status !== "IN_GAME" || !room.state) {
      throw new ServiceError(400, "NOT_IN_GAME", "A partida não está em andamento.");
    }

    const now = Date.now();
    let current = resolveTimeoutIfExpired(room.state, now).state;

    try {
      switch (command.kind) {
        case "DECLARE_ACTION":
          current = declareAction(current, userId, command.action, command.targetId ?? null, now);
          break;
        case "PASS":
          current = passReaction(current, userId, now);
          break;
        case "CHALLENGE_ACTION":
          current = challengeAction(current, userId, now);
          break;
        case "DECLARE_BLOCK":
          current = declareBlock(current, userId, command.role, now);
          break;
        case "CHALLENGE_BLOCK":
          current = challengeBlock(current, userId, now);
          break;
        case "CHOOSE_LOSE":
          current = chooseInfluenceToLose(current, userId, command.cardId, now);
          break;
        case "RESOLVE_EXCHANGE":
          current = resolveExchange(current, userId, command.keepCardIds, now);
          break;
      }
    } catch (err) {
      if (err instanceof EngineError) {
        throw new ServiceError(400, err.code, err.message);
      }
      throw err;
    }

    const nextLobby = structuredClone(room.lobby);
    nextLobby.lastBotStepAt = now;
    const isGameOver = current.phase === "GAME_OVER";

    return {
      patch: {
        status: isGameOver ? "FINISHED" : "IN_GAME",
        state: current,
        lobby: nextLobby,
        phaseExpiresAt: current.phaseExpiresAt ? new Date(current.phaseExpiresAt) : null,
      },
    };
  });

  if (!updated) {
    throw new ServiceError(404, "ROOM_NOT_FOUND", "Sala não encontrada.");
  }

  if (updated.state?.phase === "GAME_OVER" && !updated.matchRecorded) {
    await finalizeMatchRecord(updated);
    const reloaded = await getStore().findRoomByCode(code);
    return reloaded ?? updated;
  }

  return updated;
}

export async function getRoomSnapshot(
  code: string,
  viewer: SessionUser | null,
  sinceVersion?: number
): Promise<RoomSnapshotResponse> {
  const store = getStore();
  let room = await store.findRoomByCode(code);
  if (!room) {
    throw new ServiceError(404, "ROOM_NOT_FOUND", "Sala não encontrada.");
  }

  room = await advanceRoomTimersAndBots(room);

  const isPlayer = Boolean(
    viewer && room.lobby.seats.some((s) => !s.isBot && s.id === viewer.userId)
  );

  let viewerRole: ViewerRole = "VISITOR";
  if (isPlayer) {
    viewerRole = "PLAYER";
  } else if (room.status === "IN_GAME" || room.status === "FINISHED") {
    if (!room.allowSpectators) {
      throw new ServiceError(
        403,
        "SPECTATORS_DISABLED",
        "O administrador desta sala não habilitou a entrada de espectadores."
      );
    }
    viewerRole = "SPECTATOR";
  }

  if (sinceVersion !== undefined && sinceVersion === room.version) {
    return {
      unchanged: true,
      version: room.version,
      serverNow: Date.now(),
    };
  }

  const sanitizedGame = room.state
    ? sanitizeGameStateForViewer(room.state, viewer?.userId ?? null, viewerRole !== "PLAYER")
    : null;

  return {
    version: room.version,
    serverNow: Date.now(),
    room: {
      code: room.code,
      name: room.name,
      status: room.status,
      hostUserId: room.hostUserId,
      isPrivate: room.isPrivate,
      allowSpectators: room.allowSpectators,
      maxPlayers: room.maxPlayers,
      reactionTimeoutSec: room.reactionTimeoutSec,
      seats: room.lobby.seats,
      chat: room.lobby.chat,
      viewerRole,
      isHost: Boolean(viewer && viewer.userId === room.hostUserId),
    },
    game: sanitizedGame,
  };
}
