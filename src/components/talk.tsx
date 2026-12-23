"use client";

import { useEffect, useRef, useState } from "react";
import { askPersona, type Turn } from "@/lib/avatar";
import { Icon } from "./icon";

const starters = ["What should a first-time buyer know?", "How do I get my home ready to sell?", "How does making an offer work?"];

/** A live conversation: the persona writes the answer and the advisor says it. Nothing is kept after the page closes. */
export function Talk({ first, about, muted, onAnswer, onThinking }: {
  first: string;
  about: string;
  muted: boolean;
  onAnswer: (text: string, sound?: string) => void;
  onThinking: (on: boolean) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const begun = useRef(false);
  const open = useRef(true);

  const ask = async (question: string) => {
    if (waiting || !question.trim()) return;
    const asked: Turn[] = [...turns, { role: "user", text: question.trim() }];
    setTurns(asked);
    setText("");
    setProblem("");
    setWaiting(true);
    onThinking(true);
    try {
      // What the visitor already told us goes along with the newest question, so the answer fits them.
      const sent = asked.map((turn, i) => (about && i === asked.length - 1 ? { ...turn, text: `${turn.text}\n(${about})` } : turn));
      const answer = await askPersona(sent, !muted);
      if (!open.current) return;
      setTurns([...asked, { role: "persona", text: answer.text }]);
      onThinking(false);
      onAnswer(answer.spoken, answer.sound);
    } catch (reason) {
      if (!open.current) return;
      setTurns(turns);
      setText(question);
      setProblem((reason as Error).message);
      onThinking(false);
    }
    setWaiting(false);
  };

  useEffect(() => {
    open.current = true;
    if (!begun.current) {
      begun.current = true;
      ask(first);
    }
    return () => {
      open.current = false;
    };
  }, []);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight }); // in braces: newer browsers return a promise here, which React would take for a cleanup
  }, [turns, waiting]);

  return (
    <div className="talk">
      <div className="talk-log" ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Conversation">
        {turns.map((turn, i) => <p key={i} className={turn.role === "user" ? "me" : ""}>{turn.text}</p>)}
        {waiting && <p className="wait">Thinking…</p>}
      </div>
      {problem && <p className="error" role="alert">{problem}</p>}
      {turns.length < 3 && !waiting && <div className="chips">{starters.map((item) => <button key={item} onClick={() => ask(item)}>{item}</button>)}</div>}
      <form className="greet-ask" onSubmit={(event) => { event.preventDefault(); ask(text); }}>
        <input value={text} onChange={(event) => setText(event.target.value)} maxLength={400} aria-label="Your question" placeholder="Ask another question" />
        <button className="round" aria-label="Ask" disabled={waiting || !text.trim()}><Icon name="send" /></button>
      </form>
      <p className="greet-small">An AI answers, and it can make mistakes. Your question goes to My Avatar and Me, the company behind this site. Please leave out private details.</p>
    </div>
  );
}
