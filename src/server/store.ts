import crypto from "crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import type { GameState } from "@/engine/types";

export type RoomStatusValue = "WAITING" | "IN_GAME" | "FINISHED";

export interface LobbySeat {
  id: string;
  name: string;
  isBot: boolean;
  ready: boolean;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface RoomLobbyData {
  seats: LobbySeat[];
  chat: RoomChatMessage[];
  lastBotStepAt: number;
  matchStartedAt: number | null;
}

export interface UserRecord {
  id: string;
  username: string;
  passwordHash: string | null;
  isGuest: boolean;
  gamesPlayed: number;
  gamesWon: number;
  challengesWon: number;
  bluffsSucceeded: number;
  createdAt: Date;
}

export interface RoomRecord {
  id: string;
  code: string;
  name: string;
  hostUserId: string;
  status: RoomStatusValue;
  isPrivate: boolean;
  allowSpectators: boolean;
  maxPlayers: number;
  reactionTimeoutSec: number;
  version: number;
  lobby: RoomLobbyData;
  state: GameState | null;
  phaseExpiresAt: Date | null;
  matchRecorded: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MatchSummaryRecord {
  id: string;
  roomId: string;
  winnerUserId: string | null;
  winnerName: string;
  totalTurns: number;
  startedAt: Date;
  endedAt: Date;
}

export interface DataStore {
  readonly mode: "mysql" | "memory";
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByUsername(username: string): Promise<UserRecord | null>;
  createUser(input: {
    username: string;
    passwordHash?: string | null;
    isGuest: boolean;
  }): Promise<UserRecord>;
  listLeaderboard(limit: number): Promise<UserRecord[]>;
  listRecentMatches(limit: number): Promise<MatchSummaryRecord[]>;

  createRoom(input: {
    code: string;
    name: string;
    hostUserId: string;
    isPrivate: boolean;
    allowSpectators: boolean;
    maxPlayers: number;
    reactionTimeoutSec: number;
    lobby: RoomLobbyData;
  }): Promise<RoomRecord>;
  findRoomByCode(code: string): Promise<RoomRecord | null>;
  listActiveRooms(): Promise<RoomRecord[]>;
  updateRoomOptimistic(
    roomId: string,
    expectedVersion: number,
    patch: Partial<{
      hostUserId: string;
      status: RoomStatusValue;
      isPrivate: boolean;
      allowSpectators: boolean;
      reactionTimeoutSec: number;
      lobby: RoomLobbyData;
      state: GameState | null;
      phaseExpiresAt: Date | null;
      matchRecorded: boolean;
    }>
  ): Promise<RoomRecord | null>;
  deleteRoom(roomId: string): Promise<void>;

  recordFinishedMatch(input: {
    roomId: string;
    winnerUserId: string | null;
    winnerName: string;
    totalTurns: number;
    startedAt: Date;
    players: Array<{
      userId: string | null;
      seatName: string;
      seatIndex: number;
      isBot: boolean;
      finalRank: number;
      challengesWon: number;
      bluffsSucceeded: number;
    }>;
  }): Promise<void>;
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

class MemoryStore implements DataStore {
  readonly mode = "memory" as const;
  private users = new Map<string, UserRecord>();
  private rooms = new Map<string, RoomRecord>();
  private matches: MatchSummaryRecord[] = [];

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const normalized = username.toLowerCase();
    for (const u of this.users.values()) {
      if (u.username.toLowerCase() === normalized) return u;
    }
    return null;
  }

  async createUser(input: {
    username: string;
    passwordHash?: string | null;
    isGuest: boolean;
  }): Promise<UserRecord> {
    const user: UserRecord = {
      id: generateId("usr"),
      username: input.username,
      passwordHash: input.passwordHash ?? null,
      isGuest: input.isGuest,
      gamesPlayed: 0,
      gamesWon: 0,
      challengesWon: 0,
      bluffsSucceeded: 0,
      createdAt: new Date(),
    };
    this.users.set(user.id, user);
    return user;
  }

