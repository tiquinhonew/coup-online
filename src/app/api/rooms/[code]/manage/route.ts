import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSession } from "@/server/http";
import {
  addBotToRoom,
  addChatMessage,
  getRoomSnapshot,
  joinRoom,
  leaveRoom,
  removeBotFromRoom,
  startRoomGame,
  togglePlayerReady,
  updateRoomSettings,
} from "@/server/roomService";

const manageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("JOIN") }),
  z.object({ type: z.literal("LEAVE") }),
  z.object({ type: z.literal("TOGGLE_READY") }),
  z.object({ type: z.literal("ADD_BOT") }),
  z.object({ type: z.literal("REMOVE_BOT"), botId: z.string().min(1) }),
  z.object({
    type: z.literal("UPDATE_SETTINGS"),
    allowSpectators: z.boolean().optional(),
    isPrivate: z.boolean().optional(),
    reactionTimeoutSec: z.number().int().min(8).max(30).optional(),
  }),
  z.object({ type: z.literal("START") }),
  z.object({ type: z.literal("CHAT"), text: z.string().trim().min(1).max(200) }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const user = await requireSession();
    const body = manageSchema.parse(await request.json());

    switch (body.type) {
      case "JOIN":
        await joinRoom(code, user);
        break;
      case "LEAVE": {
        const remaining = await leaveRoom(code, user.userId);
        if (!remaining) {
          return NextResponse.json({ deleted: true });
        }
        break;
      }
      case "TOGGLE_READY":
        await togglePlayerReady(code, user.userId);
        break;
      case "ADD_BOT":
        await addBotToRoom(code, user.userId);
        break;
      case "REMOVE_BOT":
        await removeBotFromRoom(code, user.userId, body.botId);
        break;
      case "UPDATE_SETTINGS":
        await updateRoomSettings(code, user.userId, {
          allowSpectators: body.allowSpectators,
          isPrivate: body.isPrivate,
          reactionTimeoutSec: body.reactionTimeoutSec,
        });
        break;
      case "START":
        await startRoomGame(code, user.userId);
        break;
      case "CHAT":
        await addChatMessage(code, user, body.text);
        break;
    }

    const snapshot = await getRoomSnapshot(code, user);
    return NextResponse.json(snapshot);
  } catch (err) {
    return handleApiError(err);
  }
}
