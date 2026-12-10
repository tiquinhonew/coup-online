"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Crown, Flame, Swords, Trophy } from "lucide-react";
import { Footer } from "@/components/ui/Footer";

interface LeaderRow {
  id: string;
  username: string;
  isGuest: boolean;
  gamesPlayed: number;
  gamesWon: number;
  winRate: number;
  challengesWon: number;
  bluffsSucceeded: number;
}

interface RecentMatch {
  id: string;
  winnerName: string;
  totalTurns: number;
  endedAt: string;
}

export default function RankingPage() {
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [recentMatches, setRecentMatches] = useState<RecentMatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/ranking", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setLeaders(data.leaders || []);
          setRecentMatches(data.recentMatches || []);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-[#c8a055]/20 bg-[#0d0c0a]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link href="/" className="btn-ink rounded p-2 transition">
              <ArrowLeft className="h-4 w-4 text-[#c8a055]" />
            </Link>
            <div>
              <h1 className="font-display text-xl font-bold tracking-wider text-[#f3ead8]">
                ANÁIS DA <span className="text-[#d4ab5f]">CORTE</span>
              </h1>
              <p className="font-mono text-[10px] tracking-[0.18em] text-[#9b8f79] uppercase">
                Ranking Global & Partidas Recentes
              </p>
            </div>
          </div>
          <Link href="/" className="btn-brass rounded px-4 py-2 text-xs font-bold">
            Voltar ao Salão
          </Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 pb-16 pt-8 lg:grid-cols-[1fr_300px]">
        <section className="court-panel rounded-lg p-6">
          <div className="mb-4 flex items-center gap-2.5 border-b border-[#c8a055]/20 pb-3">
            <Trophy className="h-5 w-5 text-[#d4ab5f]" />
            <h2 className="font-display text-2xl font-bold text-[#f3ead8]">
              Classificação Geral
            </h2>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 animate-pulse rounded bg-[#1a1713]" />
              ))}
            </div>
          ) : leaders.length === 0 ? (
            <div className="py-12 text-center">
              <Crown className="mx-auto h-9 w-9 text-[#c8a055]/40" />
              <p className="font-display mt-3 text-xl font-semibold text-[#e6dac3]">
                Nenhuma partida registrada ainda
              </p>
              <p className="mt-1 text-xs text-[#968973]">
                Vença uma mesa para gravar seu nome nos registros da Corte.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#c8a055]/20 font-mono text-[10px] tracking-wider text-[#9b8f79] uppercase">
                    <th className="py-2.5 pr-3">#</th>
                    <th className="py-2.5 pr-3">Jogador</th>
                    <th className="py-2.5 px-2 text-center">Vitórias</th>
                    <th className="py-2.5 px-2 text-center">Jogos</th>
                    <th className="py-2.5 px-2 text-center">Contestações</th>
                    <th className="py-2.5 pl-2 text-center">Blefes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c8a055]/10">
                  {leaders.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-[#1c1914]">
                      <td className="py-3 pr-3 font-mono font-bold text-[#d4ab5f]">
                        {idx + 1}º
                      </td>
                      <td className="py-3 pr-3">
                        <span className="font-display text-sm font-bold text-[#f3ead8]">
                          {row.username}
                        </span>
                        {row.isGuest && (
                          <span className="ml-2 font-mono text-[10px] text-[#8d816d]">
                            (convidado)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center font-mono font-bold text-[#6ec49c]">
                        {row.gamesWon}{" "}
                        <span className="text-[10px] font-normal text-[#968973]">
                          ({row.winRate}%)
                        </span>
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-[#cfc4b0]">
                        {row.gamesPlayed}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-[#8eb8e8]">
                        <span className="inline-flex items-center gap-1">
                          <Swords className="h-3 w-3" />
                          {row.challengesWon}
                        </span>
                      </td>
                      <td className="py-3 pl-2 text-center font-mono text-[#cfa2e8]">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3 w-3" />
                          {row.bluffsSucceeded}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="court-panel rounded-lg p-5">
          <h2 className="font-display border-b border-[#c8a055]/20 pb-3 text-xl font-bold text-[#f3ead8]">
            Partidas Recentes
          </h2>
          <div className="mt-4 space-y-2.5">
            {recentMatches.length === 0 ? (
              <p className="text-xs text-[#756b5b]">Nenhum desfecho registrado.</p>
            ) : (
              recentMatches.map((m) => (
                <div key={m.id} className="court-panel-subtle rounded px-3.5 py-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-[#e2be76]">
                      {m.winnerName}
                    </span>
                    <span className="font-mono text-[10px] text-[#9b8f79]">
                      {m.totalTurns} turnos
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] text-[#756b5b]">
                    {new Date(m.endedAt).toLocaleString("pt-BR")}
                  </p>
                </div>
              ))
            )}
          </div>
        </aside>
      </main>

      <Footer />
    </div>
  );
}
