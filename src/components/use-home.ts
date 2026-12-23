"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Event, HomeState } from "@/lib/types";

export async function call(path: string, method: string, body?: unknown) {
  const form = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(path, { method, headers: body && !form ? { "Content-Type": "application/json" } : undefined, body: form ? body : body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Couldn’t reach the site. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data;
}

/** The demo home, read again every few seconds so that everyone on the team sees the same thing. */
export function useHome(onNews: (events: Event[]) => void) {
  const [home, setHome] = useState<HomeState | null>(null);
  const [error, setError] = useState("");
  const last = useRef(0);
  const news = useRef(onNews);
  news.current = onNews;
  const turn = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++turn.current;
    let response = await fetch("/api/home", { cache: "no-store" });
    if (response.status === 404) {
      await call("/api/home", "POST");
      last.current = 0;
      response = await fetch("/api/home", { cache: "no-store" });
    }
    if (!response.ok) throw new Error("Couldn’t open the demo home. Try again in a moment.");
    const next = (await response.json()) as HomeState;
    if (mine !== turn.current) return; // a newer answer is on its way
    const top = next.events[0]?.id ?? 0;
    if (last.current) {
      const fresh = next.events.filter((event) => event.id > last.current && !event.mine);
      if (fresh.length) news.current(fresh);
    }
    last.current = Math.max(top, last.current);
    setHome(next);
    setError("");
  }, []);

  const opened = useRef(false);
  useEffect(() => {
    const load = () => refresh().catch((problem) => setError(problem.message));
    if (!opened.current) {
      opened.current = true;
      load();
    }
    let ticks = 0;
    const timer = setInterval(() => {
      ticks++;
      const quiet = document.hidden && !("Notification" in window && Notification.permission === "granted");
      if (!quiet && (!document.hidden || ticks % 4 === 0)) refresh().catch(() => {});
    }, 5000);
    const back = () => !document.hidden && refresh().catch(() => {});
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [refresh]);

  return { home, error, refresh };
}

/** A value edited here and saved to the server. A teammate's change comes in unless this person is the one who made it. */
export function useSynced<T>(server: T, save: (value: T) => Promise<unknown>) {
  const [local, setLocal] = useState(server);
  const sent = useRef(JSON.stringify(server));
  const seen = useRef(sent.current);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = JSON.stringify(server);
  useEffect(() => {
    if (now === seen.current) return;
    seen.current = now;
    if (now !== sent.current && !timer.current) setLocal(JSON.parse(now));
  }, [now]);
  const change = (value: T) => {
    setLocal(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      sent.current = JSON.stringify(value);
      save(value);
    }, 600);
  };
  return [local, change] as const;
}
