"use client";

import { useEffect, useRef, useState } from "react";

export const TEAL = "#00806b", ORANGE = "#ea580c", QUIET = "#b9d8d1";
export type Column = { label: string; full: string; values: number[]; quiet?: boolean };
export type Series = { name: string; color: string };

function useWidth() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return [box, width] as const;
}

function ticksFor(top: number, whole: boolean) {
  const rough = (top || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  if (whole) step = Math.max(1, Math.ceil(step));
  const count = Math.max(2, Math.ceil((top || 1) / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** Grouped columns with a tooltip on hover and focus, and the same numbers as a table. */
export function Columns({ title, note, data, series, format = String, axis = format, height = 210, whole = true }: {
  title: string; note?: string; data: Column[]; series: Series[]; format?: (n: number) => string; axis?: (n: number) => string; height?: number; whole?: boolean;
}) {
  const [box, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const ticks = ticksFor(Math.max(0, ...data.flatMap((column) => column.values)), whole);
  const top = ticks[ticks.length - 1];
  const left = Math.max(...ticks.map((tick) => axis(tick).length)) * 7.5 + 12;
  const plot = Math.max(0, width - left);
  const band = plot / (data.length || 1);
  const bar = Math.max(2, Math.min(22, (band * 0.72) / series.length - 2));
  const y = (value: number) => 10 + (height - 10) * (1 - value / top);
  const every = Math.max(1, Math.ceil(Math.max(...data.map((column) => column.label.length * 7.5 + 16)) / (band || 1)));
  const shape = (x: number, value: number) => {
    const h = height - y(value), r = Math.min(4, bar / 2, h);
    return `M${x} ${height}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`;
  };
  const hovered = at === null ? null : data[at];
  return (
    <section className="card col-chart">
      <div className="card-top"><h2>{title}</h2><button className="quiet" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</button></div>
      {note && <p className="sub">{note}</p>}
      {series.length > 1 && <ul className="legend">{series.map((item) => <li key={item.name}><i style={{ background: item.color }} />{item.name}</li>)}</ul>}
      {table ? (
        <div className="scroll table-chart"><table><thead><tr><th>{" "}</th>{series.map((item) => <th key={item.name} className="num">{item.name}</th>)}</tr></thead>
          <tbody>{data.map((column) => <tr key={column.full}><td>{column.full}</td>{column.values.map((value, i) => <td key={i} className="num">{format(value)}</td>)}</tr>)}</tbody></table></div>
      ) : (
        <div className="col-plot" ref={box} onPointerLeave={() => setAt(null)}>
          {width > 0 && (
            <svg width={width} height={height + 26} role="group" aria-label={title}>
              {ticks.map((tick) => <g key={tick}><line x1={left} x2={width} y1={y(tick)} y2={y(tick)} className="grid" /><text x={left - 10} y={y(tick) + 4} textAnchor="end">{axis(tick)}</text></g>)}
              {data.map((column, i) => {
                const start = left + band * i + (band - series.length * bar - (series.length - 1) * 2) / 2;
                return (
                  <g key={column.full} className={at === i ? "hot" : ""}>
                    {column.values.map((value, s) => value > 0 && <path key={s} d={shape(start + s * (bar + 2), value)} fill={column.quiet ? QUIET : series[s].color} />)}
                    {(data.length - 1 - i) % every === 0 && <text x={Math.min(width - column.label.length * 3.6, left + band * (i + 0.5))} y={height + 20} textAnchor="middle">{column.label}</text>}
                    <rect x={left + band * i} y={0} width={band} height={height} fill="transparent" tabIndex={0} role="img" aria-label={`${column.full}: ${column.values.map((value, s) => `${series[s].name} ${format(value)}`).join(", ")}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} />
                  </g>
                );
              })}
            </svg>
          )}
          {hovered && (
            <div className="tip" style={{ left: Math.min(Math.max(left + band * (at! + 0.5), 80), width - 80), top: Math.max(0, y(Math.max(...hovered.values)) - 12) }}>
              <span>{hovered.full}</span>
              {hovered.values.map((value, s) => <p key={s}><i style={{ background: series[s].color }} /><b>{format(value)}</b>{series[s].name}</p>)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** One row a name: a bar and its value, readable without hovering. */
export function Rows({ rows, format = String }: { rows: { name: string; value: number; hint?: string }[]; format?: (n: number) => string }) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="bars">
      {rows.map((row) => <li key={row.name}><span>{row.name}{row.hint && <small>{row.hint}</small>}</span><div><i style={{ width: `${(row.value / top) * 100}%` }} /></div><b>{format(row.value)}</b></li>)}
    </ul>
  );
}

const DAY = 86400000;
const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
const short = (time: number) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** Counts dates per day, or per seven days, up to today. */
export function perDay(lists: string[][], days: number, step = 1): Column[] {
  const today = midnight(Date.now());
  const count = Math.ceil(days / step);
  const columns = Array.from({ length: count }, (_, i) => {
    const last = today - (count - 1 - i) * step * DAY;
    return { label: short(last), full: step === 1 ? short(last) : `${short(last - (step - 1) * DAY)} to ${short(last)}`, values: lists.map(() => 0) };
  });
  lists.forEach((list, s) => list.forEach((time) => {
    const i = count - 1 - Math.floor(Math.round((today - midnight(new Date(time).getTime())) / DAY) / step);
    if (columns[i]) columns[i].values[s]++;
  }));
  return columns;
}
