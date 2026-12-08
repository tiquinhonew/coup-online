"use client";

import { useState } from "react";
import { X } from "lucide-react";

export interface ClientUser {
  userId: string;
  username: string;
  isGuest: boolean;
}

interface AuthModalProps {
  open: boolean;
  onClose?: () => void;
  onAuthenticated: (user: ClientUser) => void;
  dismissible?: boolean;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  dismissible = true,
}: AuthModalProps) {
  const [tab, setTab] = useState<"guest" | "login" | "register">("guest");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint =
        tab === "guest"
          ? "/api/auth/guest"
          : tab === "login"
            ? "/api/auth/login"
            : "/api/auth/register";

      const payload = tab === "guest" ? { username } : { username, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível autenticar.");
        return;
      }
      onAuthenticated(data.user);
      onClose?.();
    } catch {
      setError("Erro de conexão ao autenticar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]">
      <div className="court-panel relative w-full max-w-md rounded-lg p-6">
        {dismissible && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded p-1.5 text-[#a99d88] transition hover:bg-white/5 hover:text-[#f3ead8]"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="mb-5 border-b border-[#c8a055]/20 pb-4">
          <p className="font-mono text-[10px] tracking-[0.24em] text-[#c8a055] uppercase">
            Credencial da Corte
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-[#f3ead8]">
            Identifique-se na Mesa
          </h2>
        </div>

        <div className="mb-5 grid grid-cols-3 border border-[#c8a055]/25 bg-[#100e0b] p-1 rounded">
          {(
            [
              ["guest", "Acesso Rápido"],
              ["login", "Entrar"],
              ["register", "Criar Conta"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setError(null);
              }}
              className={`rounded-sm py-2 text-xs font-semibold transition ${
                tab === key
                  ? "bg-[#c8a055] text-[#12100b]"
                  : "text-[#a99d88] hover:text-[#f3ead8]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] tracking-wider text-[#b7aa92] uppercase">
              {tab === "guest" ? "Apelido na Mesa" : "Usuário"}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={tab === "guest" ? "Ex: Maquiavel" : "Ex: maquiavel_br"}
              className="w-full rounded border border-[#c8a055]/25 bg-[#0e0c0a] px-3.5 py-2.5 text-sm text-[#f3ead8] placeholder:text-[#655d50] focus:border-[#c8a055] focus:outline-none"
            />
          </div>

          {tab !== "guest" && (
            <div>
              <label className="mb-1.5 block font-mono text-[11px] tracking-wider text-[#b7aa92] uppercase">
                Senha
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded border border-[#c8a055]/25 bg-[#0e0c0a] px-3.5 py-2.5 text-sm text-[#f3ead8] placeholder:text-[#655d50] focus:border-[#c8a055] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="rounded border border-[#9e2a2b]/60 bg-[#3a1213]/70 px-3 py-2 text-xs text-[#f2c6c6]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-brass w-full rounded py-2.5 text-sm font-bold tracking-wide transition disabled:opacity-50"
          >
            {submitting
              ? "Autenticando..."
              : tab === "guest"
                ? "Entrar na Corte"
                : tab === "login"
                  ? "Acessar Conta"
                  : "Registrar e Entrar"}
          </button>

          {tab === "guest" && (
            <p className="text-center text-[11px] text-[#8d816d]">
              Jogue sem cadastro. Crie uma conta quando quiser fixar suas estatísticas no Ranking.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
