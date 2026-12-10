"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Lock,
  MessageSquare,
  Play,
  ScrollText,
  Send,
  Settings,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { AuthModal, type ClientUser } from "@/components/ui/AuthModal";
import { Footer } from "@/components/ui/Footer";
import { RulesModal } from "@/components/ui/RulesModal";
import { useRoomSync } from "@/lib/useRoomSync";
import type { GameActionCommand } from "@/server/roomService";
import { GameBoard } from "./GameBoard";

interface RoomClientProps {
  code: string;
}

export function RoomClient({ code }: RoomClientProps) {
  const router = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [sideTab, setSideTab] = useState<"log" | "chat">("log");
  const [chatInput, setChatInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      }
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const { snapshot, loading, error, clockOffsetMs, applySnapshot, refreshNow } = useRoomSync(
    code,
    authLoaded
  );

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }

  async function callManage(body: Record<string, unknown>) {
    if (!user) {
      setShowAuth(true);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/manage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Não foi possível executar esta ação.");
        return;
      }
      if (data.deleted) {
        router.push("/");
        return;
      }
      applySnapshot(data);
    } catch {
      showToast("Falha de conexão com o servidor.");
    } finally {
      setBusy(false);
    }
  }

  async function callGameAction(cmd: GameActionCommand) {
    if (!user) {
      setShowAuth(true);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cmd),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Ação não permitida.");
        return;
      }
      applySnapshot(data);
    } catch {
      showToast("Falha de conexão ao enviar jogada.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyInvite() {
    if (typeof window === "undefined") return;
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput("");
    await callManage({ type: "CHAT", text });
  }

  if (loading && !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="court-panel rounded-lg px-7 py-6 text-center">
          <p className="font-mono text-[10px] tracking-[0.24em] text-[#c8a055] uppercase">
            Mesa #{code}
          </p>
          <p className="font-display mt-1 text-xl font-bold text-[#f3ead8]">
            Preparando as cartas...
          </p>
        </div>
      </div>
    );
  }

  if ((error && !snapshot) || error?.code === "SPECTATORS_DISABLED") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="court-panel max-w-md rounded-lg p-7 text-center">
          {error.code === "SPECTATORS_DISABLED" ? (
            <EyeOff className="mx-auto h-9 w-9 text-[#c8a055]" />
          ) : (
            <Crown className="mx-auto h-9 w-9 text-[#d96b6b]" />
          )}
          <h2 className="font-display mt-3 text-2xl font-bold text-[#f3ead8]">
            {error.code === "SPECTATORS_DISABLED"
              ? "Espectadores não permitidos"
              : "Mesa indisponível"}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#b7aa92]">{error.message}</p>
          <Link
            href="/"
            className="btn-brass mt-6 inline-block rounded px-5 py-2.5 text-xs font-bold"
          >
            Voltar ao Salão
          </Link>
        </div>
      </div>
    );
  }

  const room = snapshot?.room;
  const game = snapshot?.game ?? null;
  if (!room) return null;

  const isPlayer = room.viewerRole === "PLAYER";
  const isSpectator = room.viewerRole === "SPECTATOR";

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header sóbrio da Mesa */}
      <header className="sticky top-0 z-30 border-b border-[#c8a055]/20 bg-[#0d0c0a]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="btn-ink rounded p-2 transition"
              title="Voltar ao Salão"
            >
              <ArrowLeft className="h-4 w-4 text-[#c8a055]" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl font-bold text-[#f3ead8]">{room.name}</h1>
                {room.isPrivate && <Lock className="h-3.5 w-3.5 text-[#8f836e]" />}
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#9b8f79]">
                <span className="text-[#c8a055]">#{room.code}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  {room.allowSpectators ? (
                    <>
                      <Eye className="h-3 w-3 text-[#7ea7d8]" />
                      Espectadores liberados
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3 text-[#6d6455]" />
                      Sem espectadores
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="btn-ink inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#5fb882]" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#c8a055]" />
                  <span className="hidden sm:inline">Convite</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="btn-ink inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs transition"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#c8a055]" />
              <span className="hidden sm:inline">Regras</span>
            </button>

            {room.isHost && (
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="btn-brass inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded border border-[#b84040]/70 bg-[#2a1112] px-4 py-3 text-xs font-medium text-[#f5dede] shadow-2xl">
          {toast}
        </div>
      )}

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 pb-14 pt-6 lg:grid-cols-[1fr_310px]">
        <div>
          {room.status === "WAITING" || !game ? (
            <div className="court-panel rounded-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#c8a055]/20 pb-5">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.22em] text-[#5fb882] uppercase">
                    Aguardando Jogadores • {room.seats.length}/{room.maxPlayers}
                  </p>
                  <h2 className="font-display mt-1 text-3xl font-bold text-[#f3ead8]">
                    Preparação da Mesa
                  </h2>
                  <p className="mt-1 text-xs text-[#9d907b]">
                    Envie o link de convite para amigos ou preencha assentos com Bots.
                  </p>
                </div>

                {!isPlayer && (
                  <button
                    type="button"
                    disabled={busy || room.seats.length >= room.maxPlayers}
                    onClick={() => void callManage({ type: "JOIN" })}
                    className="btn-brass inline-flex items-center gap-2 rounded px-5 py-2.5 text-sm font-bold disabled:opacity-40"
                  >
                    <UserPlus className="h-4 w-4" />
                    {room.seats.length >= room.maxPlayers ? "Mesa Cheia" : "Sentar na Mesa"}
                  </button>
                )}
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {room.seats.map((seat) => {
                  const seatIsHost = seat.id === room.hostUserId;
                  return (
                    <div
                      key={seat.id}
                      className="court-panel-subtle flex items-center justify-between rounded px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {seat.isBot ? (
                          <Bot className="h-4 w-4 shrink-0 text-[#c8a055]" />
                        ) : (
                          <Crown
                            className={`h-4 w-4 shrink-0 ${
                              seatIsHost ? "text-[#e2be76]" : "text-[#6d6455]"
                            }`}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-display truncate text-base font-bold text-[#f3ead8]">
                            {seat.name}
                          </div>
                          <div className="font-mono text-[10px] text-[#968973] uppercase">
                            {seatIsHost ? "Administrador" : seat.isBot ? "Bot" : "Jogador"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {seat.ready ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6ec49c]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Pronto
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#8d816d]">Aguardando</span>
                        )}

                        {room.isHost && seat.isBot && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void callManage({ type: "REMOVE_BOT", botId: seat.id })}
                            title="Remover Bot"
                            className="rounded p-1 text-[#8d816d] transition hover:bg-[#3a1213] hover:text-[#e07070]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isPlayer && (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#c8a055]/20 pt-5">
                  <div className="flex flex-wrap gap-2.5">
                    {!room.isHost && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void callManage({ type: "TOGGLE_READY" })}
                        className="btn-ink rounded px-4 py-2 text-xs font-semibold text-[#6ec49c]"
                      >
                        Alternar Pronto
                      </button>
                    )}

                    {room.isHost && (
                      <button
                        type="button"
                        disabled={busy || room.seats.length >= room.maxPlayers}
                        onClick={() => void callManage({ type: "ADD_BOT" })}
                        className="btn-ink inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-semibold disabled:opacity-40"
                      >
                        <Bot className="h-4 w-4 text-[#c8a055]" />
                        Adicionar Bot
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void callManage({ type: "LEAVE" })}
                      className="btn-ink rounded px-4 py-2 text-xs text-[#b7aa92] hover:text-[#e07070]"
                    >
                      Sair da Mesa
                    </button>
                  </div>

                  {room.isHost && (
                    <button
                      type="button"
                      disabled={busy || room.seats.length < 2}
                      onClick={() => void callManage({ type: "START" })}
                      className="btn-brass inline-flex items-center gap-2 rounded px-6 py-2.5 text-sm font-bold disabled:opacity-40"
                    >
                      <Play className="h-4 w-4" />
                      Distribuir Cartas
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <GameBoard
              game={game}
              viewerId={user?.userId ?? null}
              isSpectator={isSpectator}
              isHost={room.isHost}
              clockOffsetMs={clockOffsetMs}
              busy={busy}
              onCommand={callGameAction}
              onRematch={() => callManage({ type: "START" })}
            />
          )}
        </div>

        {/* Painel Lateral: Crônica da Partida & Chat */}
        <aside className="court-panel flex h-[560px] flex-col overflow-hidden rounded-lg lg:sticky lg:top-20">
          <div className="grid grid-cols-2 border-b border-[#c8a055]/20 bg-[#100e0b] p-1">
            <button
              type="button"
              onClick={() => setSideTab("log")}
              className={`flex items-center justify-center gap-1.5 rounded-sm py-2 text-xs font-semibold transition ${
                sideTab === "log"
                  ? "bg-[#c8a055] text-[#12100b]"
                  : "text-[#a99d88] hover:text-[#f3ead8]"
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" />
              Crônica ({game?.logs.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setSideTab("chat")}
              className={`flex items-center justify-center gap-1.5 rounded-sm py-2 text-xs font-semibold transition ${
                sideTab === "chat"
                  ? "bg-[#c8a055] text-[#12100b]"
                  : "text-[#a99d88] hover:text-[#f3ead8]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat ({room.chat.length})
            </button>
          </div>

          {sideTab === "log" ? (
            <div className="flex-1 space-y-2 overflow-y-auto p-3.5 text-xs">
              {!game || game.logs.length === 0 ? (
                <p className="py-10 text-center text-[#756b5b]">
                  O registro das jogadas aparecerá aqui.
                </p>
              ) : (
                [...game.logs].reverse().map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded border-l-2 px-3 py-2 leading-relaxed ${
                      entry.kind === "CHALLENGE"
                        ? "border-l-[#c94a4a] bg-[#241314] text-[#f2d5d5]"
                        : entry.kind === "BLOCK"
                          ? "border-l-[#c9597e] bg-[#221319] text-[#f2d6e0]"
                          : entry.kind === "WIN"
                            ? "border-l-[#e2be76] bg-[#251e12] text-[#f5e7c6] font-semibold"
                            : entry.kind === "LOSS"
                              ? "border-l-[#c77d3b] bg-[#211810] text-[#eedbc6]"
                              : "border-l-[#c8a055]/40 bg-[#14120f] text-[#d4cab7]"
                    }`}
                  >
                    <span className="mr-1.5 font-mono text-[10px] text-[#8f836e]">
                      T{entry.turn}
                    </span>
                    {entry.message}
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-2 overflow-y-auto p-3.5 text-xs">
                {room.chat.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded px-3 py-2 ${
                      msg.senderId === "system"
                        ? "bg-[#1a1610] text-[#c8a055] italic"
                        : "bg-[#14120f] text-[#dfd5c3]"
                    }`}
                  >
                    {msg.senderId !== "system" && (
                      <div className="mb-0.5 font-mono text-[10px] font-bold text-[#d4ab5f]">
                        {msg.senderName}
                      </div>
                    )}
                    <p className="break-words">{msg.text}</p>
                  </div>
                ))}
              </div>

              {isPlayer && (
                <form
                  onSubmit={handleSendChat}
                  className="flex gap-2 border-t border-[#c8a055]/20 bg-[#100e0b] p-3"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Fale na mesa..."
                    maxLength={200}
                    className="flex-1 rounded border border-[#c8a055]/25 bg-[#0c0b09] px-3 py-2 text-xs text-[#f3ead8] placeholder:text-[#655d50] focus:border-[#c8a055] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || !chatInput.trim()}
                    className="btn-brass rounded p-2 disabled:opacity-40"
                    aria-label="Enviar"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </>
          )}
        </aside>
      </main>

      {/* Modal Admin */}
      {showSettings && room.isHost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="court-panel relative w-full max-w-md rounded-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#a99d88] hover:bg-white/5 hover:text-[#f3ead8]"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="font-mono text-[10px] tracking-[0.22em] text-[#c8a055] uppercase">
              Administração da Mesa
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[#f3ead8]">
              Permissões da Sala
            </h2>

            <div className="mt-5 space-y-3">
              <label className="court-panel-subtle flex cursor-pointer items-center justify-between rounded px-4 py-3.5">
                <div>
                  <div className="text-xs font-semibold text-[#f3ead8]">Permitir espectadores</div>
                  <div className="text-[11px] text-[#968973]">
                    Desativar remove espectadores conectados imediatamente.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={room.allowSpectators}
                  disabled={busy}
                  onChange={(e) =>
                    void callManage({
                      type: "UPDATE_SETTINGS",
                      allowSpectators: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#c8a055]"
                />
              </label>

              <label className="court-panel-subtle flex cursor-pointer items-center justify-between rounded px-4 py-3.5">
                <div>
                  <div className="text-xs font-semibold text-[#f3ead8]">Sala privada</div>
                  <div className="text-[11px] text-[#968973]">
                    Oculta da lista do Salão; acesso apenas via código/convite.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={room.isPrivate}
                  disabled={busy}
                  onChange={(e) =>
                    void callManage({
                      type: "UPDATE_SETTINGS",
                      isPrivate: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#c8a055]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      <Footer onOpenRules={() => setShowRules(true)} />

      <AuthModal
        open={showAuth}
        onClose={() => setShowAuth(false)}
        onAuthenticated={(u) => {
          setUser(u);
          void refreshNow();
        }}
      />

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
}
