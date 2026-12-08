import { NextResponse } from "next/server";
import { handleApiError, optionalSession } from "@/server/http";
import { getRoomSnapshot } from "@/server/roomService";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const viewer = await optionalSession();
    const { searchParams } = new URL(request.url);
    const sinceParam = searchParams.get("sinceVersion");
    const sinceVersion = sinceParam !== null ? Number.parseInt(sinceParam, 10) : undefined;

    const snapshot = await getRoomSnapshot(
      code,
      viewer,
      Number.isFinite(sinceVersion) ? sinceVersion : undefined
    );

    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
