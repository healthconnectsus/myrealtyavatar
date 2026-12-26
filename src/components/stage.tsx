"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { advisor, lineText, type LineKey } from "@/lib/advisors";
import { avatarElement, hideStop, official, SERVICE, type AvatarElement } from "@/lib/avatar";
import type { AdvisorId } from "@/lib/types";

/** The site's own copy of the player (public/avatar/player.js), for addresses the kit does not list. */
type Player = {
  load(pack: unknown): Promise<boolean>;
  setScene(url: string | null): Promise<void>;
  say(text: string, sound?: string): Promise<boolean>;
  stop(): void;
  listening: boolean;
  thinking: boolean;
  sleepAfter: number;
};
type Page = Window & { Avatar?: new (canvas: HTMLCanvasElement) => Player; AVATARS?: Record<string, unknown> };

const scripts = new Map<string, Promise<void>>();
function script(src: string) {
  if (!scripts.has(src))
    scripts.set(
      src,
      new Promise((resolve, reject) => {
        const tag = document.createElement("script");
        tag.src = src;
        tag.onload = () => resolve();
        tag.onerror = () => {
          scripts.delete(src);
          reject(new Error("The avatar could not be loaded."));
        };
        document.head.append(tag);
      }),
    );
  return scripts.get(src)!;
}

/** Two clear pixels: with this as the scene the advisor stands free, in front of whatever the page shows. */
export const NO_ROOM = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAC0lEQVR4nGNgQAcAABIAAXfx+gAAAAAASUVORK5CYII=";

/** Where the player puts the 720x960 portrait in a 3:4 space: size, then left and top as parts of the space. */
const seat: Partial<Record<AdvisorId, [number, number, number]>> = { nina: [1.015, -0.0071, 0.0071], mateo: [1.085, -0.0442, -0.0746], amara: [1.072, -0.0355, -0.0001], aiko: [1.102, -0.0502, -0.092] };

/** The numbers the player sways the body by (public/avatar/player.js, draw). */
type Sway = { head?: { sway: number; bowing: number }; nap?: { nod: number }; face?: { sorry: number }; act?: { lean: number }; looks?: { bow?: unknown } };

