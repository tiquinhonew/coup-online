import { NextResponse } from "next/server";
import { handleApiError } from "@/server/http";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const store = getStore();
    const [leaders, recentMatches] = await Promise.all([
      store.listLeaderboard(30),
      store.listRecentMatches(15),
    ]);

    return NextResponse.json(
      {
        storageMode: store.mode,
        leaders: leaders.map((u) => ({
          id: u.id,
          username: u.username,
          isGuest: u.isGuest,
          gamesPlayed: u.gamesPlayed,
          gamesWon: u.gamesWon,
          winRate: u.gamesPlayed > 0 ? Math.round((u.gamesWon / u.gamesPlayed) * 100) : 0,
          challengesWon: u.challengesWon,
          bluffsSucceeded: u.bluffsSucceeded,
        })),
        recentMatches,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
