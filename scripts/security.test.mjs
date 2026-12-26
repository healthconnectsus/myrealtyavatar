/** Attacks a local copy of the site and checks that each attempt is refused. */
import assert from "node:assert/strict";
import { test } from "node:test";

const site = process.env.BASE_URL ?? "http://localhost:3000";
assert.match(new URL(site).hostname, /^(localhost|127\.0\.0\.1)$/, "Only run this against a local copy.");

let last = 0;
/** One visitor with their own cookie and, unless given, their own address. */
function visitor(ip = `10.${process.pid % 250}.${Date.now() % 250}.${++last}`) {
  let cookie = "";
  return async (path, method = "GET", body, headers = {}) => {
    const form = body instanceof FormData;
    const response = await fetch(site + path, {
      method,
      headers: { origin: site, cookie, "x-forwarded-for": ip, ...(form || body === undefined ? {} : { "content-type": "application/json" }), ...headers },
      body: body === undefined || form || typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = response.headers.getSetCookie().find((item) => item.startsWith("mra_key="));
    if (set) cookie = set.split(";")[0];
    return response;
  };
}
const state = async (who) => (await who("/api/home")).json();
async function owner() {
  const who = visitor();
  assert.equal((await who("/api/home", "POST")).status, 200);
  return who;
}
async function teammate(host, name = "Sam") {
  const who = visitor();
  assert.equal((await who("/api/join", "POST", { token: (await state(host)).inviteToken, name })).status, 200);
  return who;
}
const photo = (bytes = [0xff, 0xd8, 0xff], type = "image/jpeg", shared = "false") => {
  const form = new FormData();
  form.set("photo", new File([new Uint8Array(bytes)], "x", { type }));
  form.set("shared", shared);
  return form;
};

test("pages carry the protective headers", async () => {
  const front = await fetch(site);
  for (const name of ["content-security-policy", "strict-transport-security", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy"]) assert.ok(front.headers.get(name), name);
  for (const path of ["/home", "/decide"]) {
    const [a, b] = await Promise.all([fetch(site + path), fetch(site + path)]);
    const policy = a.headers.get("content-security-policy");
    assert.match(policy, /script-src 'self' 'nonce-/);
    assert.doesNotMatch(policy.match(/script-src[^;]*/)[0], /unsafe/);
    assert.notEqual(policy, b.headers.get("content-security-policy"));
    const nonce = policy.match(/'nonce-([^']+)'/)[1];
    for (const [tag] of (await a.text()).matchAll(/<script\b[^>]*>/g)) assert.ok(tag.includes(nonce), tag);
  }
});

test("another site cannot make changes", async () => {
  const who = await owner();
  for (const origin of ["https://evil.example", "null", "not a url", ""]) assert.equal((await who("/api/messages", "POST", { text: "x" }, { origin })).status, 403, origin);
});

test("broken and hostile input is refused, never an error on our side", async () => {
  const who = await owner();
  for (const body of ["{", "null", "[]", "1", ""]) assert.equal((await who("/api/home", "PATCH", body)).status, 400, body);
  assert.equal((await who("/api/home", "PATCH", { name: "x".repeat(60_000) })).status, 413);
  assert.equal((await who("/api/photos", "POST", "junk", { "content-type": "multipart/form-data; boundary=x" })).status, 400);
  for (const id of ["-".repeat(36), "x", "1' or '1'='1"]) assert.equal((await who(`/api/notes/${encodeURIComponent(id)}`)).status, 404, id);
  assert.equal((await who("/api/messages", "POST", { text: "a\u0000b\u202ec\ud800 '); drop table home; --<script>" })).status, 200);
  assert.match((await state(who)).events[0].text, /^abc.* '\); drop table home; --<script>$/);
  await who("/api/home", "PATCH", { deck: { photos: ["x".repeat(9000), 5, null] } });
  assert.deepEqual((await state(who)).deck.photos, []);
});

test("only real photos are accepted", async () => {
  const who = await owner();
  assert.equal((await who("/api/photos", "POST", photo([60, 115, 118, 103], "image/svg+xml"))).status, 415);
  assert.equal((await who("/api/photos", "POST", photo([60, 104, 116, 109], "image/jpeg"))).status, 415);
});

test("a stranger and a teammate cannot reach what is private", async () => {
  const host = await owner();
  const mate = await teammate(host);
  const other = await owner();
  const { id } = await (await host("/api/photos", "POST", photo())).json();
  assert.equal((await host(`/api/photos/${id}`)).status, 200);
  assert.equal((await visitor()(`/api/photos/${id}`)).status, 401);
  for (const who of [mate, other]) {
    assert.equal((await who(`/api/photos/${id}`)).status, 404);
    assert.equal((await who(`/api/photos/${id}`, "DELETE")).status, 403);
  }
  const { deckToken } = await state(host);
  await host("/api/home", "PATCH", { published: true });
  assert.equal((await visitor()(`/api/photos/${id}?deck=${deckToken}`)).status, 404);
});

test("the owner can shut somebody out, and nobody else can", async () => {
  const host = await owner();
  const [sam, kim] = [await teammate(host, "Sam"), await teammate(host, "Kim")];
  const before = await state(host);
  const id = before.members.find((member) => member.name === "Sam").id;
  assert.equal((await kim(`/api/members/${id}`, "DELETE")).status, 403);
  assert.equal((await kim("/api/home", "PATCH", { newInvite: true })).status, 403);
  assert.equal((await (await owner())(`/api/members/${id}`, "DELETE")).status, 404);
  assert.equal((await host(`/api/members/${before.me.id}`, "DELETE")).status, 404);
  assert.equal((await host(`/api/members/${id}`, "DELETE")).status, 200);
  assert.equal((await sam("/api/home")).status, 404);
  assert.equal((await sam("/api/join", "POST", { token: before.inviteToken, name: "Sam" })).status, 404);
  const after = await state(host);
  assert.ok(!after.members.some((member) => member.name === "Sam"));
  assert.notEqual(after.inviteToken, before.inviteToken);
  assert.equal((await kim("/api/home")).status, 200);
});

test("dashboards are closed to strangers and to broken input", async () => {
  for (const page of ["/dashboard", "/admin", "/super", "/signin", "/welcome/guess"]) assert.match((await fetch(site + page)).headers.get("content-security-policy"), /'nonce-/, page);
  const who = visitor();
  for (const area of ["user", "admin", "super"]) assert.equal((await who(`/api/desk?area=${area}`)).status, 401, area);
  assert.equal((await who("/api/desk", "POST", { do: "agency.add" })).status, 401);
  for (const path of ["signin", "welcome", "sandbox", "contact"]) for (const body of ["{", "null", "[]"]) assert.equal((await who(`/api/${path}`, "POST", body)).status, 400, path);
});

test("the sample keeps its roles apart", async () => {
  const open = async (area) => {
    const response = await visitor()("/api/sandbox", "POST", { area });
    assert.equal(response.status, 200);
    const cookie = response.headers.getSetCookie().find((item) => item.startsWith("mra_session=")).split(";")[0];
    return (path, body) => fetch(site + path, { method: body ? "POST" : "GET", headers: { origin: site, cookie, "x-forwarded-for": "10.0.0.1", "content-type": "application/json" }, body: body && JSON.stringify(body) });
  };
  const [client, admin] = [await open("user"), await open("admin")];
  assert.equal((await client("/api/desk?area=admin")).status, 403);
  assert.equal((await admin("/api/desk?area=super")).status, 403);
  assert.equal((await admin("/api/desk", { do: "agency.add", name: "x", person: "y", email: "z@example.com" })).status, 403);
  const desk = await (await admin("/api/desk?area=admin")).json();
  const [mine] = (await (await (await open("admin"))("/api/desk?area=admin")).json()).clients;
  assert.equal((await admin("/api/desk", { do: "client.move", id: mine.id, stage: "closed" })).status, 404);
  assert.equal((await admin("/api/desk", { do: "client.move", id: desk.clients[0].id, stage: "closed" })).status, 200);
});

test("guessing at a password stops the guesser, not the owner", async () => {
  const body = { email: `nobody${Date.now()}@example.com`, password: "wrong" };
  const guesser = visitor();
  const answers = [];
  for (let i = 0; i < 17; i++) answers.push((await guesser("/api/signin", "POST", body)).status);
  assert.deepEqual([answers[0], answers[16]], [401, 429]);
  assert.equal((await visitor()("/api/signin", "POST", body)).status, 401);
});

test("guessing and flooding are stopped", async () => {
  const guesser = visitor();
  const guesses = await Promise.all(Array.from({ length: 35 }, () => guesser("/api/join", "POST", { token: "guess", name: "x" })));
  assert.ok(guesses.some((answer) => answer.status === 429));
  const flood = await owner();
  const answers = [];
  for (let i = 0; i < 32; i++) answers.push(...(await Promise.all(Array.from({ length: 20 }, () => flood("/api/seen", "POST")))));
  assert.ok(answers.some((answer) => answer.status === 429));
  // One IPv6 customer cannot dodge the limit by changing the last half of the address.
  const net = `2001:db8:${(process.pid % 65535).toString(16)}:${(Date.now() % 65535).toString(16)}`;
  const many = await Promise.all(Array.from({ length: 35 }, (_, i) => visitor(`${net}::${(i + 1).toString(16)}`)("/api/join", "POST", { token: "guess", name: "x" })));
  assert.ok(many.some((answer) => answer.status === 429));
});

test("the voice says only the advisors' own lines", async () => {
  const ask = (path, method = "GET") => fetch(`${site}/api/voice/${path}`, { method, redirect: "manual" });
  assert.ok([200, 307].includes((await ask("nina/offer")).status));
  for (const path of ["nina/Buy%20this%20house", "elena/offer", "nina/constructor", "nina/..%2f..%2fhome"]) assert.equal((await ask(path)).status, 404, path);
  assert.equal((await ask("nina/offer", "POST")).status, 405);
});
