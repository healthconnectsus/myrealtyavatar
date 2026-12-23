"use client";

import { useEffect, useRef, useState } from "react";
import type { HomeState } from "@/lib/types";
import { Clip, clock } from "./clip";
import { Icon } from "./icon";
import { ago } from "./team-tab";
import { call } from "./use-home";
import type { Tools } from "./workspace";

const LIMIT = 120;
type Take = { blob: Blob; url: string; seconds: number };

export function NotesTab({ home, tools, recordNow, onRecording }: { home: HomeState; tools: Tools; recordNow: boolean; onRecording: () => void }) {
  const [filter, setFilter] = useState<"all" | "mine" | "team">("all");
  const notes = home.notes.filter((note) => filter === "all" || (filter === "mine" ? note.mine : !note.mine));
  return (
    <>
      <h1>Say it while you see it</h1>
      <Recorder tools={tools} recordNow={recordNow} onRecording={onRecording} />
      <div className="filter" role="group" aria-label="Show">
        {([["all", "All notes"], ["mine", "Mine"], ["team", "From the team"]] as const).map(([id, name]) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{name}</button>)}
      </div>
      <div className="notes">
        {notes.length === 0 && <p className="empty">{filter === "mine" ? "You haven’t saved a note yet. Record one, or type what you noticed." : "No notes here yet."}</p>}
        {notes.map((note) => (
          <article key={note.id} className="note">
            <div className="note-top"><b>{note.title}</b><span className={note.shared ? "tag" : "tag private"}>{note.shared ? "Team" : <><Icon name="lock" />Only you</>}</span></div>
            {note.audio && <Clip src={note.audio} seconds={note.seconds} seed={note.id} label={note.title} />}
            {note.body && note.body !== note.title && <p>{note.body}</p>}
            <div className="note-end">
              <span>{note.mine ? "You" : note.author}, {ago(note.created_at)}</span>
              {note.mine && (
                <>
                  <button className="link" onClick={() => tools.act(() => call(`/api/notes/${note.id}`, "PATCH", { shared: !note.shared }), note.shared ? "Only you can see it now" : "Your team can see it now")}>{note.shared ? "Make private" : "Share with team"}</button>
                  <Sure label="Delete" sure="Delete for good?" run={() => tools.act(() => call(`/api/notes/${note.id}`, "DELETE"), "Note deleted")} />
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export function Sure({ label, sure, run }: { label: string; sure: string; run: () => void }) {
  const [asked, setAsked] = useState(false);
  return <button className="link danger" onBlur={() => setAsked(false)} onClick={() => (asked ? run() : setAsked(true))}>{asked ? sure : label}</button>;
}

function Recorder({ tools, recordNow, onRecording }: { tools: Tools; recordNow: boolean; onRecording: () => void }) {
  const [state, setState] = useState<"idle" | "asking" | "on" | "saving">("idle");
  const [take, setTake] = useState<Take | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const meter = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  const asked = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
      tools.mood(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!take) return;
    return () => URL.revokeObjectURL(take.url);
  }, [take]);

  async function record() {
    if (state !== "idle" || take) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return tools.toast("This browser can’t record. Type the note instead.");
    setState("asking");
    tools.hush();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState("idle");
      return tools.toast("The microphone is off for this site. Allow it in the address bar, or type the note.");
    }
    if (!alive.current) return stream.getTracks().forEach((track) => track.stop());
    const session = (recorder.current = new MediaRecorder(stream, { audioBitsPerSecond: 48_000 }));
    const parts: Blob[] = [];
    const start = Date.now();
    const sound = new AudioContext();
    const level = sound.createAnalyser();
    level.fftSize = 512;
    sound.createMediaStreamSource(stream).connect(level);
    const data = new Uint8Array(level.fftSize);
    let frame = 0;
    const tick = () => {
      level.getByteTimeDomainData(data);
      const loud = Math.min(1, Math.sqrt(data.reduce((sum, v) => sum + (v - 128) ** 2, 0) / data.length) / 26);
      meter.current?.style.setProperty("--loud", String(loud));
      const past = (Date.now() - start) / 1000;
      setSeconds(Math.floor(past));
      if (past >= LIMIT && session.state === "recording") session.stop();
      frame = requestAnimationFrame(tick);
    };
    session.ondataavailable = (event) => event.data.size && parts.push(event.data);
    session.onstop = () => {
      cancelAnimationFrame(frame);
      sound.close();
      stream.getTracks().forEach((track) => track.stop());
      if (!alive.current) return;
      tools.mood(null);
      setState("idle");
      const blob = new Blob(parts, { type: session.mimeType || parts[0]?.type });
      if (blob.size) setTake({ blob, url: URL.createObjectURL(blob), seconds: (Date.now() - start) / 1000 });
      else tools.toast("Nothing was recorded. Check your microphone and try again.");
    };
    session.start(1000);
    setSeconds(0);
    setState("on");
    tools.mood("listening");
    tick();
  }
  useEffect(() => {
    if (!recordNow || asked.current) return;
    asked.current = true;
    onRecording();
    record().finally(() => (asked.current = false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordNow]);

  async function save(shared: boolean) {
    const form = new FormData();
    if (take) {
      form.set("audio", take.blob, "note");
      form.set("seconds", String(take.seconds));
    }
    form.set("title", title);
    form.set("body", text);
    form.set("shared", String(shared));
    setState("saving");
    const ok = await tools.act(() => call("/api/notes", "POST", form));
    if (!alive.current) return;
    setState("idle");
    if (!ok) return;
    setTake(null);
    setTitle("");
    setText("");
    tools.say(shared ? "shared" : "noted");
  }
  const busy = state === "saving";

  return (
    <div className={`recorder ${state === "on" ? "live" : ""}`}>
      {state === "on" ? (
        <div className="recording">
          <button className="mic stop" ref={meter} aria-label="Stop recording" onClick={() => recorder.current?.stop()}><Icon name="stop" /></button>
          <div><b className="big-time">{clock(seconds)}</b><span>Recording. Tap to stop.</span></div>
        </div>
      ) : (
        <>
          {take ? (
            <Clip src={take.url} seconds={take.seconds} seed={take.url} label="your recording" />
          ) : (
            <div className="recording">
              <button className="mic" aria-label="Record a voice note" disabled={state !== "idle"} onClick={record}><Icon name="mic" /></button>
              <div><b>{state === "asking" ? "Waiting for the microphone…" : "Tap to record"}</b><span>Up to two minutes. Or type below.</span></div>
            </div>
          )}
          {take && <input aria-label="Title" placeholder="Give it a title, like “Crack in the garage wall”" maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} />}
          {!take && <textarea aria-label="Write a note" placeholder="What did you notice?" rows={2} maxLength={1500} value={text} onChange={(event) => setText(event.target.value)} />}
          {(take || text.trim()) && (
            <div className="row">
              <button className="btn hot" disabled={busy} onClick={() => save(true)}>Share with team</button>
              <button className="btn" disabled={busy} onClick={() => save(false)}><Icon name="lock" />Keep private</button>
              {take && <Sure label="Discard" sure="Discard it?" run={() => setTake(null)} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
