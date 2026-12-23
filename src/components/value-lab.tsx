"use client";

import { catalogue, job, money, short } from "@/lib/money";
import type { Work } from "@/lib/types";
import { Icon } from "./icon";

export function totals(works: Work[]) {
  const cost = works.reduce((sum, work) => sum + work.cost, 0);
  const adds = works.reduce((sum, work) => sum + job(work.id).adds, 0);
  return { cost, adds, gain: adds - cost };
}

export function verdict(works: Work[]) {
  if (!works.length) return "Pick a project to see whether a sale would pay it back.";
  const { cost, adds, gain } = totals(works);
  const weakest = [...works].sort((a, b) => job(a.id).adds / (a.cost || 1) - job(b.id).adds / (b.cost || 1))[0];
  const name = job(weakest.id).name.toLowerCase();
  if (gain >= 0 && job(weakest.id).adds < weakest.cost) return `Together these pay back. The ${name} doesn’t on its own, so ask whether you want it for yourself.`;
  if (gain >= 0) return `Every dollar here brings back about $${(adds / (cost || 1)).toFixed(2)} at resale. Get two quotes before you count on it.`;
  return `This plan costs ${money(-gain)} more than it adds. Dropping the ${name} helps the most.`;
}

/** Pick projects, set what they would cost here, and see what comes back at resale. */
export function ValueLab({ works, price, onChange, onDone }: { works: Work[]; price: number; onChange: (works: Work[]) => void; onDone?: () => void }) {
  const { cost, adds, gain } = totals(works);
  const top = Math.max(cost, adds, 1);
  return (
    <div className="lab">
      <div className="lab-jobs" role="group" aria-label="Renovation projects">
        {catalogue.map((item) => {
          const work = works.find((entry) => entry.id === item.id);
          const back = Math.round((item.adds / (work ? work.cost || 1 : item.cost)) * 100);
          return (
            <div key={item.id} className={`job ${work ? "on" : ""}`}>
              <button
                type="button"
                aria-pressed={!!work}
                onClick={() => {
                  onChange(work ? works.filter((entry) => entry.id !== item.id) : [...works, { id: item.id, cost: item.cost }]);
                  onDone?.();
                }}
              >
                <span className="tick">{work && <Icon name="check" />}</span>
                <span className="job-name">{item.name}</span>
                <span className={`back ${back >= 100 ? "good" : back >= 75 ? "fair" : "poor"}`}>{back > 999 ? "999+" : back}% back</span>
              </button>
              {work && (
                <div className="job-more">
                  <p>{item.note}</p>
                  <label>
                    Cost here <b>{money(work.cost)}</b>
                    <input
                      type="range"
                      min={Math.round(item.cost * 0.5)}
                      max={Math.round(item.cost * 2)}
                      step={Math.max(50, Math.round(item.cost / 100))}
                      value={work.cost}
                      onChange={(event) => onChange(works.map((entry) => (entry.id === item.id ? { ...entry, cost: Number(event.target.value) } : entry)))}
                      onPointerUp={onDone}
                      onKeyUp={onDone}
                      onBlur={onDone}
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="lab-sum" aria-live="polite">
        <span className="lab-label">{gain >= 0 ? "Left after costs" : "Not paid back"}</span>
        <output className={gain >= 0 ? "up" : "down"}>{money(Math.abs(gain))}</output>
        <div className="pair">
          <div><i className="cost" style={{ height: `${Math.max(2, (cost / top) * 100)}%` }} /><b>{short(cost)}</b><span>You spend</span></div>
          <div><i className="adds" style={{ height: `${Math.max(2, (adds / top) * 100)}%` }} /><b>{short(adds)}</b><span>Resale adds</span></div>
        </div>
        <p className="lab-verdict">{verdict(works)}</p>
        <p className="lab-after">Price today {money(price)}. With this work, about <b>{money(price + adds)}</b>.</p>
      </div>
      <p className="source">Costs and resale values are national averages from the 2025 Cost vs. Value report. Your street and your contractor will differ, so treat this as a starting point and not an appraisal.</p>
    </div>
  );
}
