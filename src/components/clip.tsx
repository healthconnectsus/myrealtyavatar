"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
let playing: HTMLAudioElement | null = null;

/** A voice note: one button and a wave that fills as it plays. */
export function Clip({ src, seconds, seed, label }: { src: string; seconds: number; seed: string; label: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(seconds);
  const [broken, setBroken] = useState(false);
  useEffect(() => () => void (playing === audio.current && (playing = null)), []);
  let n = [...seed].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
  const bars = Array.from({ length: 34 }, (_, i) => {
    n = (n * 1103515245 + 12345) >>> 0;
    return 18 + ((n >>> 16) % 60) * (0.45 + 0.55 * Math.sin((Math.PI * (i + 1)) / 35)) + 10;
  });
  return (
    <div className="clip">
      <button
        type="button"
        aria-label={`${on ? "Pause" : "Play"} ${label}`}
        onClick={() => {
          const tag = audio.current!;
          if (!tag.paused) return tag.pause();
          if (playing && playing !== tag) playing.pause();
          playing = tag;
          tag.play().catch(() => setBroken(true));
        }}
      >
        <Icon name={on ? "pause" : "play"} />
      </button>
      <div className="wave" aria-hidden="true">
        {bars.map((height, i) => <i key={i} className={at > 0 && i / bars.length <= at / (length || 1) ? "past" : ""} style={{ height: `${height}%` }} />)}
      </div>
      <span className="time">{broken ? "Can’t play" : clock(on || at ? at : length)}</span>
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => setOn(true)}
        onPause={() => setOn(false)}
        onEnded={() => setAt(0)}
        onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => Number.isFinite(event.currentTarget.duration) && setLength(event.currentTarget.duration)}
        onError={() => setBroken(true)}
      />
    </div>
  );
}
