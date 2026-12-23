"use client";

import { useEffect, useRef, useState } from "react";
import type { HomeState } from "@/lib/types";
import { Icon } from "./icon";
import { Sure } from "./notes-tab";
import { ago } from "./team-tab";
import { call } from "./use-home";
import type { Tools } from "./workspace";

const rooms = ["Front", "Living room", "Kitchen", "Dining room", "Primary bedroom", "Bedroom", "Bathroom", "Basement", "Garage", "Patio", "Needs repair"];

/** Makes a photo at most 1600 pixels wide. Drawing it again also drops the location and camera data. */
async function smaller(file: File) {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error();
  return blob;
}

export function PhotosTab({ home, tools }: { home: HomeState; tools: Tools }) {
  const [draft, setDraft] = useState<{ blob: Blob; url: string; room: string }[]>([]);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);
  const index = home.photos.findIndex((photo) => photo.id === open);
  const photo = home.photos[index];
  useEffect(() => {
    if (photo && !dialog.current?.open) dialog.current?.showModal();
    if (!photo && dialog.current?.open) dialog.current.close();
  }, [photo]);

  async function choose(files: File[]) {
    setBusy("Getting the photos ready…");
    const next: typeof draft = [];
    let bad = 0;
    for (const file of files.slice(0, 12)) {
      try {
        const blob = await smaller(file);
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        next.push({ blob, url, room: "" });
      } catch {
        bad++;
      }
    }
    setDraft((list) => [...list, ...next].slice(0, 12));
    setBusy("");
    if (bad) tools.toast(`${bad === 1 ? "One file" : `${bad} files`} couldn’t be opened as a photo.`);
    else if (files.length > 12) tools.toast("The first 12 photos are ready. Add the rest after these.");
  }
  async function add(shared: boolean) {
    let left = [...draft];
    const ok = await tools.act(async () => {
      for (const [i, item] of draft.entries()) {
        setBusy(`Adding photo ${i + 1} of ${draft.length}…`);
        const form = new FormData();
        form.set("photo", item.blob, "photo.jpg");
        form.set("room", item.room);
        form.set("shared", String(shared));
        if (shared && i === draft.length - 1) form.set("announce", String(draft.length));
        await call("/api/photos", "POST", form);
        left = left.slice(1);
      }
    });
    setBusy("");
    setDraft(left);
    if (ok) tools.say("photos");
  }

  return (
    <>
      <h1>The house file</h1>
      <label
        className={`drop ${over ? "over" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); choose([...event.dataTransfer.files]); }}
      >
        <Icon name="photo" /><span><b>{busy || "Add photos"}</b>{busy ? "" : "Take one now, or drop them here"}</span>
        <input type="file" accept="image/*" multiple disabled={!!busy} onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ""; if (files.length) choose(files); }} />
      </label>
      {draft.length > 0 && (
        <div className="drafts">
          <div className="photo-grid">
            {draft.map((item, i) => (
              <div key={item.url} className="photo-card">
                <img src={item.url} alt={`New photo ${i + 1}`} />
                <select aria-label={`Room for photo ${i + 1}`} value={item.room} onChange={(event) => setDraft(draft.map((entry) => (entry === item ? { ...entry, room: event.target.value } : entry)))}>
                  <option value="">Which room?</option>{rooms.map((room) => <option key={room}>{room}</option>)}
                </select>
                <button className="round" aria-label={`Remove photo ${i + 1}`} disabled={!!busy} onClick={() => setDraft(draft.filter((entry) => entry !== item))}><Icon name="close" /></button>
              </div>
            ))}
          </div>
          <div className="row"><button className="btn hot" disabled={!!busy} onClick={() => add(true)}>Share with team</button><button className="btn" disabled={!!busy} onClick={() => add(false)}><Icon name="lock" />Keep private</button></div>
        </div>
      )}
      <div className="photo-grid">
        {home.photos.map((item) => (
          <button key={item.id} className="photo-card" onClick={() => setOpen(item.id)}>
            <img src={item.url} alt={item.room || "Photo of the home"} loading="lazy" /><span>{item.room || "No room yet"}</span>{!item.shared && <em><Icon name="lock" /></em>}
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="viewer" onClose={() => setOpen(null)} onClick={(event) => event.target === dialog.current && dialog.current?.close()} aria-label="Photo"
        onKeyDown={(event) => { if ((event.target as HTMLElement).tagName === "SELECT") return; const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; if (step) setOpen(home.photos[(index + step + home.photos.length) % home.photos.length].id); }}>
        {photo && (
          <>
            <img src={photo.url} alt={photo.room || "Photo of the home"} />
            <div className="viewer-bar">
              <select aria-label="Room" value={photo.room} onChange={(event) => tools.act(() => call(`/api/photos/${photo.id}`, "PATCH", { room: event.target.value }))}>
                <option value="">Which room?</option>{[...new Set([...rooms, photo.room])].filter(Boolean).map((room) => <option key={room}>{room}</option>)}
              </select>
              <span>{photo.mine ? "You" : photo.author}, {ago(photo.created_at)}</span>
              {photo.mine && <button className="link" onClick={() => tools.act(() => call(`/api/photos/${photo.id}`, "PATCH", { shared: !photo.shared }), photo.shared ? "Only you can see it now" : "Your team can see it now")}>{photo.shared ? "Make private" : "Share with team"}</button>}
              {(photo.mine || home.me.is_owner) && <Sure key={photo.id} label="Delete" sure="Delete for good?" run={() => tools.act(() => call(`/api/photos/${photo.id}`, "DELETE"), "Photo deleted").then((ok) => ok && setOpen(null))} />}
              <span className="viewer-step">
                <button className="round" aria-label="Previous photo" onClick={() => setOpen(home.photos[(index - 1 + home.photos.length) % home.photos.length].id)}><Icon name="prev" /></button>
                <button className="round" aria-label="Next photo" onClick={() => setOpen(home.photos[(index + 1) % home.photos.length].id)}><Icon name="next" /></button>
                <button className="round" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
              </span>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
