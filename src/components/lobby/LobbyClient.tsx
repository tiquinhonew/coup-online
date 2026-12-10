"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Bot,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { RoleCard } from "@/components/game/RoleCard";
import { AuthModal, type ClientUser } from "@/components/ui/AuthModal";
import { Footer } from "@/components/ui/Footer";
import { RulesModal } from "@/components/ui/RulesModal";
import type { LobbyRoomSummary } from "@/server/roomService";

export function LobbyClient() {
  const router = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [storageMode, setStorageMode] = useState<"mysql" | "memory" | null>(null);
  const [rooms, setRooms] = useState<LobbyRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "WAITING" | "IN_GAME">("ALL");
  const [joinCode, setJoinCode] = useState("");
  const [showAuth, setShowAuth] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [roomName, setRoomName] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [isPrivate, setIsPrivate] = useState(false);
  const [allowSpectators, setAllowSpectators] = useState(true);
  const [reactionTimeoutSec, setReactionTimeoutSec] = useState(15);

  const loadSession = useCallback(async () => {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      setStorageMode(data.storageMode);
    }
  }, []);

  const loadRooms = useCallback(async () => {
    try {
      const res = await fetch("/api/rooms", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms || []);
      }
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
    void loadRooms();

    const interval = setInterval(() => {
      if (!document.hidden) {
        void loadRooms();
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [loadSession, loadRooms]);

  function ensureUserOrPrompt(action: () => void) {
    if (!user) {
      setShowAuth(true);
      return;
    }
    action();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }

  async function handleQuickBots() {
    ensureUserOrPrompt(async () => {
      setBusyAction("bots");
      setFeedback(null);
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: `Mesa de ${user!.username} vs Bots`,
            maxPlayers: 4,
            isPrivate: true,
            allowSpectators: false,
            reactionTimeoutSec: 15,
            quickBotCount: 3,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback(data.error || "Não foi possível iniciar partida contra Bots.");
          return;
        }
        router.push(`/room/${data.code}`);
      } finally {
        setBusyAction(null);
      }
    });
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setShowAuth(true);
      return;
    }
    setBusyAction("create");
    setFeedback(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: roomName.trim() || `Mesa de ${user.username}`,
          maxPlayers,
          isPrivate,
          allowSpectators,
          reactionTimeoutSec,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Erro ao criar sala.");
        return;
      }
      setShowCreateModal(false);
      router.push(`/room/${data.code}`);
    } finally {
      setBusyAction(null);
    }
  }

  function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/room/${cleaned}`);
  }

  const filteredRooms = rooms.filter((r) => (filter === "ALL" ? true : r.status === filter));
  const waitingCount = rooms.filter((r) => r.status === "WAITING").length;
  const activeCount = rooms.filter((r) => r.status === "IN_GAME").length;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Bar Editorial */}
      <header className="sticky top-0 z-30 border-b border-[#c8a055]/20 bg-[#0d0c0a]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-2xl font-bold tracking-[0.26em] text-[#f3ead8]">
              COUP
            </span>
            <span className="hidden border-l border-[#c8a055]/30 pl-3 font-mono text-[10px] tracking-[0.22em] text-[#a99d88] uppercase sm:inline">
              Edição Digital Clássica
            </span>
          </div>

          <nav className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="btn-ink inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#c8a055]" />
              <span className="hidden sm:inline">Regras</span>
            </button>

            <Link
              href="/ranking"
              className="btn-ink inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition"
            >
              <Trophy className="h-3.5 w-3.5 text-[#c8a055]" />
              <span className="hidden sm:inline">Ranking</span>
            </Link>

            {user ? (
              <div className="flex items-center gap-2.5 rounded border border-[#c8a055]/35 bg-[#191611] px-3 py-1.5">
                <span className="text-xs font-semibold text-[#f3ead8]">{user.username}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sair"
                  className="text-[#8e826e] transition hover:text-[#f3ead8]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuth(true)}
                className="btn-brass rounded px-3.5 py-1.5 text-xs font-bold tracking-wide transition"
              >
                Entrar
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-8 sm:px-6">
        {/* Abertura com as 5 Cartas Físicas em Leque */}
        <section className="court-panel overflow-hidden rounded-lg">
          <div className="grid items-center gap-8 p-6 sm:p-8 lg:grid-cols-[1.15fr_1fr]">
            <div>
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.24em] text-[#c8a055] uppercase">
                <span>Salão da Corte</span>
                {storageMode === "memory" && (
                  <>
                    <span className="text-[#5e5444]">•</span>
                    <span className="text-[#968973]">Modo Local</span>
                  </>
                )}
              </div>

              <h1 className="font-display mt-3 text-4xl leading-[1.08] font-bold text-[#f4ecdc] sm:text-5xl">
                Engane a Corte.
                <br />
                <span className="text-[#d4ab5f]">Sobreviva ao Golpe.</span>
              </h1>

              <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#b9ae98]">
                A recriação digital fiel ao jogo de cartas <strong>Coup</strong>. Escolha uma mesa
                aberta no salão abaixo, abra sua própria sala para amigos ou enfrente a Corte
                imediatamente contra Bots.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => ensureUserOrPrompt(() => setShowCreateModal(true))}
                  className="btn-brass inline-flex items-center gap-2 rounded px-5 py-2.5 text-sm font-bold tracking-wide transition"
                >
                  <Plus className="h-4 w-4" />
                  Montar Nova Sala
                </button>

                <button
                  type="button"
                  disabled={busyAction === "bots"}
                  onClick={handleQuickBots}
                  className="btn-ink inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50"
                >
                  <Bot className="h-4 w-4 text-[#c8a055]" />
                  {busyAction === "bots" ? "Distribuindo cartas..." : "Jogar Solo vs Bots"}
                </button>
              </div>

              {/* Código privado inline discreto */}
              <form onSubmit={handleJoinByCode} className="mt-5 flex max-w-xs items-center gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Código da sala (ex: A7K9P2)"
                  maxLength={10}
                  className="flex-1 rounded border border-[#c8a055]/20 bg-[#0e0c0a] px-3 py-2 font-mono text-xs tracking-widest text-[#f3ead8] uppercase placeholder:tracking-normal placeholder:text-[#6d6455] focus:border-[#c8a055] focus:outline-none"
                />
                <button
                  type="submit"
                  className="btn-ink rounded px-3.5 py-2 text-xs font-semibold transition"
                >
                  Acessar
                </button>
              </form>
            </div>

            {/* Leque das 5 cartas reais do baralho */}
            <div className="relative hidden min-h-[250px] items-center justify-center sm:flex">
              <div className="relative flex items-center justify-center">
                <div className="-mr-12 -rotate-12 translate-y-4 transition-transform duration-300 hover:-translate-y-1 hover:z-20">
                  <RoleCard role="AMBASSADOR" size="md" />
                </div>
                <div className="-mr-12 -rotate-6 translate-y-1 transition-transform duration-300 hover:-translate-y-2 hover:z-20">
                  <RoleCard role="CAPTAIN" size="md" />
                </div>
                <div className="z-10 -translate-y-2 transition-transform duration-300 hover:-translate-y-4">
                  <RoleCard role="DUKE" size="md" />
                </div>
                <div className="-ml-12 rotate-6 translate-y-1 transition-transform duration-300 hover:-translate-y-2 hover:z-20">
                  <RoleCard role="ASSASSIN" size="md" />
                </div>
                <div className="-ml-12 rotate-12 translate-y-4 transition-transform duration-300 hover:-translate-y-1 hover:z-20">
                  <RoleCard role="CONTESSA" size="md" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {feedback && (
          <div className="mt-4 rounded border border-[#9e2a2b]/60 bg-[#3a1213]/60 px-4 py-3 text-xs text-[#f2c6c6]">
            {feedback}
          </div>
        )}

        {/* Salão de Mesas (Tabela Limpa Estilo Board Game Arena) */}
        <section className="mt-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#c8a055]/20 pb-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#f3ead8]">Mesas no Salão</h2>
              <p className="text-xs text-[#9c907b]">
                Atualização automática em tempo real • Entre em uma mesa aberta ou acompanhe
                partidas liberadas
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["ALL", `Todas (${rooms.length})`],
                  ["WAITING", `Abertas (${waitingCount})`],
                  ["IN_GAME", `Em Jogo (${activeCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition ${
                    filter === key
                      ? "bg-[#c8a055] text-[#12100b]"
                      : "border border-[#c8a055]/20 bg-[#151310] text-[#b7aa92] hover:text-[#f3ead8]"
                  }`}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => void loadRooms()}
                className="btn-ink inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs transition"
                title="Atualizar mesas"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#c8a055]" />
              </button>
            </div>
          </div>

          {loadingRooms ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-16 animate-pulse rounded border border-[#c8a055]/10 bg-[#151310]"
                />
              ))}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="court-panel-subtle rounded-lg px-6 py-14 text-center">
              <p className="font-display text-2xl font-semibold text-[#e6dac3]">
                O salão está silencioso
              </p>
              <p className="mt-1.5 text-xs text-[#968973]">
                Nenhuma mesa ativa neste filtro. Abra uma nova sala ou inicie uma partida contra
                Bots.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => ensureUserOrPrompt(() => setShowCreateModal(true))}
                  className="btn-brass rounded px-4 py-2 text-xs font-bold"
                >
                  Montar Nova Sala
                </button>
                <button
                  type="button"
                  onClick={handleQuickBots}
                  className="btn-ink rounded px-4 py-2 text-xs font-semibold"
                >
                  Jogar contra Bots
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-[#c8a055]/20 bg-[#14120f]">
              <div className="divide-y divide-[#c8a055]/12">
                {filteredRooms.map((room) => (
                  <div
                    key={room.code}
                    className="flex flex-col justify-between gap-4 px-5 py-4 transition hover:bg-[#1c1914] sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-block h-2 w-2 rounded-full ${
                            room.status === "WAITING" ? "bg-[#5fb882]" : "bg-[#d4ab5f]"
                          }`}
                        />
                        <h3 className="font-display text-lg font-bold text-[#f3ead8] truncate">
                          {room.name}
                        </h3>
                        {room.isPrivate && <Lock className="h-3.5 w-3.5 text-[#8f836e]" />}
                        <span className="font-mono text-[11px] tracking-widest text-[#c8a055]">
                          #{room.code}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#9d907b]">
                        <span>
                          Anfitrião: <strong className="text-[#d9cfbc]">{room.hostName}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[#c8a055]" />
                          {room.playerCount}/{room.maxPlayers}
                        </span>
                        {room.botCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Bot className="h-3.5 w-3.5 text-[#c8a055]" />
                            {room.botCount} bot(s)
                          </span>
                        )}
                        {room.status === "IN_GAME" && (
                          <span className="font-mono text-[11px] text-[#d4ab5f]">
                            Turno {room.turnNumber ?? 1} • {room.aliveCount ?? 0} vivo(s)
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          {room.allowSpectators ? (
                            <>
                              <Eye className="h-3.5 w-3.5 text-[#7ea7d8]" />
                              Espectadores liberados
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5 text-[#665d4f]" />
                              Sem espectadores
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {room.isMember ? (
                        <Link
                          href={`/room/${room.code}`}
                          className="btn-brass rounded px-4 py-2 text-xs font-bold"
                        >
                          Voltar à Mesa
                        </Link>
                      ) : room.status === "WAITING" ? (
                        <Link
                          href={`/room/${room.code}`}
                          className="btn-brass rounded px-4 py-2 text-xs font-bold"
                        >
                          Sentar na Mesa
                        </Link>
                      ) : room.canSpectate ? (
                        <Link
                          href={`/room/${room.code}`}
                          className="btn-ink inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold text-[#bcd5f2]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Assistir
                        </Link>
                      ) : (
                        <span className="rounded border border-[#c8a055]/15 bg-[#0f0e0b] px-3.5 py-2 text-[11px] text-[#756b5b]">
                          Em andamento
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Modal Criar Nova Sala */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="court-panel relative w-full max-w-md rounded-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#a99d88] hover:bg-white/5 hover:text-[#f3ead8]"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="font-mono text-[10px] tracking-[0.22em] text-[#c8a055] uppercase">
              Nova Mesa
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[#f3ead8]">
              Configurar Sala
            </h2>

            <form onSubmit={handleCreateRoom} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block font-mono text-[11px] tracking-wider text-[#b7aa92] uppercase">
                  Nome da Mesa
                </label>
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={`Mesa de ${user?.username ?? "Corte"}`}
                  className="w-full rounded border border-[#c8a055]/25 bg-[#0e0c0a] px-3.5 py-2.5 text-sm text-[#f3ead8] placeholder:text-[#655d50] focus:border-[#c8a055] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] tracking-wider text-[#b7aa92] uppercase">
                    Jogadores
                  </label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full rounded border border-[#c8a055]/25 bg-[#0e0c0a] px-3 py-2.5 text-sm text-[#f3ead8] focus:border-[#c8a055] focus:outline-none"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        Até {n} jogadores
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block font-mono text-[11px] tracking-wider text-[#b7aa92] uppercase">
                    Reação
                  </label>
                  <select
                    value={reactionTimeoutSec}
                    onChange={(e) => setReactionTimeoutSec(Number(e.target.value))}
                    className="w-full rounded border border-[#c8a055]/25 bg-[#0e0c0a] px-3 py-2.5 text-sm text-[#f3ead8] focus:border-[#c8a055] focus:outline-none"
                  >
                    <option value={10}>10 segundos</option>
                    <option value={15}>15 segundos</option>
                    <option value={20}>20 segundos</option>
                    <option value={25}>25 segundos</option>
                  </select>
                </div>
              </div>

              <label className="court-panel-subtle flex cursor-pointer items-center justify-between rounded px-3.5 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#f3ead8]">Permitir espectadores</div>
                  <div className="text-[11px] text-[#968973]">
                    Você pode alterar isso depois nas configurações da sala
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={allowSpectators}
                  onChange={(e) => setAllowSpectators(e.target.checked)}
                  className="h-4 w-4 accent-[#c8a055]"
                />
              </label>

              <label className="court-panel-subtle flex cursor-pointer items-center justify-between rounded px-3.5 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#f3ead8]">Sala privada</div>
                  <div className="text-[11px] text-[#968973]">
                    Oculta do salão; entrada somente via código ou convite
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 accent-[#c8a055]"
                />
              </label>

              <button
                type="submit"
                disabled={busyAction === "create"}
                className="btn-brass w-full rounded py-2.5 text-sm font-bold tracking-wide transition disabled:opacity-50"
              >
                {busyAction === "create" ? "Preparando Mesa..." : "Abrir Mesa"}
              </button>
            </form>
          </div>
        </div>
      )}

      <Footer onOpenRules={() => setShowRules(true)} />

      <AuthModal
        open={showAuth}
        onClose={() => setShowAuth(false)}
        onAuthenticated={(u) => setUser(u)}
      />

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
}
