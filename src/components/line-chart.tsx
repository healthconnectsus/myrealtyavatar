"use client";

import { useState } from "react";
import type { Point } from "@/lib/market";

/** One series over time, with a crosshair that also follows the arrow keys. */
export function LineChart({ points, label, show, when }: { points: Point[]; label: string; show: (value: number) => string; when: (date: string) => string }) {
  const [at, setAt] = useState<number | null>(null);
  if (points.length < 2) return null;
  const W = 640, H = 220, top = 14, bottom = 28, left = 4, right = 4;
  const values = points.map(([, value]) => value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const raw = (high - low || high || 1) / 3;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= raw)!;
  const from = Math.floor(low / step) * step;
  const to = Math.ceil(high / step) * step || step;
  const times = points.map(([date]) => +new Date(date));
  const x = (i: number) => left + ((times[i] - times[0]) / (times.at(-1)! - times[0])) * (W - left - right);
  const y = (value: number) => top + (1 - (value - from) / (to - from || 1)) * (H - top - bottom);
  const lines = Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  const years = points.flatMap(([date], i) => (i && date.slice(0, 4) !== points[i - 1][0].slice(0, 4) ? [i] : []));
  const now = at ?? points.length - 1;
  const [date, value] = points[now];
  const nearest = (clientX: number, box: DOMRect) => {
    const place = ((clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - place) < Math.abs(x(best) - place)) best = i;
    setAt(best);
  };
  return (
    <figure className="chart">
      <figcaption><b>{show(value)}</b> <span>{when(date)}</span></figcaption>
      <div
        className="plot"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={points.length - 1}
        aria-valuenow={now}
        aria-valuetext={`${label}, ${when(date)}: ${show(value)}`}
        onPointerMove={(event) => nearest(event.clientX, event.currentTarget.getBoundingClientRect())}
        onPointerDown={(event) => nearest(event.clientX, event.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(event) => {
          const move = { ArrowLeft: -1, ArrowRight: 1, Home: -points.length, End: points.length }[event.key];
          if (!move) return;
          event.preventDefault();
          setAt(Math.max(0, Math.min(points.length - 1, now + move)));
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {lines.map((line) => <line key={line} className="grid" x1={0} x2={W} y1={y(line)} y2={y(line)} />)}
          <polyline className="line" points={points.map(([, v], i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />
          <line className="cross" x1={x(now)} x2={x(now)} y1={top} y2={H - bottom} />
        </svg>
        <i style={{ left: `${(x(now) / W) * 100}%`, top: `${(y(value) / H) * 100}%` }} />
        {lines.map((line) => <span key={line} className="tick-y" style={{ top: `${(y(line) / H) * 100}%` }}>{show(line)}</span>)}
        {years.map((i) => <span key={i} className="tick-x" style={{ left: `${(x(i) / W) * 100}%` }}>{points[i][0].slice(0, 4)}</span>)}
      </div>
      <details className="as-table">
        <summary>Show as a table</summary>
        <div><table><thead><tr><th>When</th><th>{label}</th></tr></thead><tbody>{[...points].reverse().filter((_, i) => points.length < 80 || i % 4 === 0).map(([d, v]) => <tr key={d}><td>{when(d)}</td><td>{show(v)}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
