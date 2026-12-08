import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/server/auth";
import { handleApiError } from "@/server/http";
import { getStore } from "@/server/store";

const guestSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "O apelido precisa ter pelo menos 2 caracteres.")
    .max(24, "O apelido pode ter no máximo 24 caracteres.")
    .regex(/^[a-zA-Z0-9À-ÿ _-]+$/, "Use apenas letras, números, espaços, _ ou -."),
});

export async function POST(request: Request) {
  try {
    const body = guestSchema.parse(await request.json());
    const store = getStore();

    let finalName = body.username;
    const existing = await store.findUserByUsername(finalName);
    if (existing) {
      finalName = `${finalName.slice(0, 19)}_${crypto.randomBytes(2).toString("hex")}`;
    }

    const created = await store.createUser({
      username: finalName,
      isGuest: true,
    });

    const session = {
      userId: created.id,
      username: created.username,
      isGuest: true,
    };
    await setSessionCookie(session);

    return NextResponse.json({ user: session });
  } catch (err) {
    return handleApiError(err);
  }
}