  async listLeaderboard(limit: number): Promise<UserRecord[]> {
    return Array.from(this.users.values())
      .filter((u) => u.gamesPlayed > 0)
      .sort((a, b) => {
        if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;
        if (b.challengesWon !== a.challengesWon) return b.challengesWon - a.challengesWon;
        return b.bluffsSucceeded - a.bluffsSucceeded;
      })
      .slice(0, limit);
  }

  async listRecentMatches(limit: number): Promise<MatchSummaryRecord[]> {
    return [...this.matches]
      .sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime())
      .slice(0, limit);
  }

  async createRoom(input: {
    code: string;
    name: string;
    hostUserId: string;
    isPrivate: boolean;
    allowSpectators: boolean;
    maxPlayers: number;
    reactionTimeoutSec: number;
    lobby: RoomLobbyData;
  }): Promise<RoomRecord> {
    const now = new Date();
    const room: RoomRecord = {
      id: generateId("room"),
      code: input.code,
      name: input.name,
      hostUserId: input.hostUserId,
      status: "WAITING",
      isPrivate: input.isPrivate,
      allowSpectators: input.allowSpectators,
      maxPlayers: input.maxPlayers,
      reactionTimeoutSec: input.reactionTimeoutSec,
      version: 1,
      lobby: structuredClone(input.lobby),
      state: null,
      phaseExpiresAt: null,
      matchRecorded: false,
      createdAt: now,
      updatedAt: now,
    };
    this.rooms.set(room.id, room);
    return structuredClone(room);
  }

  async findRoomByCode(code: string): Promise<RoomRecord | null> {
    const target = code.toUpperCase();
    for (const r of this.rooms.values()) {
      if (r.code.toUpperCase() === target) {
        return structuredClone(r);
      }
    }
    return null;
  }

  async listActiveRooms(): Promise<RoomRecord[]> {
    const cutoff = Date.now() - 1000 * 60 * 60 * 6; // 6 horas
    return Array.from(this.rooms.values())
      .filter((r) => r.status !== "FINISHED" && r.updatedAt.getTime() >= cutoff)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((r) => structuredClone(r));
  }

  async updateRoomOptimistic(
    roomId: string,
    expectedVersion: number,
    patch: Partial<{
      hostUserId: string;
      status: RoomStatusValue;
      isPrivate: boolean;
      allowSpectators: boolean;
      reactionTimeoutSec: number;
      lobby: RoomLobbyData;
      state: GameState | null;
      phaseExpiresAt: Date | null;
      matchRecorded: boolean;
    }>
  ): Promise<RoomRecord | null> {
    const existing = this.rooms.get(roomId);
    if (!existing || existing.version !== expectedVersion) {
      return null;
    }

    const updated: RoomRecord = {
      ...existing,
      ...patch,
      lobby: patch.lobby ? structuredClone(patch.lobby) : existing.lobby,
      state: patch.state !== undefined ? structuredClone(patch.state) : existing.state,
      version: existing.version + 1,
      updatedAt: new Date(),
    };

    this.rooms.set(roomId, updated);
    return structuredClone(updated);
  }

  async deleteRoom(roomId: string): Promise<void> {
    this.rooms.delete(roomId);
  }

