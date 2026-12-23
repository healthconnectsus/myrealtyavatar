import { checkWatches } from "@/lib/watch";
import { query } from "@/lib/db";
import { readBody } from "@/lib/guard";
import { addEvent, findMe, forget, isUuid, newInvite, openHome, ownPage, readHome, Refused, requireMe, route, text } from "@/lib/home";
import { catalogue, money } from "@/lib/money";
import type { Deck, Work } from "@/lib/types";

export const GET = () =>
  route(async () => {
    const me = await findMe();
    return me ? readHome(me) : Response.json({ error: "No demo home yet." }, { status: 404 });
  });

export const POST = () =>
  route(async () => {
    await ownPage();
    if (!(await findMe())) await openHome();
  });

const whole = (value: unknown, min: number, max: number, name: string) => {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number < min || number > max) throw new Refused(`Check the ${name}.`);
  return number;
};

export const PATCH = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const body = await readBody(request);
    const set = (column: string, value: unknown) => query(`update home set ${column} = $2 where id = $1`, [me.home_id, value]);

    if (body.property) {
      const p = body.property;
      const next = {
        address: text(p.address, 80), city: text(p.city, 80), price: whole(p.price, 1, 999_999_999, "price"), beds: whole(p.beds, 0, 99, "bedrooms"),
        baths: Math.round(Number(p.baths) * 2) / 2, sqft: whole(p.sqft, 1, 999_999, "square feet"), payoff: whole(p.payoff, 0, 999_999_999, "mortgage payoff"),
      };
      if (!next.address || !next.city) throw new Refused("Add the address and the city.");
      if (!(next.baths >= 0 && next.baths <= 99)) throw new Refused("Check the bathrooms.");
      const [before] = await query<{ price: number; address: string }>("select price, address from home where id = $1", [me.home_id]);
      await query(
        "update home set address = $2, city = $3, price = $4, beds = $5, baths = $6, sqft = $7, payoff = $8, is_sample = is_sample and address = $2 where id = $1",
        [me.home_id, next.address, next.city, next.price, next.beds, next.baths, next.sqft, next.payoff],
      );
      if (before.address !== next.address) await addEvent(me.home_id, me.id, "home", `changed the home to ${next.address}`);
      if (before.price !== next.price) await checkWatches(me.home_id);
      if (before.address === next.address && before.price !== next.price) await addEvent(me.home_id, me.id, "home", `changed the price from ${money(before.price)} to ${money(next.price)}`);
    }
    if (body.mode === "buyer" || body.mode === "seller") await set("mode", body.mode);
    if (Array.isArray(body.works)) {
      const works: Work[] = body.works
        .filter((work: Work) => catalogue.some((item) => item.id === work?.id))
        .slice(0, catalogue.length)
        .map((work: Work) => ({ id: work.id, cost: whole(work.cost, 0, 9_999_999, "cost") }));
      await set("works", JSON.stringify(works));
    }
    if (body.deck) {
      const d = body.deck as Deck;
      const deck: Deck = {
        title: text(d.title, 70, "Our plan for your home"),
        intro: text(d.intro, 220),
        steps: (Array.isArray(d.steps) ? d.steps : []).map((step) => text(step, 90)).filter(Boolean).slice(0, 5),
        photos: (Array.isArray(d.photos) ? d.photos : []).filter(isUuid).slice(0, 6),
        advisor: ["nina", "mateo", "amara", "aiko"].includes(d.advisor) ? d.advisor : "nina",
      };
      await set("deck", JSON.stringify(deck));
    }
    if (typeof body.published === "boolean") {
      await set("deck_published", body.published);
      if (body.published) await addEvent(me.home_id, me.id, "deck", "published the presentation");
    }
    if (body.share === "works") await addEvent(me.home_id, me.id, "value", text(body.text, 200, "updated the renovation plan"));
    if (body.newInvite === true) {
      if (!me.is_owner) throw new Refused("Only the person who opened this home can do that.", 403);
      await newInvite(me.home_id);
    }
    if (body.name) await query("update member set name = $2 where id = $1", [me.id, text(body.name, 40, me.name)]);
  });

/** The person who opened the home deletes everything in it; a teammate only leaves. */
export const DELETE = () =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    if (me.is_owner) await query("delete from home where id = $1", [me.home_id]);
    else await query("delete from member where id = $1", [me.id]);
    await forget();
  });
