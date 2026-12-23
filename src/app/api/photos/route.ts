import { one } from "@/lib/db";
import { readForm } from "@/lib/guard";
import { addEvent, ownPage, Refused, requireMe, roomFor, route, text } from "@/lib/home";

const kinds: Record<string, (data: Buffer) => boolean> = {
  "image/jpeg": (data) => data[0] === 0xff && data[1] === 0xd8,
  "image/webp": (data) => data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP",
};

/** One photo, already made smaller by the browser. */
export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const form = await readForm(request);
    const file = form.get("photo");
    if (!(file instanceof File) || !file.size) throw new Refused("Choose a photo first.");
    if (file.size > 1_500_000) throw new Refused("This photo is too large.", 413);
    const data = Buffer.from(await file.arrayBuffer());
    if (!kinds[file.type]?.(data)) throw new Refused("Use a JPEG, PNG or WebP photo.", 415);
    await roomFor(me.home_id, data.length);
    const photo = await one<{ id: string }>("insert into photo (home_id, member_id, room, data, mime, shared) values ($1, $2, $3, $4, $5, $6) returning id", [
      me.home_id, me.id, text(form.get("room"), 40), data, file.type, form.get("shared") === "true",
    ]);
    const announce = Math.min(100, Math.max(0, Math.round(Number(form.get("announce")) || 0)));
    if (announce) await addEvent(me.home_id, me.id, "photo", `added ${announce} photo${announce === 1 ? "" : "s"}`);
    return { id: photo!.id };
  });
