import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getCurrentSession, setSessionCookie, type SessionUser } from "./auth";
import { ServiceError, ensureSessionUserExists } from "./roomService";

export async function requireSession(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) {
    throw new ServiceError(401, "UNAUTHENTICATED", "Escolha um apelido ou faça login para continuar.");
  }
  const verified = await ensureSessionUserExists(session);
  if (verified.userId !== session.userId || verified.username !== session.username) {
    await setSessionCookie(verified);
  }
  return verified;
}

export async function optionalSession(): Promise<SessionUser | null> {
  const session = await getCurrentSession();
  if (!session) return null;
  const verified = await ensureSessionUserExists(session);
  if (verified.userId !== session.userId || verified.username !== session.username) {
    await setSessionCookie(verified);
  }
  return verified;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ServiceError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: err.issues[0]?.message ?? "Dados inválidos.", code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }
  console.error("[API ERROR]", err);
  return NextResponse.json(
    { error: "Erro interno no servidor.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