  async recordFinishedMatch(input: {
    roomId: string;
    winnerUserId: string | null;
    winnerName: string;
    totalTurns: number;
    startedAt: Date;
    players: Array<{
      userId: string | null;
      seatName: string;
      seatIndex: number;
      isBot: boolean;
      finalRank: number;
      challengesWon: number;
      bluffsSucceeded: number;
    }>;
  }): Promise<void> {
    this.matches.push({
      id: generateId("match"),
      roomId: input.roomId,
      winnerUserId: input.winnerUserId,
      winnerName: input.winnerName,
      totalTurns: input.totalTurns,
      startedAt: input.startedAt,
      endedAt: new Date(),
    });

    for (const p of input.players) {
      if (!p.userId || p.isBot) continue;
      const user = this.users.get(p.userId);
      if (!user) continue;
      user.gamesPlayed += 1;
      if (p.finalRank === 1) user.gamesWon += 1;
      user.challengesWon += p.challengesWon;
      user.bluffsSucceeded += p.bluffsSucceeded;
    }
  }
}

function mapPrismaRoom(row: {
  id: string;
  code: string;
  name: string;
  hostUserId: string;
  status: RoomStatusValue;
  isPrivate: boolean;
  allowSpectators: boolean;
  maxPlayers: number;
  reactionTimeoutSec: number;
  version: number;
  lobbyJson: Prisma.JsonValue;
  stateJson: Prisma.JsonValue | null;
  phaseExpiresAt: Date | null;
  matchRecorded: boolean;
  createdAt: Date;
  updatedAt: Date;
}): RoomRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    hostUserId: row.hostUserId,
    status: row.status,
    isPrivate: row.isPrivate,
    allowSpectators: row.allowSpectators,
    maxPlayers: row.maxPlayers,
    reactionTimeoutSec: row.reactionTimeoutSec,
    version: row.version,
    lobby: row.lobbyJson as unknown as RoomLobbyData,
    state: row.stateJson ? (row.stateJson as unknown as GameState) : null,
    phaseExpiresAt: row.phaseExpiresAt,
    matchRecorded: row.matchRecorded,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

class PrismaStore implements DataStore {
  readonly mode = "mysql" as const;
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  async createUser(input: {
    username: string;
    passwordHash?: string | null;
    isGuest: boolean;
  }): Promise<UserRecord> {
    return this.prisma.user.create({
      data: {
        username: input.username,
        passwordHash: input.passwordHash ?? null,
        isGuest: input.isGuest,
      },
    });
  }

  async listLeaderboard(limit: number): Promise<UserRecord[]> {
    return this.prisma.user.findMany({
      where: { gamesPlayed: { gt: 0 } },
      orderBy: [{ gamesWon: "desc" }, { challengesWon: "desc" }, { bluffsSucceeded: "desc" }],
      take: limit,
    });
  }

  async listRecentMatches(limit: number): Promise<MatchSummaryRecord[]> {
    return this.prisma.match.findMany({
      orderBy: { endedAt: "desc" },
      take: limit,
    });
  }

  async createRoom(input: {
    code: string;
    name: string;
    hostUserId: string;
    isPrivate: boolean;
    allowSpectators: boolean;
    maxPlayers: number;
    reactionTimeoutSec: number;
    lobby: RoomLobbyData;
  }): Promise<RoomRecord> {
    const row = await this.prisma.room.create({
      data: {
        code: input.code,
        name: input.name,
        hostUserId: input.hostUserId,
        status: "WAITING",
        isPrivate: input.isPrivate,
        allowSpectators: input.allowSpectators,
        maxPlayers: input.maxPlayers,
        reactionTimeoutSec: input.reactionTimeoutSec,
        version: 1,
        lobbyJson: input.lobby as unknown as Prisma.InputJsonValue,
      },
    });
    return mapPrismaRoom(row);
  }

  async findRoomByCode(code: string): Promise<RoomRecord | null> {
    const row = await this.prisma.room.findUnique({
      where: { code: code.toUpperCase() },
    });
    return row ? mapPrismaRoom(row) : null;
  }

  async listActiveRooms(): Promise<RoomRecord[]> {
    const cutoff = new Date(Date.now() - 1000 * 60 * 60 * 6);
    const rows = await this.prisma.room.findMany({
      where: {
        status: { in: ["WAITING", "IN_GAME"] },
        updatedAt: { gte: cutoff },
      },
      orderBy: { updatedAt: "desc" },
      take: 40,
    });
    return rows.map(mapPrismaRoom);
  }

