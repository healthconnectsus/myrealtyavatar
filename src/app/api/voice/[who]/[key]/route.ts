import { advisors, lines, type LineKey } from "@/lib/advisors";
import { readAloud } from "@/lib/voice";

export const maxDuration = 15;

/**
 * Says one of the advisors' own lines. It takes the name of a line and never any text, so nobody can use it to have other words read out.
 * Without a key, or when the service fails, the older recording plays instead.
 */
export async function GET(_: Request, { params }: { params: Promise<{ who: string; key: string }> }) {
  const { who, key } = await params;
  const speaker = advisors.find((item) => item.id === who);
  if (!speaker || !(key === "hello" || key === "welcome" || Object.hasOwn(lines, key))) return new Response(null, { status: 404 });
  try {
    const sound = await readAloud(speaker.id, key as LineKey);
    if (sound) return new Response(sound, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=3600, s-maxage=31536000" } });
  } catch (error) {
    console.error("The advisor's voice failed:", error instanceof Error ? error.message : "unknown");
  }
  return new Response(null, { status: 307, headers: { Location: `/voices/${speaker.id}-${key}.mp3`, "Cache-Control": "public, max-age=0, s-maxage=60" } });
}