/** The shoulders and arms the portrait cuts off (scripts/shoulders.py), behind the living picture and moving exactly as it does. */
function Body({ who, live, face }: { who: AdvisorId; live: boolean; face: () => Sway | null | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!live) return;
    let id = requestAnimationFrame(function move(now) {
      id = requestAnimationFrame(move);
      const at = box.current;
      const av = face();
      if (!at || !av) return;
      const wave = (ms: number, shift = 0) => Math.sin((2 * Math.PI * now) / ms + shift);
      const [w, h] = [at.clientWidth, at.clientHeight];
      const sorry = av.face?.sorry ?? 0, nod = av.nap?.nod ?? 0, bow = av.head?.bowing ?? 0;
      const size = (1 + 0.0045 * wave(4200)) * (1 + 0.03 * (av.act?.lean ?? 0)) * (1 + 0.09 * nod + 0.06 * sorry + 0.035 * bow);
      const x = -sorry * h * 0.025 + (av.head?.sway ?? 0) * h * 0.007;
      const y = -1.5 * wave(4200, 0.6) + nod * h * 0.035 + sorry * Math.max(w, h) * 0.024 + bow * h * 0.03;
      at.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(0.35 * wave(7300) + nod * 2.2 + sorry * 2.4).toFixed(3)}deg) scale(${size.toFixed(4)})`;
    });
    return () => cancelAnimationFrame(id);
  }, [live, who]);
  const [size, left, top] = (live && seat[who]) || [1, 0, 0];
  return (
    <div className="stage-body" ref={box}>
      <img src={`/avatar/${who}-body.webp`} alt="" style={{ width: `${size * 150}%`, left: `${(left - size / 4) * 100}%`, top: `${top * 100}%` }} />
    </div>
  );
}

export type StageHandle = { say(key: LineKey): Promise<boolean>; answer(text: string, sound?: string): Promise<boolean>; stop(): void; mood(state: "listening" | "thinking" | null): void };

/** The living advisor. The portrait shows at once; the moving face replaces it when it has loaded. */
export function Stage({ who, scene, whole = false, muted = false, onLine, ref }: {
  who: AdvisorId;
  scene: string | null;
  /** With both shoulders and arms, for a 3:4 space that lets the picture reach past its sides. */
  whole?: boolean;
  muted?: boolean;
  onLine?: (text: string | null) => void;
  ref?: Ref<StageHandle>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<Player | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const element = useRef<AvatarElement | null>(null);
  const [live, setLive] = useState<AdvisorId | null>(null);
  const run = useRef(0);

  useEffect(() => {
    let gone = false;
    let mine: AvatarElement | null = null;
    (async () => {
      if (await official()) {
        try {
          await script(`${SERVICE}/myavatar.js`);
          if (gone || !holder.current) return;
          mine = avatarElement(who, scene === NO_ROOM ? "clear" : scene);
          holder.current.append(mine);
          hideStop(mine);
          await mine.load();
          if (gone) return;
          element.current = mine;
          return setLive(who);
        } catch (error) {
          console.warn(error);
          mine?.remove();
          mine = null;
          if (gone) return;
        }
      }
      await script("/avatar/player.js");
      await script(`/avatar/${who}.js`);
      const page = window as Page;
      if (gone || !canvas.current || !page.Avatar) return;
      if (!player.current) {
        player.current = new page.Avatar(canvas.current);
        player.current.sleepAfter = 1e12;
      }
      await player.current.load(page.AVATARS![`${who}__business`]);
      await player.current.setScene(scene).catch(() => {}); // before it shows, or its own backdrop flashes by
      if (!gone) setLive(who);
    })().catch((error) => console.warn(error)); // without WebGL the portrait stays, and the voice still plays
    return () => {
      gone = true;
      if (!mine) return;
      mine.stop?.();
      mine.remove();
      element.current = null;
      setLive(null);
    };
  }, [who, scene]);

  useEffect(() => {
    if (live) player.current?.setScene(scene).catch(() => {});
  }, [live, scene]);

  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = () => {
    run.current++;
    player.current?.stop();
    element.current?.stop();
    audio.current?.pause();
    onLine?.(null);
  };
  useEffect(() => () => {
    player.current?.stop();
    audio.current?.pause();
  }, []);

  const speak = async (text: string, sound?: string) => {
      stop();
      const mine = run.current;
      onLine?.(text);
      let done = true;
      try {
        if (element.current) done = await element.current.say(text, muted ? undefined : sound);
        else if (player.current && live === who) done = await player.current.say(text, muted ? undefined : sound);
        else if (!muted && sound) {
          const tag = (audio.current = new Audio(sound));
          await tag.play();
          await new Promise((resolve) => (tag.onended = tag.onpause = tag.onerror = resolve));
        } else await new Promise((resolve) => setTimeout(resolve, 900 + text.length * 60));
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 900 + text.length * 60)); // no sound: the words stay long enough to read
      }
      if (mine === run.current) onLine?.(null);
      return done && mine === run.current;
  };

  useImperativeHandle(ref, () => ({
    say: (key) => speak(lineText(who, key), `/api/voice/${who}/${key}`),
    answer: speak,
    stop,
    mood(state) {
      const face = element.current?.av ?? player.current;
      if (!face) return;
      face.listening = state === "listening";
      face.thinking = state === "thinking";
    },
  }));

  return (
    <div className={whole ? "stage whole" : "stage"} style={scene ? { backgroundImage: `url(${scene})` } : undefined}>
      {whole && <Body who={who} live={live === who} face={() => (element.current?.av ?? player.current) as Sway | null | undefined} />}
      {live !== who && <img className="stage-still" src={`/avatar/${who}.webp`} alt={`${advisor(who).name}, AI real estate advisor`} />}
      <div ref={holder} className={`stage-live ${live === who ? "on" : ""}`} />
      {scene === NO_ROOM && <span className="stage-ai">AI avatar</span>}
      <canvas ref={canvas} className={live === who && !element.current ? "on" : ""} role="img" aria-label={`${advisor(who).name}, AI real estate advisor`} />
    </div>
  );
}
