import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, optionalSession, requireSession } from "@/server/http";
import { createRoom, listRoomsForLobby } from "@/server/roomService";

export const dynamic = "force-dynamic";

const createRoomSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome para a sala.").max(60),
  maxPlayers: z.number().int().min(2).max(6).default(6),
  isPrivate: z.boolean().default(false),
  allowSpectators: z.boolean().default(false),
  reactionTimeoutSec: z.number().int().min(8).max(30).default(15),
  quickBotCount: z.number().int().min(0).max(5).optional(),
});

export async function GET() {
  try {
    const viewer = await optionalSession();
    const rooms = await listRoomsForLobby(viewer);
    return NextResponse.json(
      { rooms, serverNow: Date.now() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSession();
    const body = createRoomSchema.parse(await request.json());
    const room = await createRoom(user, body);
    return NextResponse.json({ code: room.code, roomId: room.id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
