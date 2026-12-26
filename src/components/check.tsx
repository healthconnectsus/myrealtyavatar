"use client";

import { useRef, useState } from "react";
import type { LineKey } from "@/lib/advisors";
import { gradeOf, missed, rate, type Grade, type Marks, type Topic, type TopicId } from "@/lib/grasp";
import { Icon } from "./icon";

export function GradeRing({ grade, small }: { grade: Grade; small?: boolean }) {
  return (
    <span className={`grade ${small ? "small" : ""}`} data-letter={grade.letter} role="img" aria-label={`Grade ${grade.letter}${grade.done ? "" : " so far"}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="44" pathLength="100" strokeDasharray={`${(grade.known / grade.total) * 100} 100`} /></svg>
      <b>{grade.letter}</b>
    </span>
  );
}

const heard = (score: number): [string, LineKey] => (score === 100 ? ["You know this one.", "k_good"] : score > missed ? ["Close.", "k_near"] : ["Worth a second look.", "k_miss"]);

/** Guess first, see the real figure after. A miss can be made good with a harder question about the same thing. */
export function Check({ topics, marks, start, say, onMark, onDone }: { topics: Topic[]; marks: Marks; start?: TopicId; say: (key: LineKey) => void; onMark: (id: TopicId, score: number, hard: boolean) => void; onDone: () => void }) {
  const [at, setAt] = useState(() => Math.max(0, topics.findIndex((topic) => (start ? topic.id === start : !marks[topic.id]))));
  const [hard, setHard] = useState(!!start);
  const [guess, setGuess] = useState<number | string | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const topic = topics[at];
  const quiz = hard ? topic.hard : topic.first;
  const { slide, pick } = quiz;
  const settle = (value: number | string) => {
    const got = rate(quiz, value);
    setGuess(value);
    setScore(got);
    onMark(topic.id, got, hard);
    say(heard(got)[1]);
  };
  const move = (next: number, harder: boolean) => {
    setAt(next);
    setHard(harder);
    setGuess(null);
    setScore(null);
    if (!harder) say(topics[next].line);
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
  };
  const next = () => {
    const open = topics.findIndex((item) => !marks[item.id]);
    if (start || open < 0) onDone();
    else move(open, false);
  };
  const last = !!start || topics.every((item) => marks[item.id]);
  const spot = (value: number) => `${Math.max(0, Math.min(100, ((value - slide!.min) / (slide!.max - slide!.min)) * 100))}%`;
  return (
    <div className="check">
      <ol className="check-steps" aria-label="Questions">{topics.map((item, i) => <li key={item.id} aria-current={i === at ? "step" : undefined} data-score={marks[item.id]?.score}><span>{item.name}</span></li>)}</ol>
      <h1 ref={title} tabIndex={-1}>{quiz.ask}</h1>
      {slide && score === null && (
        <form onSubmit={(event) => { event.preventDefault(); if (guess !== null) settle(guess); }}>
          <label className="greet-range"><span>Your guess</span><b>{guess === null ? "Slide to guess" : slide.show(Number(guess))}</b><input type="range" min={slide.min} max={slide.max} step={slide.step} value={guess === null ? slide.min : Number(guess)} aria-valuetext={guess === null ? "No guess yet" : slide.show(Number(guess))} onChange={(event) => setGuess(Number(event.target.value))} /></label>
          <button className="btn hot big" disabled={guess === null}>That’s my guess</button>
        </form>
      )}
      {pick && score === null && <div className="picks">{pick.options.map(([id, text]) => <button key={id} onClick={() => settle(id)}>{text}</button>)}</div>}
      {score !== null && (
        <div className="check-told" data-score={score} aria-live="polite">
          <p className="check-heard">{heard(score)[0]}</p>
          <b>{quiz.big}</b>
          {slide && guess !== null && (
            <div className="check-line" aria-hidden="true"><i className="you" style={{ left: spot(Number(guess)) }} /><i className="real" style={{ left: spot(slide.truth) }} /></div>
          )}
          <p>{slide ? `You said ${slide.show(Number(guess))}. ` : score === 100 ? "" : `You said ${pick!.options.find(([id]) => id === guess)![1].toLowerCase()}. `}{quiz.why}</p>
          <div className="row">
            <button className="btn hot big" onClick={next}>{last ? "See my grade" : "Next question"}</button>
            {!hard && score < 100 && <button className="btn big" onClick={() => move(at, true)}>Try a follow-up to raise it</button>}
          </div>
        </div>
      )}
      <p className="greet-small">{score === null ? "A rough guess is fine. The real figure comes right after." : "An estimate from public figures and your rough numbers."}</p>
    </div>
  );
}

/** The grade, topic by topic, with the weakest one first in line. */
export function Report({ topics, marks, name, busy, onWalk, onRaise, onAsk }: { topics: Topic[]; marks: Marks; name: string; busy: boolean; onWalk: () => void; onRaise: (id: TopicId) => void; onAsk: (question: string) => void }) {
  const grade = gradeOf(marks, topics.map((topic) => topic.id));
  if (!grade) return null;
  return (
    <div className="report">
      <div className="report-top"><GradeRing grade={grade} /><p>{grade.letter === "A" ? "You can judge this one for yourself. Now see how the house feels." : "Every weak spot below is something you can fix in a minute, before it costs you money."}</p>
        <button className="btn hot big" disabled={busy} onClick={onWalk}>{busy ? "Opening the door…" : `Next: walk in with ${name}`}</button></div>
      <ul>
        {topics.map((topic) => {
          const mark = marks[topic.id];
          return (
            <li key={topic.id} data-score={mark?.score}>
              <Icon name={mark?.score === 100 ? "check" : "pencil"} />
              <span className="report-topic"><b>{topic.name}</b>{topic.first.big}</span>
              {mark?.score === 100 ? <em>You know it</em> : <span className="report-do">{mark?.hard && <button className="link" disabled={busy} onClick={() => onAsk(topic.question)}>Ask {name}</button>}<button className="link" onClick={() => onRaise(topic.id)}>{mark?.hard ? "Try again" : "Raise it"}</button></span>}
            </li>
          );
        })}
      </ul>
      <p className="greet-small">This grades how well you know the numbers, not whether you should go ahead. It isn’t advice from an agent, a lender or an appraiser.</p>
    </div>
  );
}