  async updateRoomOptimistic(
    roomId: string,
    expectedVersion: number,
    patch: Partial<{
      hostUserId: string;
      status: RoomStatusValue;
      isPrivate: boolean;
      allowSpectators: boolean;
      reactionTimeoutSec: number;
      lobby: RoomLobbyData;
      state: GameState | null;
      phaseExpiresAt: Date | null;
      matchRecorded: boolean;
    }>
  ): Promise<RoomRecord | null> {
    const data: Prisma.RoomUncheckedUpdateManyInput = {
      version: { increment: 1 },
    };

    if (patch.hostUserId !== undefined) data.hostUserId = patch.hostUserId;
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.isPrivate !== undefined) data.isPrivate = patch.isPrivate;
    if (patch.allowSpectators !== undefined) data.allowSpectators = patch.allowSpectators;
    if (patch.reactionTimeoutSec !== undefined) data.reactionTimeoutSec = patch.reactionTimeoutSec;
    if (patch.lobby !== undefined) {
      data.lobbyJson = patch.lobby as unknown as Prisma.InputJsonValue;
    }
    if (patch.state !== undefined) {
      data.stateJson =
        patch.state === null
          ? Prisma.DbNull
          : (patch.state as unknown as Prisma.InputJsonValue);
    }
    if (patch.phaseExpiresAt !== undefined) data.phaseExpiresAt = patch.phaseExpiresAt;
    if (patch.matchRecorded !== undefined) data.matchRecorded = patch.matchRecorded;

    const result = await this.prisma.room.updateMany({
      where: { id: roomId, version: expectedVersion },
      data,
    });

    if (result.count === 0) return null;
    const updated = await this.prisma.room.findUnique({ where: { id: roomId } });
    return updated ? mapPrismaRoom(updated) : null;
  }

  async deleteRoom(roomId: string): Promise<void> {
    await this.prisma.room.delete({ where: { id: roomId } });
  }

  async recordFinishedMatch(input: {
    roomId: string;
    winnerUserId: string | null;
    winnerName: string;
    totalTurns: number;
    startedAt: Date;
    players: Array<{
      userId: string | null;
      seatName: string;
      seatIndex: number;
      isBot: boolean;
      finalRank: number;
      challengesWon: number;
      bluffsSucceeded: number;
    }>;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.match.create({
        data: {
          roomId: input.roomId,
          winnerUserId: input.winnerUserId,
          winnerName: input.winnerName,
          totalTurns: input.totalTurns,
          startedAt: input.startedAt,
          players: {
            create: input.players.map((p) => ({
              userId: p.isBot ? null : p.userId,
              seatName: p.seatName,
              seatIndex: p.seatIndex,
              isBot: p.isBot,
              finalRank: p.finalRank,
              challengesWon: p.challengesWon,
              bluffsSucceeded: p.bluffsSucceeded,
            })),
          },
        },
      });

      for (const p of input.players) {
        if (!p.userId || p.isBot) continue;
        await tx.user.update({
          where: { id: p.userId },
          data: {
            gamesPlayed: { increment: 1 },
            gamesWon: p.finalRank === 1 ? { increment: 1 } : undefined,
            challengesWon: { increment: p.challengesWon },
            bluffsSucceeded: { increment: p.bluffsSucceeded },
          },
        });
      }
    });
  }
}

const globalForStore = globalThis as unknown as {
  __coupStore?: DataStore;
  __coupPrisma?: PrismaClient;
};

export function getStore(): DataStore {
  if (globalForStore.__coupStore) {
    return globalForStore.__coupStore;
  }

  const forcedMode = process.env.STORAGE_MODE;
  const hasDbUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);

  if (forcedMode !== "memory" && hasDbUrl) {
    const prisma = globalForStore.__coupPrisma ?? new PrismaClient();
    globalForStore.__coupPrisma = prisma;
    globalForStore.__coupStore = new PrismaStore(prisma);
  } else {
    globalForStore.__coupStore = new MemoryStore();
  }

  return globalForStore.__coupStore;
}
