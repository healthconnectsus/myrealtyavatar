import { one, query } from "@/lib/db";
import { readBody } from "@/lib/guard";
import { addEvent, ownPage, Refused, requireMe, route, uuid } from "@/lib/home";

type Context = { params: Promise<{ id: string }> };

/** The recording. Safari asks for it in pieces, so ranges are answered. */
export const GET = (request: Request, { params }: Context) =>
  route(async () => {
    const me = await requireMe();
    const note = await one<{ audio: Buffer; mime: string }>(
      "select audio, mime from note where id = $1 and home_id = $2 and (shared or member_id = $3) and audio is not null",
      [uuid((await params).id), me.home_id, me.id],
    );
    if (!note) throw new Refused("Not found.", 404);
    const size = note.audio.length;
    const base = { "Content-Type": note.mime, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store" };
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
    if (!range || (!range[1] && !range[2])) return new Response(new Uint8Array(note.audio), { headers: { ...base, "Content-Length": String(size) } });
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(note.audio.subarray(from, to + 1)), {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${from}-${to}/${size}`, "Content-Length": String(to - from + 1) },
    });
  });

export const PATCH = (request: Request, { params }: Context) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const shared = (await readBody(request)).shared === true;
    const note = await one<{ id: string; title: string }>("update note set shared = $3 where id = $1 and member_id = $2 and shared <> $3 returning id, title", [
      uuid((await params).id), me.id, shared,
    ]);
    if (!note) return;
    if (shared) await addEvent(me.home_id, me.id, "note", note.title, note.id);
    else await query("delete from event where ref = $1", [note.id]);
  });

export const DELETE = (_: Request, { params }: Context) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const note = await one<{ id: string }>("delete from note where id = $1 and member_id = $2 returning id", [uuid((await params).id), me.id]);
    if (!note) throw new Refused("You can only delete your own notes.", 403);
    await query("delete from event where ref = $1", [note.id]);
  });
