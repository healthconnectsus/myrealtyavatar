import "server-only";
import { lineText, type LineKey } from "./advisors";
import { SERVICE } from "./avatar";
import type { AdvisorId } from "./types";

/** One of the advisors' lines as an MP3, in the advisor's own voice from My Avatar and Me. The key never reaches the browser. */
export async function readAloud(who: AdvisorId, line: LineKey) {
  const key = process.env.MYAVATAR_API_KEY?.trim();
  if (!key) return null;
  const response = await fetch(`${process.env.MYAVATAR_URL ?? SERVICE}/api/v1/speak`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ voice: who, language: "en", text: lineText(who, line) }),
    cache: "force-cache", // every call counts in the monthly allowance, so a line is made once and kept until its words change
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`My Avatar and Me answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  if (!response.headers.get("content-type")?.startsWith("audio/")) throw new Error("My Avatar and Me sent something that isn't sound.");
  return response.arrayBuffer();
}
