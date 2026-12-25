"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "../use-home";
import type { Desk } from "@/lib/desk-types";

export type Do = (body: { do: string } & Record<string, unknown>, done?: string) => Promise<{ link?: string | null; mailed?: boolean } | null>;

/** One dashboard's data, read again while the page is open, so that a client's update appears by itself. */
export function useDesk(area: Desk["area"]) {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [problem, setProblem] = useState<{ text: string; status: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = useCallback((text: string) => {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(""), 4500);
  }, []);
  const refresh = useCallback(async () => {
    const mine = ++turn.current;
    const response = await fetch(`/api/desk?area=${area}`, { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (mine !== turn.current) return;
    if (response.ok) {
      setDesk(data);
      setProblem(null);
    } else if (response.status < 500) {
      setDesk(null);
      setProblem({ text: data?.error ?? "This page can’t be opened.", status: response.status });
    } else throw new Error(data?.error ?? "The dashboard couldn’t be loaded. Try again.");
  }, [area]);
  const reload = useCallback(async () => {
    setBusy(true);
    await refresh().catch((error) => setProblem((now) => now ?? { text: error.message, status: 0 }));
    setBusy(false);
  }, [refresh]);

  useEffect(() => {
    reload();
    const again = () => !document.hidden && refresh().catch(() => {});
    const every = setInterval(again, 8000);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(every);
      document.removeEventListener("visibilitychange", again);
    };
  }, [reload, refresh]);

  const act: Do = useCallback(async (body, done) => {
    try {
      const result = await call("/api/desk", "POST", body);
      await refresh().catch(() => {});
      if (done) say(done);
      return result ?? {};
    } catch (error) {
      say((error as Error).message);
      return null;
    }
  }, [refresh, say]);
  return { desk, problem, busy, toast, say, reload, refresh, act };
}
