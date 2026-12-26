import type { AdvisorId } from "./types";

/** My Avatar and Me: it serves the living advisors, and its persona answers typed questions aloud. The kit is public by design; the service checks the website. */
export const SERVICE = "https://www.myavatarandme.com";
export const KIT = "k0c75c167cca85e1e6139a71b";
const PERSONA = "real-estate-advisor";

/** The <my-avatar> element of myavatar.js. */
export type AvatarElement = HTMLElement & {
  av?: { listening: boolean; thinking: boolean };
  load(): Promise<void>;
  say(text: string, sound?: string): Promise<boolean>;
  stop(): void;
};

let pass: Promise<boolean> | undefined;
/** Does the kit list this website? Elsewhere the service shows a silent preview with a watermark, so the site uses its own copy of the player there. */
export const official = () =>
  (pass ??= fetch(`${SERVICE}/api/access?kit=${KIT}`, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(5000) })
    .then(async (response) => response.ok && (await response.json()).mode === "full")
    .catch(() => false));

export function avatarElement(who: AdvisorId, scene: string | null) {
  const element = document.createElement("my-avatar") as AvatarElement;
  const settings = { avatar: `${who}@stable`, look: "business", kit: KIT, lang: "en", fit: "fill", caption: "off", voice: "off", ...(scene && { scene }), ...(scene === "clear" && { label: "off" }) };
  for (const [name, value] of Object.entries(settings)) element.setAttribute(name, value);
  return element;
}

/** The page has its own Stop button, so the one inside the player goes. */
export function hideStop(element: AvatarElement) {
  const style = document.createElement("style");
  style.textContent = "#play { display: none !important; }";
  element.shadowRoot?.append(style);
}

export type Turn = { role: "user" | "persona"; text: string };
const SORRY = "Sorry, I can’t answer right now. Please try again in a moment.";

/** One question to the real estate persona. The sound comes with the answer when the visitor wants to hear it. */
export async function askPersona(messages: Turn[], voice: boolean): Promise<{ text: string; spoken: string; sound?: string }> {
  const response = await fetch(`${SERVICE}/api/v1/talk`, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ kit: KIT, persona: PERSONA, language: "en", messages: messages.slice(-7), voice }),
  }).catch(() => null);
  if (response?.status === 429) throw new Error("That was a lot of questions. Please come back a little later.");
  const answer = response?.ok ? await response.json().catch(() => null) : null;
  if (typeof answer?.text !== "string") throw new Error(SORRY);
  return { text: answer.text, spoken: answer.audio?.text ?? answer.text, sound: answer.audio ? `data:${answer.audio.type};base64,${answer.audio.base64}` : undefined };
}
