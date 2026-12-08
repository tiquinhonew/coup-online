import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSession } from "@/server/http";
import { getRoomSnapshot, performGameCommand } from "@/server/roomService";

const roleEnum = z.enum(["DUKE", "ASSASSIN", "CAPTAIN", "AMBASSADOR", "CONTESSA"]);
const actionEnum = z.enum([
  "INCOME",
  "FOREIGN_AID",
  "COUP",
  "TAX",
  "ASSASSINATE",
  "STEAL",
  "EXCHANGE",
]);

const commandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("DECLARE_ACTION"),
    action: actionEnum,
    targetId: z.string().nullable().optional(),
  }),
  z.object({ kind: z.literal("PASS") }),
  z.object({ kind: z.literal("CHALLENGE_ACTION") }),
  z.object({ kind: z.literal("DECLARE_BLOCK"), role: roleEnum }),
  z.object({ kind: z.literal("CHALLENGE_BLOCK") }),
  z.object({ kind: z.literal("CHOOSE_LOSE"), cardId: z.string().min(1) }),
  z.object({
    kind: z.literal("RESOLVE_EXCHANGE"),
    keepCardIds: z.array(z.string().min(1)).min(1).max(2),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const user = await requireSession();
    const command = commandSchema.parse(await request.json());

    await performGameCommand(code, user.userId, command);
    const snapshot = await getRoomSnapshot(code, user);
    return NextResponse.json(snapshot);
  } catch (err) {
    return handleApiError(err);
  }
}
