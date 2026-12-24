/**
 * Plays invitations through on a local copy, with a pretend Resend that this file runs itself.
 * Start the site with RESEND_API_KEY=pretend RESEND_BASE_URL=http://localhost:4010, and give this file the same DATABASE_URL.
 */
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import pg from "pg";

const site = process.env.BASE_URL ?? "http://localhost:3000";
for (const url of [site, process.env.DATABASE_URL]) assert.match(new URL(url).hostname, /^(localhost|127\.0\.0\.1)$/, "Only run this against a local copy.");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const PASSWORD = "a long enough password";
const run = Date.now().toString(36);
const mail = (name) => `${name}.${run}@example.com`;

const inbox = [];
let broken = false;
const resend = createServer(async (request, response) => {
  let raw = "";
  for await (const part of request) raw += part;
  if (broken) return response.writeHead(403).end('{"message":"The domain is not verified."}');
  assert.equal(request.headers.authorization, `Bearer ${process.env.RESEND_API_KEY ?? "pretend"}`);
  inbox.push(JSON.parse(raw));
  response.end('{"id":"1"}');
});
before(async () => {
  await db.connect();
  await new Promise((ready) => resend.listen(4010, ready));
});
after(async () => {
  await db.end();
  resend.close();
});
/** The link in the newest email to an address, without the host. */
const linkTo = (to) => new URL(inbox.findLast((item) => item.to[0] === to).text.match(/https?:\S+/)[0]).pathname;
const keyOf = (path) => path.split("/").pop();

