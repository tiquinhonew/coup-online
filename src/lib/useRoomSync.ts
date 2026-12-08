"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomSnapshotResponse } from "@/server/roomService";

/**
 * Transporte de sincronização desacoplado por polling inteligente com `sinceVersion`.
 * Para migrar para Socket.IO ou Pusher/Ably no futuro, basta substituir o mecanismo
 * interno deste hook mantendo exatamente a mesma assinatura de retorno.
 */
export function useRoomSync(code: string, enabled = true) {
  const [snapshot, setSnapshot] = useState<RoomSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  const versionRef = useRef<number | undefined>(undefined);
  const inFlightRef = useRef(false);

  const applySnapshot = useCallback((data: RoomSnapshotResponse) => {
    if (typeof data.serverNow === "number") {
      setClockOffsetMs(data.serverNow - Date.now());
    }
    if (data.unchanged) {
      return;
    }
    versionRef.current = data.version;
    setSnapshot(data);
    setError(null);
  }, []);

  const fetchState = useCallback(
    async (forceFull = false) => {
      if (!enabled || inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const query =
          !forceFull && versionRef.current !== undefined
            ? `?sinceVersion=${versionRef.current}`
            : "";
        const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/state${query}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          setError({
            message: data.error || "Não foi possível carregar a sala.",
            code: data.code,
          });
          setLoading(false);
          return;
        }
        applySnapshot(data as RoomSnapshotResponse);
        setLoading(false);
      } catch {
        setError({ message: "Falha de conexão com o servidor." });
        setLoading(false);
      } finally {
        inFlightRef.current = false;
      }
    },
    [code, enabled, applySnapshot]
  );

  useEffect(() => {
    if (!enabled) return;
    versionRef.current = undefined;
    void fetchState(true);

    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const schedule = () => {
      if (!active) return;
      const hidden = typeof document !== "undefined" && document.hidden;
      const delay = hidden ? 3000 : 900;
      timer = setTimeout(async () => {
        await fetchState(false);
        schedule();
      }, delay);
    };

    schedule();

    const onVisibility = () => {
      if (!document.hidden) {
        void fetchState(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, fetchState]);

  return {
    snapshot,
    loading,
    error,
    clockOffsetMs,
    applySnapshot,
    refreshNow: () => fetchState(true),
  };
}
