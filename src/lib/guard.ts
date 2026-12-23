import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { one } from "./db";
import { Refused } from "./refused";

/** Where a request comes from. Vercel writes this header itself, so a visitor cannot make one up. */
async function address() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!ip.includes(":") || ip.includes(".")) return ip.replace(/^::ffff:/i, "");
  // One IPv6 customer owns a whole /64, so it counts as one address.
  const [head, tail] = ip.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const full = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return full.slice(0, 4).map((part) => part.toLowerCase().replace(/^0+(?=.)/, "")).join(":");
}

/**
 * The address, scrambled with a key. A plain hash could be undone by trying every address there is.
 * The day is part of it, so the same address cannot be followed from one day to the next.
 */
export const visitor = async () => scramble(await address());

export function scramble(text: string) {
  const key = process.env.DATABASE_URL;
  if (!key) throw new Error("DATABASE_URL is not set.");
  return createHmac("sha256", key).update(`${new Date().toISOString().slice(0, 10)} ${text}`).digest("hex");
}

const limits = {
  change: { most: 300, seconds: 60, sorry: "That’s a lot of changes at once. Wait a minute and try again." },
  join: { most: 30, seconds: 3600, sorry: "Too many tries. Wait an hour and try again." },
  upload: { most: 80_000_000, seconds: 3600, sorry: "That’s a lot of uploads for one hour. Take a break and try again later." },
};

/** Counts what one address does and refuses once it is more than a person would do. */
export async function limit(what: keyof typeof limits, amount = 1) {
  const { most, seconds, sorry } = limits[what];
  const row = await one<{ amount: number }>(
    `insert into hit (who, what, since, amount) values ($1, $2, to_timestamp(floor(extract(epoch from now()) / $3::int) * $3::int), $4)
     on conflict (who, what, since) do update set amount = hit.amount + excluded.amount returning amount::float8 as amount`,
    [await visitor(), what, seconds, amount],
  );
  if (row!.amount > most) throw new Refused(sorry, 429);
}

/** The JSON a page sent. Anything else is refused before it reaches the database. */
export async function readBody(request: Request): Promise<Record<string, any>> {
  const raw = await request.text();
  if (raw.length > 50_000) throw new Refused("That’s too much at once.", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new Refused("This request could not be read.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Refused("This request could not be read.");
  return body;
}

export async function readForm(request: Request) {
  await limit("upload", Math.max(1, Number(request.headers.get("content-length")) || 0));
  try {
    return await request.formData();
  } catch {
    throw new Refused("This upload could not be read.");
  }
}
