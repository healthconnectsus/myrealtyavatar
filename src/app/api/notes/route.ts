import { one } from "@/lib/db";
import { readForm } from "@/lib/guard";
import { addEvent, ownPage, Refused, requireMe, roomFor, route, text } from "@/lib/home";

const MAX = 3_000_000;

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const form = await readForm(request);
    const file = form.get("audio");
    const body = text(form.get("body"), 1500);
    let audio: Buffer | null = null;
    let mime: string | null = null;
    if (file instanceof File && file.size) {
      mime = file.type.split(";")[0];
      if (!/^audio\/(webm|mp4|ogg|mpeg|wav|x-m4a|aac)$/.test(mime)) throw new Refused("This audio format isn’t supported.", 415);
      if (file.size > MAX) throw new Refused("This recording is too long. Keep it under two minutes.", 413);
      audio = Buffer.from(await file.arrayBuffer());
    }
    if (!audio && !body) throw new Refused("Record something or type a note first.");
    await roomFor(me.home_id, audio?.length ?? 0);
    const shared = form.get("shared") === "true";
    const title = text(form.get("title"), 90) || (body ? body.split(/(?<=[.!?])\s/)[0].slice(0, 90) : "Voice note");
    const note = await one<{ id: string }>(
      "insert into note (home_id, member_id, title, body, audio, mime, seconds, shared) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id",
      [me.home_id, me.id, title, body, audio, mime, Math.min(600, Math.max(0, Math.round(Number(form.get("seconds")) || 0))), shared],
    );
    if (shared) await addEvent(me.home_id, me.id, "note", title, note!.id);
    return { id: note!.id };
  });
