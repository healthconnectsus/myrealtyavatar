/* The living advisor, drawn by the same player as on the website. The app calls stage.*, and hears back through Host. */
"use strict";
const CLEAR = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAC0lEQVR4nGNgQAcAABIAAXfx+gAAAAAASUVORK5CYII=";
const TALK = { url: "https://www.myavatarandme.com/api/v1/talk", kit: "k0c75c167cca85e1e6139a71b", persona: "real-estate-advisor" };
const canvas = document.getElementById("face");
const scripts = {};
const script = (src) => (scripts[src] ??= new Promise((ok, no) => {
  const tag = document.createElement("script");
  tag.src = src;
  tag.onload = ok;
  tag.onerror = () => { delete scripts[src]; no(new Error(src)); };
  document.head.append(tag);
}));
let face = null, who = "", want = "", plain = null;

/** Without WebGL the portrait stays, and the voice still plays. */
async function speak(text, sound) {
  if (face && who === want) return face.say(text, sound || undefined);
  if (!sound) return new Promise((done) => setTimeout(() => done(true), 900 + text.length * 60));
  plain = new Audio(sound);
  await plain.play();
  return new Promise((done) => { plain.onended = () => done(true); plain.onpause = plain.onerror = () => done(false); });
}

const stage = {
  async load(id) {
    want = id;
    canvas.className = "";
    try {
      await script(`/avatar/${id}.js`);
      if (want !== id) return;
      if (!face) { face = new Avatar(canvas); face.sleepAfter = 1e12; }
      await face.load(window.AVATARS[`${id}__business`]);
      await face.setScene(CLEAR);
      if (want !== id) return;
      who = id;
      canvas.className = "on";
      Host.ready(id);
    } catch (problem) { console.warn(problem); Host.failed(String(problem)); }
  },
  async say(run, text, sound) {
    stage.stop();
    let done = false;
    try { done = await speak(text, sound); } catch (problem) { console.warn(problem); }
    Host.spoke(run, !!done);
  },
  stop() { face?.stop(); plain?.pause(); plain = null; },
  mood(state) { if (face) { face.listening = state === "listening"; face.thinking = state === "thinking"; } },
  hearing(on) { if (face) face.hearing = on; },
  show(look) { face?.show(look); },
  /** Soft edges, for when the picture no longer reaches the sides of the screen. */
  small(on) { for (const name of ["-webkit-mask-image", "mask-image"]) canvas.style.setProperty(name, on ? "linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)" : "none"); },
  look(way) { face?.look(way); },
  /** A question nobody prepared an answer for goes to the live persona. */
  async ask(run, messages) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
    try {
      const reply = await fetch(TALK.url, { method: "POST", signal: stop.signal, headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ kit: TALK.kit, persona: TALK.persona, language: "en", messages, voice: true }) });
      if (!reply.ok) return Host.answered(run, "", reply.status);
      const said = await reply.json();
      if (typeof said.text !== "string" || !said.text) return Host.answered(run, "", 502);
      Host.answered(run, said.text, 200);
      stage.say(run, said.audio?.text || said.text, said.audio ? `data:${said.audio.type};base64,${said.audio.base64}` : "");
    } catch { Host.answered(run, "", 0); } finally { clearTimeout(timer); }
  },
};
window.stage = stage;
Host.open();
