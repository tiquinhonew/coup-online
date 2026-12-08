import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/server/auth";
import { handleApiError } from "@/server/http";
import { ServiceError } from "@/server/roomService";
import { getStore } from "@/server/store";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Informe seu usuário."),
  password: z.string().min(1, "Informe sua senha."),
});

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await request.json());
    const store = getStore();

    const user = await store.findUserByUsername(body.username);
    if (!user || !user.passwordHash) {
      throw new ServiceError(401, "INVALID_CREDENTIALS", "Usuário ou senha inválidos.");
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      throw new ServiceError(401, "INVALID_CREDENTIALS", "Usuário ou senha inválidos.");
    }

    const session = {
      userId: user.id,
      username: user.username,
      isGuest: false,
    };
    await setSessionCookie(session);

    return NextResponse.json({ user: session });
  } catch (err) {
    return handleApiError(err);
  }
}
