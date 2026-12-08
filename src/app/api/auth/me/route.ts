import { NextResponse } from "next/server";
import { handleApiError, optionalSession } from "@/server/http";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await optionalSession();
    return NextResponse.json(
      { user, storageMode: getStore().mode },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