let last = 0;
function visitor() {
  const ip = `10.${process.pid % 250}.${Date.now() % 250}.${++last}`, jar = new Map();
  return async (path, method = "GET", body) => {
    const response = await fetch(site + path, { method, headers: { origin: site, cookie: [...jar].map((pair) => pair.join("=")).join("; "), "x-forwarded-for": ip, "content-type": "application/json" }, body: body && JSON.stringify(body) });
    for (const item of response.headers.getSetCookie()) {
      const [, name, value] = item.match(/^([^=]+)=([^;]*)/);
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    return { status: response.status, data: await response.json().catch(() => null) };
  };
}
const ok = (answer) => (assert.equal(answer.status, 200, JSON.stringify(answer.data)), answer.data);
const is = (answer, status) => assert.equal(answer.status, status, JSON.stringify(answer.data));
const home = async (who) => ok(await who("/api/home"));

/** Somebody with an account and an empty home of their own. */
async function person(name, role = "user") {
  const key = randomBytes(24).toString("base64url"), who = visitor();
  await db.query("insert into account (role, name, email, invite_hash, invite_until) values ($1, $2, $3, $4, now() + interval '1 day')", [role, name, mail(name), createHash("sha256").update(key).digest("hex")]);
  ok(await who("/api/welcome", "POST", { token: key, name, password: PASSWORD }));
  if (role === "user") ok(await who("/api/desk?area=user"));
  return who;
}

test("an emailed link registers somebody and puts them on the team", async () => {
  const ana = await person("ana");
  ok(await ana("/api/invites", "POST", { email: mail("ben") }));
  assert.equal(inbox.at(-1).reply_to, mail("ana"));
  assert.deepEqual((await home(ana)).invited.map((item) => item.email), [mail("ben")]);
  const ben = visitor(), token = keyOf(linkTo(mail("ben")));
  assert.match(linkTo(mail("ben")), /^\/register\//);
  is(await ben("/api/register", "POST", { token, name: "Ben", password: "short" }), 400);
  ok(await ben("/api/register", "POST", { token, name: "Ben", password: PASSWORD }));
  const [hers, his] = [await home(ana), await home(ben)];
  assert.equal(his.inviteToken, hers.inviteToken);
  assert.deepEqual(his.members.map((item) => item.name).sort(), ["Ben", "ana"]);
  assert.deepEqual(hers.invited, []);
  is(await visitor()("/api/register", "POST", { token, name: "Eve", password: PASSWORD }), 404);
  is(await ana("/api/invites", "POST", { email: mail("ben") }), 409);
  is(await ben("/api/invites", "POST", { email: mail("eve") }), 403);
  // The account works on another device, and stops reaching the home once its owner removes them.
  const phone = visitor();
  ok(await phone("/api/signin", "POST", { email: mail("ben"), password: PASSWORD }));
  assert.equal((await home(phone)).inviteToken, hers.inviteToken);
  ok(await ana(`/api/members/${hers.members.find((item) => item.name === "Ben").id}`, "DELETE"));
  is(await phone("/api/home"), 404);
  assert.equal(ok(await phone("/api/desk?area=user")).home.people, 1);
  assert.notEqual((await home(phone)).inviteToken, (await home(ana)).inviteToken);
});

test("somebody with an account signs in to join, and never loses a home they used", async () => {
  const cat = await person("cat");
  await person("dan");
  ok(await cat("/api/invites", "POST", { email: mail("dan").toUpperCase() }));
  const dan = visitor(), token = keyOf(linkTo(mail("dan").toUpperCase()));
  is(await dan("/api/register", "POST", { token, password: "a wrong password" }), 401);
  ok(await dan("/api/register", "POST", { token, password: PASSWORD }));
  assert.equal((await home(dan)).inviteToken, (await home(cat)).inviteToken);

  const eli = await person("eli");
  ok(await eli("/api/home", "PATCH", { property: { address: "1 Own Street", city: "Denver", price: 1, beds: 1, baths: 1, sqft: 1, payoff: 0 } }));
  ok(await cat("/api/invites", "POST", { email: mail("eli") }));
  is(await eli("/api/register", "POST", { token: keyOf(linkTo(mail("eli"))) }), 409);
  assert.equal((await home(eli)).property.address, "1 Own Street");
  assert.equal((await home(cat)).invited.length, 1);
});

test("a new link replaces the old one, and one that was taken back is dead", async () => {
  const fay = await person("fay");
  const token = async () => (ok(await fay("/api/invites", "POST", { email: mail("gus") })), keyOf(linkTo(mail("gus"))));
  const [first, second] = [await token(), await token()];
  const join = (key) => visitor()("/api/register", "POST", { token: key, name: "Gus", password: PASSWORD });
  is(await join(first), 404);
  const { invited } = await home(fay);
  assert.equal(invited.length, 1);
  ok(await (await person("hal"))(`/api/invites/${invited[0].id}`, "DELETE")); // somebody else's: nothing happens
  assert.equal((await home(fay)).invited.length, 1);
  ok(await fay(`/api/invites/${invited[0].id}`, "DELETE"));
  is(await join(second), 404);
});

test("a visitor without an account cannot make the site send email", async () => {
  const count = inbox.length, guest = visitor();
  ok(await guest("/api/home", "POST"));
  is(await guest("/api/invites", "POST", { email: mail("x") }), 403);
  const sample = visitor();
  ok(await sample("/api/sandbox", "POST", { area: "admin" }));
  assert.equal(ok(await sample("/api/desk", "POST", { do: "person.invite", name: "X", email: mail("x") })).link, null);
  is(await sample("/api/invites", "POST", { email: mail("x") }), 403);
  assert.equal(inbox.length, count);
});

test("a name cannot smuggle a link or markup into the email, and nobody can flood an inbox", async () => {
  const ivy = await person("ivy");
  ok(await ivy("/api/desk", "POST", { do: "me.update", name: "<b>evil.com/x\nhttps://evil.com" }));
  for (let i = 0; i < 5; i++) ok(await ivy("/api/invites", "POST", { email: mail("jo") }));
  is(await ivy("/api/invites", "POST", { email: mail("jo") }), 429);
  const { html, text, subject } = inbox.at(-1);
  for (const part of [html, text, subject]) assert.doesNotMatch(part, /evil\.com|<b>evil|https:\s*evil/);
  assert.doesNotMatch(subject, /\n/);
});

test("an agency's invitations are emailed, and the link is still shown when the email fails", async () => {
  const root = await person("root", "super");
  const opened = ok(await root("/api/desk", "POST", { do: "agency.add", name: "Aspen Homes", person: "Kim", email: mail("kim") }));
  assert.equal(opened.mailed, true);
  assert.equal(linkTo(mail("kim")), opened.link);
  const kim = visitor();
  ok(await kim("/api/welcome", "POST", { token: keyOf(opened.link), name: "Kim", password: PASSWORD }));
  assert.equal(ok(await kim("/api/desk", "POST", { do: "person.invite", name: "Lee", email: mail("lee") })).mailed, true);
  assert.match(inbox.at(-1).subject, /^Kim invited you to join Aspen Homes as agent$/);
  const lee = visitor();
  ok(await lee("/api/welcome", "POST", { token: keyOf(linkTo(mail("lee"))), name: "Lee", password: PASSWORD }));
  assert.equal(ok(await lee("/api/desk?area=admin")).agency.name, "Aspen Homes");
  const client = ok(await lee("/api/desk", "POST", { do: "client.add", name: "Moe", side: "buyer" }));
  assert.equal(ok(await lee("/api/desk", "POST", { do: "client.invite", id: client.id, email: mail("moe") })).mailed, true);

  broken = true;
  const failed = ok(await kim("/api/desk", "POST", { do: "person.invite", name: "Ned", email: mail("ned") }));
  assert.equal(failed.mailed, false);
  assert.match(failed.link, /^\/welcome\//);
  const olga = await person("olga");
  is(await olga("/api/invites", "POST", { email: mail("pat") }), 502);
  assert.deepEqual((await home(olga)).invited, []);
  broken = false;
});
