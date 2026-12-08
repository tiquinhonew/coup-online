import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/server/auth";
import { handleApiError } from "@/server/http";
import { ServiceError } from "@/server/roomService";
import { getStore } from "@/server/store";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Usuário precisa ter pelo menos 3 caracteres.")
    .max(24, "Usuário pode ter no máximo 24 caracteres.")
    .regex(/^[a-zA-Z0-9_-]+$/, "Use apenas letras, números, _ ou -."),
  password: z.string().min(6, "A senha precisa ter pelo menos 6 caracteres.").max(72),
});

export async function POST(request: Request) {
  try {
    const body = registerSchema.parse(await request.json());
    const store = getStore();

    const existing = await store.findUserByUsername(body.username);
    if (existing) {
      throw new ServiceError(409, "USERNAME_TAKEN", "Este nome de usuário já está em uso.");
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await store.createUser({
      username: body.username,
      passwordHash,
      isGuest: false,
    });

    const session = {
      userId: created.id,
      username: created.username,
      isGuest: false,
    };
    await setSessionCookie(session);

    return NextResponse.json({ user: session }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
