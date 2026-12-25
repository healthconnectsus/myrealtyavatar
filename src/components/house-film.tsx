"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { startFilm, type Film, type Frame, type Room } from "@/lib/film";

export type HouseFilmHandle = { leave(): void };

/** The house behind the conversation. Without WebGL the photo of the front stays in its place. */
export function HouseFilm({ room, fixing, children, ref }: { room: Room; fixing: boolean; children: ReactNode; ref?: Ref<HouseFilmHandle> }) {
  const view = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<Film | null>(null);
  const [state, setState] = useState<"waiting" | "on" | "flat">("waiting");
  const start = useRef(room);
  start.current = room;

  useEffect(() => {
    let gone = false;
    const box = view.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = (event: PointerEvent) => event.pointerType !== "touch" && film.current?.point((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2);
    startFilm(canvas.current!, start.current, {
      calm,
      onFrame([x, y], speed) {
        box.style.setProperty("--sx", x.toFixed(4));
        box.style.setProperty("--sy", y.toFixed(4));
        box.style.setProperty("--go", speed.toFixed(3));
        for (const pin of box.querySelectorAll<HTMLElement>("[data-spot]")) {
          const [px, py] = film.current?.place(...(pin.dataset.spot!.split(",").map(Number) as [number, number])) ?? [0, 0];
          const half = pin.offsetWidth / 2 + 7; // the whole button stays on a narrow screen
          pin.style.left = `${Math.max(half, Math.min(box.clientWidth - half, px)).toFixed(1)}px`;
          pin.style.top = `${py.toFixed(1)}px`;
        }
      },
    })
      .then((made) => {
        if (gone) return made.close();
        film.current = made;
        made.frame(frameFor(false));
        made.go(start.current);
        setState("on");
      })
      .catch((reason) => {
        if (gone) return;
        console.warn(reason);
        setState("flat");
      });
    addEventListener("pointermove", pointer);
    return () => {
      gone = true;
      removeEventListener("pointermove", pointer);
      film.current?.close();
      film.current = null;
    };
  }, []);

  useEffect(() => film.current?.go(room), [room]);
  useEffect(() => {
    const set = () => film.current?.frame(frameFor(fixing));
    set();
    addEventListener("resize", set);
    return () => removeEventListener("resize", set);
  }, [fixing, state]);
  useImperativeHandle(ref, () => ({ leave: () => film.current?.leave() }));

  return (
    <div className={`film-view ${state}`} ref={view}>
      <img className="film-still" src="/house/front.webp" alt="A modern farmhouse at dusk with its lights on" width={1536} height={1024} />
      <canvas ref={canvas} className="film-canvas" aria-hidden="true" />
      <div className="film-shade" />
      {children}
    </div>
  );
}

/** Beside the words on a computer, above them on a phone. */
function frameFor(fixing: boolean): Frame {
  if (innerWidth <= 900) return fixing ? { left: 0, top: 0, width: 1, height: 0.42, focus: 0.69 } : { left: 0, top: 0, width: 1, height: 0.5 };
  return fixing ? { left: 0.32, top: 0.02, width: 0.68, height: 0.78 } : { left: 0.12, top: 0, width: 0.88, height: 1 };
}
