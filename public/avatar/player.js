/* A living avatar from a face pack: one portrait and small patches laid over it, drawn with WebGL. No network, no libraries.
   How it fits together: docs/HOW-IT-WORKS.md. The numbers are tuned by eye; change one at a time.

     const av = new Avatar(canvas);
     await av.load(pack);                       // {manifest, files}: see pipeline/web_pack.py
     await av.say("Well done!", sound);         // sound: data URL, address, ArrayBuffer, a line {opus, sound} (Opus where the device plays it), or nothing (then the mouth keeps a rhythm)
     av.card = "question 2";                    // something new beside the avatar: it glances there
     av.listening = av.thinking = av.hearing = true/false;
     av.show("laugh");                          // a look, for a moment: joy laugh surprised wink kiss concerned tender proud; av.show("joy", Infinity) stays until av.show(null)
     av.wear = new Set(["glasses"]);  await av.setScene(url or null);
     av.stop();  av.sleep();  av.wake();                                                                                          */
"use strict";
const rnd = Math.random, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- what a line calls for on the face, from its words ---------- */
const WORDS = {  // add the words of your own lines here
  pity: ["that's okay", "never mind", "no pasa nada", "没关系", "لا بأس", "कोई बात नहीं"],
  hitch: ["didn't hear", "didn't catch", "could not", "no he oído", "no le entendí", "no te entendí", "没听", "没有听", "لم أسمع", "समझ नहीं आई", "सुनाई नहीं दिया"],
  sad: ["sorry", "not feeling well", "emergency", "siento", "对不起", "难过", "يؤسفني", "عذر", "آسف", "दुख", "माफ़ कीजिए"],
  laugh: ["haha", "ha ha", "hahaha", "hihi", "jaja", "kkk", "rsrs", "哈哈", "ههه", "हाहा", "हा हा", "হাহা", "হা হা"],
  kiss: ["big kiss", "kisses", "gros bisou", "bisous", "un beso", "besos", "beijo", "亲亲", "قبلة", "चुम्मा", "চুমু"],
  surprised: ["wow", "what a surprise", "unbelievable", "waouh", "ouah", "quelle surprise", "qué sorpresa", "guau", "uau", "que surpresa", "哇", "真没想到", "يا للمفاجأة", "अरे वाह", "আরে বাহ"],
  happy: ["well done", "wonderful", "great", "excellent", "thank you!", "muy bien", "maravilloso", "真好", "太好了", "أحسنت", "رائع", "बहुत बढ़िया"],
};
/** A greeting at the start of a line: the head bows lightly as it is said. */
const HELLO = /^\s*(hello|hi|hey|good (morning|afternoon|evening)|bonjour|bonsoir|salut|hola|buenos días|buenas|olá|ola|oi|bom dia|boa tarde|boa noite|你好|您好|नमस्ते|नमस्कार|مرحب|السلام عليكم|أهلا|নমস্কার|হ্যালো|আসসালামু)(?![a-zÀ-ɏ])/i;
/** Head gestures: a slight nod yes, a slight shake no, a light bow. */
/** Looking somewhere on request: [yaw, pitch] the head follows with, and the eye pictures. Left and right as seen by the viewer. */
const GAZE = { left: [-3, 0.3, "gazeLeft"], right: [3, 0.3, "glance"], up: [0, -2.2, "gazeUp"], down: [0, 2.8, "gazeDown"] };
const GESTURES = { yes: 1150, no: 1700, bow: 1500 };
function moodOf(line) {
  const t = (line || "").trim().toLowerCase(), has = k => WORDS[k].some(w => t.includes(w)), word = k => WORDS[k].some(w => /[^\x00-\u024f]/.test(w) ? t.includes(w) : (" " + t.replace(/[^a-z\u00c0-\u024f]+/g, " ") + " ").includes(" " + w + " "));
  if (!t) return "neutral";
  if (WORDS.pity.includes(t.replace(/[.。।]+$/, ""))) return "pity";
  return has("hitch") ? "hitch" : has("sad") ? "sad" : /[?？؟]$/.test(t) ? "asking" : ["laugh", "kiss", "surprised"].find(word) || (has("happy") ? "happy" : "neutral");
}
/** The last question in a line, [first letter, question mark]; null: it asks nothing. */
function questionIn(line) {
  const ends = i => "。！？؟।".includes(line[i]) || (".!?".includes(line[i]) && (i === line.length - 1 || /\s/.test(line[i + 1])));
  let q = -1; for (let i = line.length - 1; i >= 0; i--) if ("?？؟".includes(line[i]) && ends(i)) { q = i; break; }
  if (q < 0) return null;
  let s = q - 1; while (s >= 0 && !ends(s)) s--;
  return [s + 1, q];
}

/* ---------- mouth ---------- */
class Mouth {
  static MAX = 0.52;             // how much of the widest mouth is ever used: more looks like shouting
  open = 0; last = -1; s0 = 0; len = 0; peak = 0;
  update(now, speaking, level) {
    const dt = this.last < 0 ? 16 : clamp(now - this.last, 0, 100); this.last = now; let to = 0;
    if (level >= 0) to = clamp((level - 0.04) / (0.45 - 0.04), 0, 1);
    else if (speaking) {         // no sound to follow: about five syllables a second, with the odd breath
      if (now - this.s0 >= this.len) { this.s0 = now; this.len = 130 + rnd() * 110; this.peak = rnd() < 0.14 ? 0 : 0.35 + rnd() * 0.65; }
      to = this.peak * Math.sin(Math.PI * (now - this.s0) / this.len);
    }
    to *= Mouth.MAX; this.open += (to - this.open) * (1 - Math.exp(-dt / (to > this.open ? 60 : 120)));
    if (this.open < 0.004) this.open = 0; return this.open;
  }
}
/** Loudness every 20 ms, the loud syllables at 0.5 whatever the recording level. */
function envelope(buf) {
  const d = buf.getChannelData(0), n = Math.max(1, Math.round(buf.sampleRate * 0.02)), o = new Float32Array(Math.ceil(d.length / n));
  for (let w = 0; w < o.length; w++) { let s = 0, c = 0; for (let i = w * n; i < Math.min(d.length, w * n + n); i++) { s += d[i] * d[i]; c++; } o[w] = c ? Math.sqrt(s / c) : 0; }
  const so = [...o].sort((a, b) => a - b), loud = so[Math.min(so.length - 1, Math.floor(so.length * 0.95))] || 0;
  if (loud > 1e-4) for (let i = 0; i < o.length; i++) o[i] = Math.min(1, o[i] / loud * 0.5);
  return o;
}

/* ---------- micro-expressions (packs with manifest.micro, from 2026-12-10): small and quick, the way faces move between the big looks ---------- */
const ROUND = /[ouwóòôõöúùûüу]/i, WIDE = /[ieyéèêëíìîïæ]/i, SHUT = /[bmp]/i, LATIN = /[a-zà-ÿ]/i;
/** The mean frequency every 20 ms (Hz): low for oo / o, higher for ee / i, highest for s / f. */
function brightness(buf) {
  const d = buf.getChannelData(0), n = Math.max(1, Math.round(buf.sampleRate * 0.02)), o = new Float32Array(Math.ceil(d.length / n));
  for (let w = 0; w < o.length; w++) { let e = 0, f = 0; for (let i = Math.max(1, w * n); i < Math.min(d.length, w * n + n); i++) { e += d[i] * d[i]; const q = d[i] - d[i - 1]; f += q * q; } o[w] = e > 1e-7 ? buf.sampleRate / (2 * Math.PI) * Math.sqrt(f / e) : 0; }
  return o;
}
class Micro {
  wide = 0; round = 0; press = 0; smirk = 0; side = 1; squint = 0; open = 0; furrow = 0; flash = 0; oneLeft = false; oneWas = 0;
  yaw = 0; pitch = 0; roll = 0; last = -1; beat = -1e12; loud = 0; nextSmirk = -1; smirkTo = 0; pressTo = 0; spoke = false; endAt = -1e12; endSide = 1; cardAt = -1e12; seen = null;
  /** s: what the rest of the face is doing now. */
  update(now, s) {
    const dt = this.last < 0 ? 16 : clamp(now - this.last, 0, 100); this.last = now; const ease = (v, to, ms) => v + (to - v) * (1 - Math.exp(-dt / ms));
    const quiet = s.asleep || s.laughing, talk = s.speaking && s.open > 0.02 && !quiet;
    // the mouth's shape as it speaks: from the sound when there is one, from the letters when not
    let w = 0, r = 0, p = 0;
    if (talk) {
      if (s.hz > 0) { w = clamp((s.hz - 900) / 700, 0, 1); r = clamp((750 - s.hz) / 350, 0, 1) * clamp(s.level * 2.5, 0, 1); }
      if (s.letter) { if (ROUND.test(s.letter)) r = Math.max(r, s.hz > 0 ? 0.6 : 1); else if (WIDE.test(s.letter)) w = Math.max(w, s.hz > 0 ? 0.5 : 0.8); else if (SHUT.test(s.letter) && s.open < 0.12) p = 1; }
    }
    if (r >= w) w = 0; else r = 0;                                                  // one shape at a time
    this.wide = this.round = 0;      // not by themselves: laid half-seen over the talking mouth they show two mouths (a faded upper lip). On request only (show)
    // stressed syllables: the brows flick up, the head dips a degree, the eyes open a touch
    if (s.speaking && s.level >= 0) { if (s.level > 0.42 && this.loud <= 0.42 && now - this.beat > 1100 && rnd() < 0.7) this.beat = now; this.loud = s.level; } else this.loud = 0;
    const b = now - this.beat, bump = b < 0 || b > 420 ? 0 : Math.sin(Math.PI * b / 420);
    this.flash = ease(this.flash, bump * 0.4, 40);
    // the end of a sentence: lips pressed for a moment, a small tilt and nod
    if (this.spoke && !s.speaking) { this.endAt = now; this.endSide = rnd() < 0.5 ? -1 : 1; this.pressTo = now + 380 + rnd() * 260; }
    this.spoke = s.speaking;
    const e = now - this.endAt, tail = e < 0 || e > 1500 ? 0 : Math.sin(Math.PI * Math.min(1, e / 1500)) ** 1.5;
    this.press = 0;      // the same: on request only
    // a half smile now and then: when the line is glad, or while it listens
    this.smirk = ease(this.smirk, now < this.smirkTo && !s.sad && !quiet ? 1 : 0, 60);
    // eyes: narrower with a real smile and while thinking or listening hard; wider at something new, or on a stressed word
    if (s.card !== this.seen) { this.seen = s.card; if (s.card != null) this.cardAt = now; }
    const c = now - this.cardAt, fresh = c < 0 || c > 700 ? 0 : Math.sin(Math.PI * c / 700);
    this.squint = ease(this.squint, s.asleep ? 0 : Math.max(s.thinking && !s.speaking ? 0.45 : 0, s.hearing ? 0.3 : 0, s.puzzled ? 0.5 : 0), 140);      // not with joy: its pictures have their own smiling eyes, a squint over them shows two pairs
    this.open = ease(this.open, s.asleep || s.sad ? 0 : Math.max(fresh * 0.55, bump * 0.3), 60);
    this.furrow = ease(this.furrow, s.asleep ? 0 : Math.max(s.puzzled ? 0.9 : 0, s.thinking && !s.speaking ? 0.55 : 0, s.sad ? 0.35 : 0, s.asking && s.speaking ? 0.2 : 0, s.hearing ? 0.15 : 0), 200);
    if (s.one > 0.05 && this.oneWas <= 0.05) this.oneLeft = !s.puzzled && rnd() < 0.5; this.oneWas = s.one;
    // the head: never still, never much
    const drift = s.listening && !s.speaking ? 1 : 0.4, t = now / 1000;
    this.yaw = drift * 0.5 * Math.sin(t * 0.37 + 1.1); this.pitch = bump * 1.1 + tail * 1.2 + drift * 0.4 * Math.sin(t * 0.29); this.roll = tail * 1.6 * this.endSide + drift * 0.6 * Math.sin(t * 0.23 + 2);
    if (s.asleep) this.yaw = this.pitch = this.roll = 0;
    for (const k in this.force) { const [to, a, from] = this.force[k]; if (now > to) { delete this.force[k]; continue; } const v = a * Math.sin(Math.PI * clamp((now - from) / Math.min(260, (to - from) / 2), 0, 1) / 2) * Math.min(1, (to - now) / 200);
      if (k === "smirkLeft" || k === "smirkRight") { this.side = k === "smirkLeft" ? -1 : 1; this.smirk = Math.max(this.smirk, v); } else if (k === "tilt") this.roll += 3 * v * this.endSide; else if (k === "nod") this.pitch += 2.5 * v; else this[k] = Math.max(this[k], v); }
  }
  force = {};
  /** One micro-expression on request, for [ms]: wide round press smirkLeft smirkRight squint open furrow flash nod tilt. */
  show(name, ms, amount, now) { if (!Micro.NAMES.includes(name)) return false; this.force[name] = [now + ms, clamp(amount, 0, 1), now]; return true; }
  static NAMES = ["wide", "round", "press", "smirkLeft", "smirkRight", "squint", "open", "furrow", "flash", "nod", "tilt"];
}

/* ---------- eyes: 0 open, 1 half shut, 2 shut ---------- */
class Blink {
  next = -1;
  now(t) { if (this.next > t && rnd() < 0.5) this.next = t; }                  // people often blink as they look back at somebody
  eyes(t) {
    if (this.next < 0) this.next = t + 1500 + rnd() * 2500;
    const d = t - this.next; if (d < 0) return 0; if (d < 60) return 1; if (d < 140) return 2; if (d < 200) return 1;
    this.next = t + (rnd() < 0.12 ? 250 : 2500 + rnd() * 3500); return 0;
  }
}

/* ---------- brows, smile, sorry ---------- */
class Expression {
  up = 0; sorry = 0; one = 0; smile = 0; last = -1; mood = "neutral"; until = 0; tender = -1e12; next = -1; end = 0; size = 0; single = false;
  pause(s) { return s ? 1100 + rnd() * 2300 : 6000 + rnd() * 7000; }
  update(now, speaking, listening, line, startled, asleep, puzzled) {
    const dt = this.last < 0 ? 16 : clamp(now - this.last, 0, 100); this.last = now;
    if (speaking) {
      if (line === "sad") this.tender = now + 10000; else if (line === "asking") this.tender = now;
      this.mood = line === "happy" && now < this.tender ? "neutral" : line;    // no smile right after bad news
      this.until = now + (this.mood === "sad" ? 4000 : 1800);
    } else if (now > this.until) this.mood = "neutral";
    if (this.next < 0) this.next = now + this.pause(speaking);
    if (speaking) this.next = Math.min(this.next, now + 3400);
    if (now >= this.next) { this.end = now + 300 + rnd() * 450; this.size = speaking ? 0.35 + rnd() * 0.4 : 0.2 + rnd() * 0.2; this.single = rnd() < 0.25; this.next = this.end + this.pause(speaking); }
    const m = this.mood, sad = asleep || startled || puzzled ? 0 : m === "sad" ? 1 : m === "hitch" ? 0.4 : m === "pity" ? 0.55 : m === "neutral" && now < this.tender ? 0.4 : 0;
    const lift = !asleep && now < this.end && !sad ? this.size : 0;
    const rest = startled ? 0.8 : m === "asking" ? 0.55 : listening && !speaking && !sad ? 0.4 : m === "happy" ? 0.25 : 0;
    const k = 1 - Math.exp(-dt / 110);
    this.up += ((puzzled ? 0 : this.single ? rest : Math.max(rest, lift)) - this.up) * k;
    this.one += ((puzzled ? 0.9 : this.single && !rest ? Math.min(1, lift * 1.4) : 0) - this.one) * k;
    this.sorry += (sad - this.sorry) * (1 - Math.exp(-dt / 220)); this.smile += ((m === "happy" ? 1 : 0) - this.smile) * (1 - Math.exp(-dt / 250));
  }
}

/* ---------- whole looks, for a moment: what the line calls for, or show() ---------- */
const LOOKS = {  // pic: the pictures in the pack; most: how much of them; ms: how long by itself; head: yaw, pitch, roll; soft: how slowly it comes
  joy: { pic: "joy", most: 1, ms: 3000, head: [0, -1, 2], soft: 200 }, laugh: { pic: "laugh", most: 1, ms: 2500, head: [0, -3.5, 2], soft: 130 }, surprised: { pic: "surprised", most: 1, ms: 1600, head: [0, -3, 0], soft: 80 },
  wink: { pic: "wink", most: 1, ms: 550, head: [2, 1.5, 4], soft: 45 }, kiss: { pic: "kiss", most: 1, ms: 1100, head: [0, 2.5, 3], soft: 130 }, concerned: { pic: "concerned", most: 1, ms: 3000, head: [0, 2.5, -3], soft: 200 },
  tender: { pic: "tender", most: 1, ms: 3500, head: [0, 1.5, 3], soft: 350, alt: ["joy", 0.5] }, proud: { pic: "joy", most: 1, ms: 3000, head: [0, -4.5, 0], soft: 300 },
};
class Looks {
  v = {}; name = null; until = 0; last = -1; said = null; from = 0; head = null; busy = false;
  show(name, ms, now) { this.name = name && Object.hasOwn(LOOKS, name) ? name : null; this.from = now; this.until = now + (ms ?? (this.name ? LOOKS[this.name].ms : 0)); }
  /** [line]: a new line as it begins, with its mood. Laughing and kissing come for a moment; then it goes on speaking. */
  update(now, speaking, line, mood, tender, asleep, have) {
    const dt = this.last < 0 ? 16 : clamp(now - this.last, 0, 100); this.last = now;
    if (!speaking) this.said = null; else if (line !== this.said) { this.said = line; if (!tender && ["laugh", "kiss", ...(this.bent ? [] : ["surprised"])].includes(mood) && !(this.name && this.until === Infinity)) this.show(mood, undefined, now); }
    if (this.name && (now > this.until || asleep)) this.name = null;
    const l = this.name && LOOKS[this.name], on = l && (have[l.pic] ? l : l.alt && have[l.alt[0]] ? {...l, pic: l.alt[0], most: l.alt[1]} : null);            // alt: an older pack without its own pictures
    this.head = on ? on.head : null;
    for (const k in have) { const to = on && on.pic === k ? on.most : mood === "happy" && speaking && !this.bent && !tender && !on && k === "joy" ? 1 : 0, v = this.v[k] || 0; this.v[k] = v + (to - v) * (1 - Math.exp(-dt / (to > v && on ? on.soft : k === "wink" ? 60 : 220))); if (this.v[k] < 0.004) this.v[k] = 0; }
    this.busy = Object.keys(this.v).some(k => k !== "joy" && this.v[k] > 0.15);            // a blink would show the resting brows
  }
  /** [how far the mouth is open, how high the shoulders are], 0..1: ha-ha-ha, each a little smaller and slower, a breath, and once more, shorter. */
  ha(now) {
    const t = Math.max(0, now - this.from) % 2600, second = t > 1500, u = second ? t - 1500 : t, n = second ? 3 : 5; let at = 0, i = 0, len = 190;
    while (i < n && u >= at + len) { at += len; i++; len = 190 + 14 * i; }
    if (i >= n) { const b = clamp((u - at) / 260, 0, 1); return [0.42 + 0.2 * Math.sin(Math.PI * b), 0.25 * b]; }            // breathes in
    const x = (u - at) / len, h = x < 0.35 ? 0.5 - 0.5 * Math.cos(Math.PI * x / 0.35) : 0.5 + 0.5 * Math.cos(Math.PI * (x - 0.35) / 0.65), big = (second ? 0.8 : 1) * (1 - 0.09 * i); return [0.42 + 0.58 * h * big, h * big];
  }
  get all() { return Math.min(1, Object.values(this.v).reduce((a, b) => a + b, 0)); }
}

/* ---------- asleep when nothing happens ---------- */
class Sleep {
  lids = 0; nod = 0; dozing = false; startled = false; since = -1; lastAsleep = -1e12; resting = -1; woke = -1e12; last = -1;
  update(now, active, after) {
    const dt = this.last < 0 ? 16 : clamp(now - this.last, 0, 100);
    if (this.last >= 0 && now - this.last > 5000) { this.resting = now; this.since = -1; }   // the page was hidden
    this.last = now; if (this.resting === -1) this.resting = now;
    if (active) { if (this.dozing || this.lids > 0.2) this.woke = now; this.resting = now; this.since = -1; }
    else if (this.since < 0 && now - this.resting >= after) this.since = now;
    const t = this.since < 0 ? -1 : now - this.since; this.dozing = t >= 0; if (this.dozing) this.lastAsleep = now;
    this.lids = this.dozing ? (t < 80 ? 0.5 : 1) : now - this.lastAsleep < 80 ? 0.5 : 0;     // as in a blink: fading looked wrong
    const to = this.dozing ? 0.9 - 0.1 * Math.cos(2 * Math.PI * t / 5600) : 0, quick = active || now - this.woke < 700; this.startled = now - this.woke < 700;
    this.nod += (to - this.nod) * (1 - Math.exp(-dt / (quick ? 70 : 600))); if (this.nod < 0.004) this.nod = 0;
  }
}

/* ---------- where it looks, and how it holds its head. Degrees, as you see it: yaw right, pitch down, roll clockwise ---------- */
class Head {
  static NOD = 560; static LETTER = 62;
  yaw = 0; pitch = 0; roll = 0; glance = 0; ponder = 0; puzzled = false; lookedBack = false;
  v = { yaw: 0, pitch: 0, roll: 0 }; last = -1; saying = null; mood = "neutral"; from = -1e12; askFrom = -1e12; askTo = -1e12; shakes = false; tender = -1e12; spoke = -1e12; side = 1;
  gaze = null; gazeTo = -1e12; gz = 0; gest = null; gFrom = -1e12; bowing = 0; sway = 0; wander = 0; w = [0, 0, 0]; nextNod = -1; seen = null; due = Infinity; end = -1e12; thinkFrom = -1; step = -1e12;
  shake(t, period, size) { return t < 0 || t > 2 * period ? 0 : size * (1 - 0.25 * t / period) * Math.sin(2 * Math.PI * t / period); }
  nod(t, times) { if (t < 0 || t > times * Head.NOD) return 0; const s = Math.sin(Math.PI * t / Head.NOD); return s * s; }
  gesture(name, now) { this.gest = Object.hasOwn(GESTURES, name) ? name : null; this.gFrom = now; }
  /** [yaw, pitch, roll] of the gesture at t ms; null: none. A bow goes down quickly, stays a moment, comes up slowly. */
  gestured(now) {
    const t = now - this.gFrom, g = this.gest; this.bowing = this.sway = 0; if (!g || t > GESTURES[g]) { this.gest = null; return null; }
    if (g === "yes") return [0, 0.6 + this.nod(t, 2) * 4.5, 0];
    if (g === "no") { const T = GESTURES.no, v = Math.sin(Math.PI * t / T) ** 1.5 * Math.sin(2 * Math.PI * t / 820); this.sway = v; return [v * 2.2, 0.8, v * -0.5]; }   // swells in and out: two easy turns each way, the head moving more than the face turns
    const e = t < 420 ? Math.sin(Math.PI / 2 * t / 420) : t < 700 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (t - 700) / 800);
    this.bowing = e; return [0, e * 2.5, 0];                               // the head barely tips: the body leans in and down, so the face is never squashed
  }
  update(now, speaking, listening, line, card, thinking, hearing, asleep, look) {
    const dt = this.last < 0 ? 0.016 : clamp(now - this.last, 0, 100) / 1000; this.last = now;
    if (speaking && line && (line !== this.saying || now - this.spoke > 1500)) {
      this.saying = line; if (HELLO.test(line) && !(this.gest === "bow" && now - this.gFrom < GESTURES.bow)) this.gesture("bow", now); this.mood = moodOf(line); this.from = now; this.side = rnd() < 0.5 ? 1 : -1; const q = questionIn(line);
      if (q && this.mood === "neutral") this.mood = "asking";
      if (q) { this.askFrom = now + q[0] * Head.LETTER; this.askTo = q[1] >= line.trimEnd().length - 1 ? Infinity : now + q[1] * Head.LETTER + 400; }
      this.shakes = !/emergency|911|112/.test(line.toLowerCase());                // shaking the head over "call 911" would say no
      if (this.mood === "sad") this.tender = now + 10000; else if (this.mood === "asking") this.tender = -1e12; else if (this.mood === "happy" && now < this.tender) this.mood = "neutral";
    }
    if (speaking) this.spoke = now;
    const silent = now - this.spoke;
    if (this.mood === "asking" && !speaking) {
      const early = this.spoke - this.from < 0.6 * (this.saying || "").length * Head.LETTER;   // stopped before it had asked, or answered
      if ((early && silent > 400) || (silent > 150 && card !== this.seen)) this.mood = "neutral";
      else if (!early && silent > 150) { this.askFrom = Math.min(this.askFrom, now); this.askTo = Infinity; }
    }
    const g = now - this.from, m0 = this.mood;
    if (asleep || m0 === "neutral" || (m0 === "asking" && silent > 6000) || (m0 === "sad" && silent > 2500) || (m0 === "pity" && g > 3000 && silent > 800) || (m0 === "hitch" && g > 3400) || (m0 === "happy" && g > 2 * Head.NOD)) this.mood = "neutral";
    const m = this.mood, asking = m === "asking" && now >= this.askFrom, thinks = thinking && !speaking && m !== "sad" && m !== "pity"; this.puzzled = m === "hitch" && g < 1600;
    const spread = () => rnd() * 2 - 1;
    if (now >= this.wander) { const k = speaking ? 1 : 0.45; this.w = [k * 2.8 * spread(), k * 1.5 * spread(), k * 1.7 * spread()]; this.wander = now + (speaking ? 700 + rnd() * 1500 : 3500 + rnd() * 5500); }   // never quite still
    if (speaking) this.wander = Math.min(this.wander, now + 2200);
    let to = this.w, speed = speaking ? 6 : 3; const hold = (y, p, r, s) => { to = [y + this.w[0] * 0.3, p + this.w[1] * 0.3, r + this.w[2] * 0.3]; speed = s; };
    if (card !== this.seen) { this.seen = card; this.due = card == null ? Infinity : now + 250; if (card == null) this.end = Math.min(this.end, now); }
    const grave = m === "sad" || m === "pity", may = card != null && !asleep && !(asking && now < this.askTo) && !grave && !thinks && !hearing && m !== "hitch" && m !== "happy";
    if (now >= this.due) { if (!may) { if (grave || hearing || now - this.due > 4000) this.due = Infinity; } else { this.end = now + 900 + rnd() * 500; this.due = Infinity; } }
    const looking = may && now < this.end;
    if (speaking && may && !looking && !listening && this.due === Infinity) this.due = now + 2000 + rnd() * 2200;      // looks again now and then while it reads out
    if (!speaking && this.due !== Infinity && this.due - now > 250) this.due = Infinity;
    if (!thinks) this.thinkFrom = -1; else if (this.thinkFrom < 0) this.thinkFrom = now;
    const musing = thinks && (now - this.thinkFrom) % 3600 < 2000, pondering = !asleep && !looking && (this.puzzled || musing); this.lookedBack = false;
    const gazing = !asleep && this.gaze && now < this.gazeTo; if (this.gaze && !gazing && this.gz === 0) this.gaze = null;
    if (asleep) { this.glance = this.ponder = this.gz = 0; }
    else if (now - this.step >= 40) {                                             // eyes go in steps; two pictures of them are never blended
      const a = this.glance, b = this.ponder, c = this.gz;
      if (gazing || this.gz > 0) { if (this.glance > 0) this.glance--; else if (this.ponder > 0) this.ponder--; else if (gazing && this.gz < 2) this.gz++; else if (!gazing) this.gz--; }      // asked to look somewhere: nothing else moves the eyes
      else if (looking && this.ponder > 0) this.ponder--; else if (looking && this.glance < 2) this.glance++;
      else if (!looking && this.glance > 0) { this.lookedBack = this.glance === 2; this.glance--; }
      else if (pondering && this.ponder < 2) this.ponder++; else if (!pondering && this.ponder > 0) this.ponder--;
      if (a !== this.glance || b !== this.ponder || c !== this.gz) this.step = now;
    }
    const ges = asleep ? null : this.gestured(now);
    if (asleep) { to = [0, 0, 0]; speed = 8; }
    else if (ges) hold(ges[0], ges[1], ges[2], 26);
    else if (gazing) { const d = GAZE[this.gaze]; hold(d[0], d[1], 0, 7); }      // the head follows the eyes only a little, so the face keeps its shape
    else if (look) hold(look[0], look[1], look[2], 9);
    else if (looking) hold(7, 1.2, 1, 11);
    else if (asking) hold(-1.5 * this.side, -0.8, 5.5 * this.side, 8);
    else if (m === "sad") hold(this.shakes ? this.shake(g, 1500, 4.5) : 0, 3.5, 1.5, 11);
    else if (m === "pity") hold(this.shake(g, 1150, 5.5), 4.5, -2, 12);
    else if (this.puzzled) hold(-5, -2, -5.5, 9);
    else if (m === "hitch") hold(2, 1, 4, 7);
    else if (m === "happy") hold(0, this.nod(g, 2) * 7, 1.5, 16);
    else if (thinks) musing ? hold(-5, -3, -2.5, 6) : hold(-1, 0.5, 2.5, 6);
    else if (listening && !speaking) {
      if (this.nextNod < 0 || now - this.nextNod > Head.NOD) this.nextNod = now + 3500 + rnd() * 4500;
      hold(1, 0.8 + this.nod(now - this.nextNod, 1) * 5, 3, now >= this.nextNod - 100 ? 14 : 6);
    }
    if (!listening || speaking) this.nextNod = -1;
    const e = Math.exp(-speed * dt);                                              // a critically damped spring each: no jerk, no overshoot
    ["yaw", "pitch", "roll"].forEach((k, i) => { const j = this[k] - to[i], q = (this.v[k] + speed * j) * dt; this[k] = to[i] + (j + q) * e; this.v[k] = (this.v[k] - speed * q) * e; });
  }
}

/* The living face: expressions by bending the finished picture, not by laying another picture over it.
   Whatever the player draws (at rest, talking, smiling, any outfit) is bent in the last step by a small net of "muscles" and two real eyelids,
   so there is never a second mouth or brow shining through, every degree in between exists, and movements add up.
   An avatar needs only its 203 face points (manifest.face, about 2 KB). Units: E = the distance between the eyes. x to the viewer's right, y down. */
const LF = (() => {
  const mean = (P, ...i) => { let x = 0, y = 0; for (const k of i) { x += P[k][0]; y += P[k][1]; } return [x / i.length, y / i.length]; };
  const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
  const FW = 72, FH = 88;                        // the net

  /* what each movement pulls on: [handle, x, y] in hundredths of E. L and R as the viewer sees them; X: outwards on both sides */
  const PULL = {
    browInL: [["bIL", 0, -7], ["bML", 0, -2]], browInR: [["bIR", 0, -7], ["bMR", 0, -2]],
    browOutL: [["bOL", 0, -6], ["bML", 0, -6.5], ["bIL", 0, -1.5]], browOutR: [["bOR", 0, -6], ["bMR", 0, -6.5], ["bIR", 0, -1.5]],
    knit: [["bIL", 4.5, 2.6], ["bIR", -4.5, 2.6], ["bML", 1.5, 1.4], ["bMR", -1.5, 1.4]],
    cornerL: [["cL", -3.2, -5], ["kL", -.6, -2.4]], cornerR: [["cR", 3.2, -5], ["kR", .6, -2.4]],      // up and out: the smile muscle
    dropL: [["cL", -.6, 4.6]], dropR: [["cR", .6, 4.6]],                                             // corners down
    stretch: [["cL", -4, .3], ["cR", 4, .3]],
    purse: [["cL", 5.2, 0], ["cR", -5.2, 0], ["uC", 0, -1.2], ["lC", 0, 1.4]],                         // corners in, lips fuller
    pout: [["lC", 0, -1.6], ["lE", 0, 3.4], ["cL", 1.6, 2.4], ["cR", -1.6, 2.4], ["ch", 0, -3.2]],      // lower lip fuller and up, chin up
    press: [["uC", 0, 2.4], ["uL", 0, 2], ["uR", 0, 2], ["lE", 0, -3.4], ["cL", -1, .4], ["cR", 1, .4]],
    sneerL: [["uL", -.6, -3.8], ["nL", -.5, -3.6], ["kL", 0, -2], ["cL", -.8, -1.6]], sneerR: [["uR", .6, -3.8], ["nR", .5, -3.6], ["kR", 0, -2], ["cR", .8, -1.6]],
    chin: [["ch", 0, -4], ["lE", 0, -1.6]], jaw: [["ch", 5, 0], ["lC", 3, 0], ["cL", 1.2, 0], ["cR", 1.2, 0], ["uC", .8, 0]],
    cheekL: [["kL", 0, -3]], cheekR: [["kR", 0, -3]],
  };
  /* light and dark that come with them: [handle, amount] */
  const SHADE = { knit: [["fL", -.16], ["fR", -.16], ["fC", .05]], pout: [["un", -.12]], chin: [["un", -.08]] };      // no shadow beside the nose: on pale skin it reads as a grey patch
  const EYES = ["lidL", "lidR", "lowL", "lowR", "gx", "gy"];      // lid: how far the upper lid comes down (1 shut, below 0 wider); low: how far the lower comes up; gx, gy: where the eyes go (1: as far as is still natural)
  const CH = [...Object.keys(PULL), ...EYES];

  class Net {
    constructor(P) {
      const eL = mean(P, ...range(0, 24)), eR = mean(P, ...range(24, 48)), E = this.E = Math.hypot(eR[0] - eL[0], eR[1] - eL[1]), dn = (p, y, x = 0) => [p[0] + x * E, p[1] + y * E];
      const lipU = mean(P, 57), lipL = mean(P, 75), line = mean(P, 57, 75), cL = P[48], cR = P[66];
      const H = this.H = {                       // where, and how far it reaches: [x, y], sideways, up, down
        bIL: [mean(P, 153, 154, 155, 156), .19, .34, .17], bML: [mean(P, 149, 151, 159, 161), .2, .34, .16], bOL: [mean(P, 146, 147, 163, 164), .19, .3, .17],
        bIR: [mean(P, 165, 166, 167, 184), .19, .34, .17], bMR: [mean(P, 169, 171, 179, 181), .2, .34, .16], bOR: [mean(P, 173, 174, 176, 175), .19, .3, .17],
        cL: [cL, .2, .24, .24], cR: [cR, .2, .24, .24], uL: [mean(P, 52, 53), .17, .15, .1], uR: [mean(P, 61, 62), .17, .15, .1], uC: [lipU, .2, .14, .1],
        lC: [mean(P, 75, 57, 75), .3, .1, .14], lE: [lipL, .28, .1, .2], ch: [dn(lipL, .24), .36, .2, .26], nL: [P[188], .13, .16, .13], nR: [P[193], .13, .16, .13],
        kL: [[(P[19][0] + cL[0]) / 2 - .06 * E, P[19][1] * .5 + cL[1] * .5], .28, .26, .26], kR: [[(P[42][0] + cR[0]) / 2 + .06 * E, P[42][1] * .5 + cR[1] * .5], .28, .26, .26],
        fL: [[P[155][0] + .07 * E, P[155][1] - .02 * E], .035, .12, .1], fR: [[P[165][0] - .07 * E, P[165][1] - .02 * E], .035, .12, .1], fC: [mean(P, 155, 165), .06, .14, .1],
        un: [dn(lipL, .055), .2, .035, .05], sL: [[P[188][0] - .08 * E, P[188][1] + .1 * E], .05, .1, .14], sR: [[P[193][0] + .08 * E, P[193][1] + .1 * E], .05, .1, .14],
      };
      const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs) - .1 * E, x1 = Math.max(...xs) + .1 * E, y0 = Math.min(...ys) - .5 * E, y1 = Math.max(...ys) + .2 * E;
      this.box = [x0, y0, x1 - x0, y1 - y0]; this.W = {};
      const st = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
      for (const k in H) { const [c, rx, ru, rd] = H[k], w = new Float32Array(FW * FH);
        for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const x = x0 + (i + .5) / FW * (x1 - x0), y = y0 + (j + .5) / FH * (y1 - y0), a = (x - c[0]) / (rx * E), b = (y - c[1]) / ((y < c[1] ? ru : rd) * E), rim = st(i / 6) * st((FW - 1 - i) / 6) * st(j / 6) * st((FH - 1 - j) / 6); w[j * FW + i] = Math.exp(-(a * a + b * b)) * rim; }
        this.W[k] = w; }
      this.free = {};
      this.dx = new Float32Array(FW * FH); this.dy = new Float32Array(FW * FH); this.sh = new Float32Array(FW * FH); this.px = new Uint8Array(FW * FH * 4); this.range = 1;
      this.eyes = [this.eye(P, range(0, 13), [0, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12], 197, [145, 165]), this.eye(P, range(24, 37), [24, 47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36], 198, [165, 185])];
      // the brows move, the eyes under them do not: their pull fades out between brow and lid, and is smaller where that gap is narrow (else raised brows stretch the whole eye)
      this.eyes.forEach((o, n) => { const S = "LR"[n], len = Math.hypot(...o.ax), A = len * len, lid = u => Math.abs(u) < 1 ? -(1 - u * u) * (o.U[0] + o.U[1] * u + o.U[2] * u * u) : 0, gap = Math.max(.02 * E, (o.brow - lid(0)) * len);
        this.free["bI" + S] = this.free["bM" + S] = this.free["bO" + S] = Math.min(1, .65 * gap / (.09 * E));
        for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const x = x0 + (i + .5) / FW * (x1 - x0) - o.c[0], y = y0 + (j + .5) / FH * (y1 - y0) - o.c[1], u = (x * o.ax[0] + y * o.ax[1]) / A, v = (x * o.ax[1] - y * o.ax[0]) / A, m = Math.max(st((Math.abs(u) - 1.2) / .6), st((v - lid(u)) * len / gap));
          for (const k of ["bI", "bM", "bO"]) this.W[k + S][j * FW + i] *= m; } });
    }
    /** the opening of an eye: its corners, and each lid as (1 - u^2)(a + b u + c u^2) above and below the line between them */
    eye(P, up, low, iris, brow) {
      const a = P[up[0]], b = P[up[12]], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ax = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2], A = ax[0] ** 2 + ax[1] ** 2, loc = p => { const x = p[0] - c[0], y = p[1] - c[1]; return [(x * ax[0] + y * ax[1]) / A, (-x * ax[1] + y * ax[0]) / A]; };
      const fit = ids => { const M = [0, 1, 2].map(() => [0, 0, 0, 0]); for (const i of ids.slice(1, -1)) { const [u, v] = loc(P[i]), k = 1 - u * u, f = [k, k * u, k * u * u]; for (let r = 0; r < 3; r++) { for (let q = 0; q < 3; q++) M[r][q] += f[r] * f[q] + (r === q ? 1e-3 : 0); M[r][3] += f[r] * v; } }
        for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) if (r !== i) { const k = M[r][i] / M[i][i]; for (let q = i; q < 4; q++) M[r][q] -= k * M[i][q]; } return [0, 1, 2].map(i => M[i][3] / M[i][i]); };
      const U = fit(up), L = fit(low), br = Math.max(...range(brow[0], brow[1]).map(i => loc(P[i])[1]).filter(v => v < 0)); return { c, ax, U, L, iris: loc(P[iris]), brow: -br };
    }
    /** v: how much of each movement, 0..1 (more is allowed, but is no longer subtle) */
    bend(v) {
      const { dx, dy, sh, px, W, E } = this, n = dx.length; dx.fill(0); dy.fill(0); sh.fill(0);
      const pull = {}, dark = {}; for (const k in PULL) { const q = v[k] || 0; if (Math.abs(q) < .002) continue; for (const [h, x, y] of PULL[k]) { const o = pull[h] = pull[h] || [0, 0]; o[0] += q * x * E / 100; o[1] += q * y * E / 100 * (this.free[h] || 1); } for (const [h, s] of SHADE[k] || []) dark[h] = (dark[h] || 0) + q * s; }
      for (const h in pull) { const w = W[h], [x, y] = pull[h]; for (let i = 0; i < n; i++) { dx[i] += w[i] * x; dy[i] += w[i] * y; } }
      for (const h in dark) { const w = W[h], s = dark[h]; for (let i = 0; i < n; i++) sh[i] += w[i] * s; }
      let m = .5; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(dx[i]), Math.abs(dy[i])); this.range = m;
      for (let i = 0; i < n; i++) { px[4 * i] = 128.5 + dx[i] / m * 127; px[4 * i + 1] = 128.5 + dy[i] / m * 127; px[4 * i + 2] = 128.5 + Math.max(-1, Math.min(1, sh[i] * 2)) * 127; px[4 * i + 3] = 255; }
      return px;
    }
  }

  /* the last step of the drawing: which point of the finished face each pixel shows */
  const FS = `precision highp float; varying vec2 t; uniform sampler2D pic, net; uniform float alpha, side, live, reach; uniform mat4 tint; uniform vec4 rect, box, eyeA[2], eyeM[2], eyeI[2]; uniform vec3 eyeU[2], eyeL[2];
float sm(float v){ v = clamp(v, 0., 1.); return v * v * (3. - 2. * v); }
vec4 at(vec2 p){ return texture2D(pic, (p - rect.xy) / rect.zw); }
void main(){
  vec2 P = rect.xy + t * rect.zw, S = P; vec4 c; float shade = 0.; bool done = false;
  if (live > .5) {
    vec2 b = (P - box.xy) / box.zw;
    if (b.x > 0. && b.x < 1. && b.y > 0. && b.y < 1.) {
      vec3 f = (texture2D(net, b).rgb * 255. - 128.) / 127.; S = P - f.rg * reach; shade = f.b * .5;
      for (int i = 0; i < 2; i++) {
        vec2 ax = eyeA[i].zw, up = vec2(-ax.y, ax.x), r = S - eyeA[i].xy; float A = dot(ax, ax), u = dot(r, ax) / A, v = dot(r, up) / A;
        if (abs(u) >= 1. || abs(v) > 1.6) continue;
        float k = 1. - u * u; if (k < .004) continue; float top = k * (eyeU[i].x + eyeU[i].y * u + eyeU[i].z * u * u), low = k * (eyeL[i].x + eyeL[i].y * u + eyeL[i].z * u * u), h = max(low - top, .001); top += .05 * h; low -= .02 * h; h = low - top;
        float a = eyeM[i].x * h, l = eyeM[i].y * h, top2 = top + a, low2 = low - l, R = eyeI[i].z, soft = .7 / sqrt(A);
        // the skin: the upper lid with the crease above it, the lower with the skin below
        float vs = v < (top2 + low2) * .5 ? v - a * sm(1. - (top2 - v) / R) : v + l * sm(1. - (v - low2) / (R * .8));
        if (v < (top2 + low2) * .5) vs = min(vs, top); else vs = max(vs, low);
        // the eyeball behind them: the iris moves as one piece, the white gives way, the corners stay
        float g = eyeM[i].z, iu = eyeI[i].x + g, ir = .36, du = u - iu, w = du > 0. ? 1. - sm((du - ir) / max(1. - iu - ir, .05)) : 1. - sm((-du - ir) / max(1. + iu - ir, .05));
        float ue = u - g * w, ve = v - eyeM[i].w * w, k2 = max(1. - ue * ue, 0.), tE = k2 * (eyeU[i].x + eyeU[i].y * ue + eyeU[i].z * ue * ue), lE = k2 * (eyeL[i].x + eyeL[i].y * ue + eyeL[i].z * ue * ue), hE = max(lE - tE, .001);
        if (a < 0.) ve += -a * sm(1. - (v - top2) / (.75 * h));                  // wider: a little more of the iris shows at the top
        if (l < 0.) ve -= -l * sm(1. - (low2 - v) / (.6 * h));
        float past = sm((ve - lE + .16 * hE) / (.1 * hE)) * step(eyeM[i].w, -.004); ve = clamp(ve, tE + .07 * hE, lE - .1 * hE);
        float in2 = smoothstep(top2 - soft, top2 + soft, v) * (1. - smoothstep(low2 - soft, low2 + soft, v));
        vec4 skin = at(eyeA[i].xy + u * ax + vs * up), ball = at(eyeA[i].xy + ue * ax + ve * up);
        if (past > 0.) { float x = eyeI[i].x, y1 = mix(tE, lE, .72); vec4 wl = at(eyeA[i].xy + max(x - ir - .1, -.8) * ax + y1 * up), wr = at(eyeA[i].xy + min(x + ir + .1, .8) * ax + y1 * up); ball = mix(ball, mix(wl, wr, clamp((u - iu) / ir * .5 + .5, 0., 1.)), past * w); }      // looking up: the white below the iris, from beside it
        ball.rgb *= 1. - .3 * clamp(eyeM[i].x * 2.5, 0., 1.) * exp(-max(v - top2, 0.) / (.14 * h));
        float still = step(abs(eyeM[i].x) + abs(eyeM[i].y) + abs(eyeM[i].z) + abs(eyeM[i].w), .002);
        c = mix(mix(skin, ball, in2), at(S), still); done = true;
      }
    }
  }
  if (!done) c = at(S);
  float f = side > 0. ? smoothstep(0., side, t.x) * smoothstep(0., side, 1. - t.x) : 1.; gl_FragColor = vec4((tint * c).rgb * (1. + shade), c.a) * alpha * f;
}`;
  return { Net, FS, CH, PULL, FW, FH };
})();

/* ---------- acting: which small expression, when, how much, and how it gets there ---------- */
/* An expression moves some PARTS of the face (eyes, brows, mouth, head). A new one takes over only the parts it uses and goes there straight from where
   the face is now, never back to rest first. Every part has its own speed and its own delay: the eyes lead, the brows follow, the mouth comes last and lingers. */
const both = (k, a, b = a) => ({ [k + "L"]: a, [k + "R"]: b });
/* The values are the strongest degree (1). head: [yaw, pitch, roll, lean] in degrees; pitch below 0 lifts the chin. s: what it says */
const EXPRESSIONS = {
  // eyes
  glanceLeft: { eyes: { gx: -.8 } }, glanceRight: { eyes: { gx: .8 } }, glanceDown: { eyes: { gy: .8 } }, glanceUp: { eyes: { gy: -.55 }, brows: { ...both("browOut", .3) } },
  glanceUpLeft: { eyes: { gx: -.6, gy: -.45 }, brows: { ...both("browIn", .25) } }, glanceUpRight: { eyes: { gx: .6, gy: -.45 }, brows: { ...both("browIn", .25) } }, glanceDownLeft: { eyes: { gx: -.5, gy: .6 } }, glanceDownRight: { eyes: { gx: .5, gy: .6 } },
  sideEye: { eyes: { gx: .85, ...both("lid", .14), ...both("low", .06) }, head: [-3, 0, -1, 0], brows: { browOutR: .4 } },
  stare: { eyes: { ...both("lid", -.07), ...both("low", .05), still: 1 }, brows: { knit: .25 }, head: [0, .8, 0, .5] },
  squint: { eyes: { ...both("lid", .2), ...both("low", .2) }, brows: { knit: .5 } },
  gaze: { eyes: { gx: -.45, gy: -.12, ...both("lid", .1), still: 1 }, head: [-2.5, -.6, -1, 0], mouth: { ...both("corner", .25) } },
  peer: { eyes: { ...both("lid", .12), ...both("low", .28), still: 1 }, brows: { knit: .55, ...both("browIn", .1) }, head: [0, 1.8, 1, 1] },
  narrowOne: { eyes: { lidL: .2, lowL: .2, lidR: .05, lowR: .08 }, brows: { browOutR: .65, knit: .2 } },
  heavyLids: { eyes: { ...both("lid", .26) }, brows: { ...both("browOut", .15) } },
  wideEyes: { eyes: { ...both("lid", -.13) }, brows: { ...both("browOut", .7), ...both("browIn", .5) } },
  smilingEyes: { eyes: { ...both("low", .24), ...both("lid", .05) }, mouth: { ...both("corner", .7), ...both("cheek", .8) } },
  // brows
  browsUp: { brows: { ...both("browOut", .8), ...both("browIn", .7) } }, browLeft: { brows: { browOutL: 1, browInL: .3, knit: .15 } }, browRight: { brows: { browOutR: 1, browInR: .3, knit: .15 } },
  frown: { brows: { knit: 1 }, eyes: { ...both("lid", .07), ...both("low", .06) } }, worried: { brows: { ...both("browIn", 1), knit: .35 }, mouth: { ...both("drop", .3) } },
  // mouth
  pout: { mouth: { pout: 2.3, purse: .4 } }, purse: { mouth: { purse: 1.9 } }, press: { mouth: { press: 1.3 } }, shrugMouth: { mouth: { ...both("drop", 1.5), chin: 1.2, pout: .7 }, brows: { ...both("browOut", .5) } },
  sneerLeft: { mouth: { sneerL: 1.6, cornerL: .2 }, eyes: { lidL: .06, lowL: .14 } }, sneerRight: { mouth: { sneerR: 1.6, cornerR: .2 }, eyes: { lidR: .06, lowR: .14 } },
  smirkLeft: { mouth: { cornerL: 1.8, cheekL: .5 }, eyes: { lowL: .1 } }, smirkRight: { mouth: { cornerR: 1.8, cheekR: .5 }, eyes: { lowR: .1 } },
  cornersDown: { mouth: { ...both("drop", 2) } }, tightSmile: { mouth: { press: .8, ...both("corner", .7), stretch: .4 }, eyes: { ...both("low", .1) } }, lipsAside: { mouth: { jaw: .8, purse: .8, cornerR: .4 }, brows: { knit: .2 } },
  softSmile: { mouth: { ...both("corner", .9), ...both("cheek", .5) }, eyes: { ...both("low", .12) } },
  // head
  chinUp: { head: [0, -4, 0, 0] }, chinDown: { head: [0, 3, 0, .3] }, tiltLeft: { head: [-.6, .3, -4, 0] }, tiltRight: { head: [.6, .3, 4, 0] }, leanIn: { head: [0, 1.2, 0, 1] }, drawBack: { head: [0, -1.5, 0, -1], brows: { ...both("browOut", .4) } },
  turnLeft: { head: [-4.5, .3, -.8, 0] }, turnRight: { head: [4.5, .3, .8, 0] },
  // meanings: several parts together
  asking: { head: [0, -4, 1.5, .2], brows: { ...both("browOut", .7), ...both("browIn", .5) }, eyes: { ...both("lid", -.05) } },
  askingTilt: { head: [1, -1, 4.5, .4], brows: { ...both("browIn", .8), ...both("browOut", .2) } },
  askingHow: { head: [-1, -2, -3.5, .6], brows: { knit: .6, browOutR: .35 }, eyes: { ...both("low", .1) } },
  askingWry: { head: [2, -2.5, 2, 0], brows: { browOutL: .95, knit: .15 }, mouth: { cornerL: .7 } },
  curious: { head: [1, 1, 3, .9], brows: { ...both("browOut", .55), ...both("browIn", .3) }, eyes: { ...both("lid", -.06) } },
  doubting: { head: [-2, -1, -2.5, -.4], brows: { browOutR: .9, knit: .35 }, eyes: { lidL: .12, lowL: .12, lidR: .02, lowR: .06 }, mouth: { ...both("drop", .5), purse: .4 } },
  considering: { head: [-1.5, -.8, -2, 0], eyes: { gx: -.45, gy: -.4 }, mouth: { purse: .9, cornerL: .3 }, brows: { ...both("browIn", .3), knit: .25 } },
  weighing: { head: [1.5, 1, 3, 0], eyes: { gx: .4, gy: .45 }, mouth: { pout: 1, chin: .5 }, brows: { knit: .3 } },
  remembering: { head: [-3, -1.5, -1.5, 0], eyes: { gx: -.55, gy: -.3, ...both("lid", .06) }, brows: { ...both("browIn", .4) }, mouth: { ...both("corner", .35) } },
  insisting: { head: [0, 2.6, 0, .8], brows: { ...both("browOut", .6), ...both("browIn", .4) }, eyes: { ...both("lid", -.08) } },
  insistingLow: { head: [0, 2.2, 0, .9], brows: { knit: .7 }, eyes: { ...both("lid", .06), ...both("low", .14) } },
  disliking: { head: [-1.5, -1, -1.5, -.5], mouth: { sneerR: .9, dropL: .5 }, eyes: { ...both("low", .14), ...both("lid", .06) }, brows: { knit: .5 } },
  regretting: { head: [0, 2, -2, 0], brows: { ...both("browIn", .9), knit: .25 }, mouth: { ...both("drop", .7), press: .4 }, eyes: { ...both("lid", .07) } },
  warm: { head: [0, .6, 2.5, .4], mouth: { ...both("corner", 1), ...both("cheek", .7) }, eyes: { ...both("low", .18) }, brows: { ...both("browOut", .2) } },
  amused: { head: [1, .5, -2.5, 0], mouth: { cornerR: 1.3, cornerL: .5, cheekR: .6 }, eyes: { ...both("low", .16) }, brows: { browOutR: .4 } },
  confiding: { head: [1.5, 2, 2, 1.3], eyes: { ...both("lid", .1), ...both("low", .16) }, brows: { ...both("browOut", .25), knit: .15 }, mouth: { cornerL: .5 } },
  marvelling: { head: [0, -2, 0, .2], eyes: { ...both("lid", -.11) }, brows: { ...both("browOut", .8), ...both("browIn", .7) } },
  concluding: { head: [0, 2.4, 0, .2], mouth: { press: .8, ...both("corner", .2) }, eyes: { ...both("lid", .05) } },
  soThere: { head: [0, -1.8, 1, 0], mouth: { chin: 1, pout: 1, ...both("drop", .4) }, brows: { ...both("browOut", .45) } },
};
/* the cues of a sentence, and what may answer each: one is chosen, never one of the last few */
const CUES = [
  ["doubt", /\b(perhaps|maybe|i think|i suppose|not sure|i wonder|might|possibly|probably|peut-être|je crois|je pense|sans doute|il me semble)\b/gi, ["considering", "weighing", "doubting", "lipsAside", "narrowOne"]],
  ["memory", /\b(remember|years ago|long ago|once|when i was|back then|in those days|je me souviens|autrefois|jadis|il y a longtemps)\b/gi, ["remembering", "gaze", "glanceUpLeft"]],
  ["contrast", /\b(but|however|although|yet|instead|mais|pourtant|cependant|toutefois)\b/gi, ["browRight", "browLeft", "narrowOne", "tiltLeft", "tiltRight", "sideEye"]],
  ["secret", /\b(secret|between us|careful|listen|look closely|closely|entre nous|attention|écoutez|regardez)\b/gi, ["confiding", "peer", "leanIn"]],
  ["wonder", /\b(imagine|wow|unbelievable|waouh|ouah|suddenly|incredible|amazing|discover(?:ed)?|extraordinary|imaginez|soudain|incroyable|découvert)\b/gi, ["marvelling", "wideEyes", "browsUp"]],
  ["dislike", /\b(wrong|terrible|awful|nonsense|hate|foolish|worst|lies?|ridiculous|horrible|absurde|ridicule|mensonge)\b/gi, ["disliking", "sneerLeft", "sneerRight", "frown"]],
  ["regret", /\b(sorry|unfortunately|sadly|lost|alone|difficult|hélas|malheureusement|perdu|difficile|désolée?)\b/gi, ["regretting", "worried", "cornersDown"]],
  ["glad", /\b(love|beautiful|wonderful|delight(?:ed|ful)?|thank you|friend|glad|well done|great|happy|j'aime|magnifique|merveilleux|merci|bravo|heureu(?:x|se))\b/gi, ["warm", "softSmile", "amused", "smilingEyes"]],
  ["stress", /\b(very|never|always|must|only|every|exactly|important|really|truly|jamais|toujours|très|vraiment|seulement|exactement)\b/gi, ["insisting", "insistingLow", "browsUp", "stare", "squint"]],
];
const ANSWERS = { beat: ["browsUp", "browLeft", "browRight", "tiltLeft", "tiltRight", "turnLeft", "turnRight", "insisting", "chinUp", "softSmile", "glanceDownLeft", "glanceUpRight", "squint", "leanIn", "curious", "smirkLeft", "smirkRight"],
  ask: ["asking", "askingTilt", "askingWry", "curious"], askWh: ["askingHow", "asking", "askingWry", "peer"], pause: ["glanceDown", "glanceDownLeft", "glanceDownRight", "tiltLeft", "tiltRight", "chinDown", "glanceRight"], end: ["concluding", "soThere", "tightSmile", "softSmile", "press"],
  idle: ["glanceLeft", "glanceRight", "glanceDown", "gaze", "softSmile", "tiltLeft", "tiltRight", "press", "heavyLids"], listen: ["curious", "squint", "browLeft", "browRight", "softSmile", "tiltRight", "tiltLeft", "pout", "peer"] };
const PARTS = ["eyes", "brows", "mouth", "head"], HEADS = ["yaw", "pitch", "roll", "lean"];
const PART_OF = k => k === "still" || /^(lid|low|g[xy])/.test(k) ? "eyes" : /^(brow|knit)/.test(k) ? "brows" : "mouth";
class Acting {
  v = {}; yaw = 0; pitch = 0; roll = 0; lean = 0; blink = 0; s = {}; part = {}; lately = []; last = -1; said = null; plan = []; idleAt = -1; fix = [0, 0]; fixAt = 0; talk = 0; now = 0;
  /** how lively this person is, and what they like to do more often */
  style = { size: .75, likes: {} }; auto = true;
  /** One expression. degree 0..1: a hint, clear, strong. ms: how long it stays. */
  play(name, degree = .6, ms = 1200, now = performance.now()) {
    const e = EXPRESSIONS[name]; if (!e) return false; const d = clamp(degree, 0, 1), wait = { eyes: 0, brows: 40 + rnd() * 60, head: 30 + rnd() * 60, mouth: 90 + rnd() * 110 }, stay = { eyes: 0, brows: rnd() * 120, head: 100 + rnd() * 200, mouth: 120 + rnd() * 280 };
    const uneven = 1 + (rnd() - .5) * .24;            // no face is the same on both sides, or twice the same
    for (const p of PARTS) if (e[p]) { const v = {}; if (p === "head") HEADS.forEach((h, i) => v[h] = e.head[i] * d * (.9 + rnd() * .2)); else for (const k in e[p]) v[k] = e[p][k] * (k === "still" ? 1 : d * (k.endsWith("L") ? uneven : k.endsWith("R") ? 2 - uneven : 1));
      (this.part[p] = this.part[p] || []).push({ v, from: now + wait[p], to: now + Math.max(ms, 220) + stay[p] }); }
    this.lately.push(name); if (this.lately.length > 5) this.lately.shift(); return true;
  }
  choose(list) { const l = list.filter(n => !this.lately.includes(n)), from = l.length ? l : list, w = from.map(n => this.style.likes[n] || 1); let x = rnd() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < from.length; i++) if ((x -= w[i]) < 0) return from[i]; return from[0]; }
  /** reads the line once, as it begins: what to do at which word. Not at every chance: about one every two seconds, and mostly small. */
  read(text, at, ms) {
    const n = text.length || 1, when = i => at + i / n * ms, c = [], size = () => (.55 + rnd() ** 1.4 * .5) * this.style.size; this.plan = [];
    for (const [k, re, l] of CUES) for (const m of text.matchAll(re)) c.push({ t: when(m.index) - 120, l, d: size() * 1.1, ms: 700 + rnd() * 900, w: 2 });
    let s = 0; for (const m of text.matchAll(/[.!?。？！؟।]+|[,;:،、，]/g)) { const i = m.index, stop = !/[,;:،、，]/.test(m[0]);
      if (/[?？؟]/.test(m[0])) { const q = text.slice(s, i).trim(), wh = /^(\w+,? )?(what|why|how|who|where|when|which|pourquoi|comment|qui|où|quand|quel|que)\b/i.test(q), a = Math.max(when(s), when(i) - 1300); c.push({ t: a, l: wh ? ANSWERS.askWh : ANSWERS.ask, d: size() * 1.25, ms: when(i) - a + 900, w: 3 }); }
      else if (stop) c.push({ t: when(i) - 60, l: ANSWERS.end, d: size(), ms: 420 + rnd() * 500, w: i > n - 4 ? 2 : 1 });
      else c.push({ t: when(i) - 40, l: ANSWERS.pause, d: size() * .8, ms: 300 + rnd() * 350, w: 1 });
      if (stop) s = i + 1; }
    c.sort((a, b) => b.w - a.w || a.t - b.t); for (const x of c) if (!this.plan.some(y => Math.abs(y.t - x.t) < (x.w > 1 ? 750 : 1100)) && (x.w > 1 || rnd() < .75)) this.plan.push(x); this.plan.sort((a, b) => a.t - b.t);
    // a long stretch without a cue still gets small beats, at uneven moments
    let p = at; for (const t of [...this.plan.map(x => x.t), at + ms]) { const gap = t - p, k = Math.floor(gap / 1900); for (let j = 1; j <= k; j++) this.plan.push({ t: p + gap * (j + (rnd() - .5) * .45) / (k + 1), l: ANSWERS.beat, d: size() * .85, ms: 450 + rnd() * 900, w: 0 }); p = t; } this.plan.sort((a, b) => a.t - b.t);
  }
  update(now, av, o) {
    const dt = this.last < 0 ? .016 : clamp(now - this.last, 0, 100) / 1000; this.last = now; const asleep = av.nap.dozing, look = av.looks.all > .3;
    if (av.speaking && av.said && av.said !== this.said) { this.said = av.said; this.idleAt = -1; if (this.auto) this.read(av.line || "", now, av.said.ms); } if (!av.speaking) this.plan = [];
    while (this.plan.length && now >= this.plan[0].t) { const x = this.plan.shift(); if (!look && !asleep) this.play(this.choose(x.l), x.d, x.ms, now); }
    if (this.auto && !av.speaking && !asleep && !look) { if (this.idleAt < 0) this.idleAt = now + 1400 + rnd() * 2200; else if (now > this.idleAt) { const l = av.listening || av.hearing; this.play(this.choose(l ? ANSWERS.listen : ANSWERS.idle), (.4 + rnd() * .45) * this.style.size, 600 + rnd() * 1500, now); this.idleAt = now + (l ? 2200 : 3200) + rnd() * 3800; } }
    // where each part wants to be: the newest expression that has begun and not ended
    const to = {}, H = { yaw: 0, pitch: 0, roll: 0, lean: 0 }; let still = 0;
    for (const p of PARTS) { const l = this.part[p] = (this.part[p] || []).filter(m => now < m.to); let m = null; for (const x of l) if (now >= x.from) m = x; if (!m) continue; const fade = 1 - .2 * clamp((now - m.from) / 2500, 0, 1); for (const k in m.v) if (k === "still") still = 1; else if (p === "head") H[k] = m.v[k] * fade; else to[k] = m.v[k] * fade; }
    // what the player did with pictures laid over the face now bends it too: brows, squint, half smile, glances
    const f = av.face, M = av.mc, h = av.head, add = (k, x) => { if (x > .01 || x < -.01) to[k] = (to[k] || 0) + x; }, two = (k, x) => { add(k + "L", x); add(k + "R", x); }, awake = asleep || look ? 0 : 1;
    const up = Math.max(f.up, M.flash) * awake; two("browOut", up * .8); two("browIn", up * .7); add(M.oneLeft ? "browOutL" : "browOutR", f.one * awake * .9); add("knit", M.furrow * awake * .8); two("lid", (M.squint * .2 - M.open * .13) * awake); two("low", M.squint * .18 * awake);
    add(M.side < 0 ? "cornerL" : "cornerR", M.smirk * 1.1 * awake); two("corner", f.smile * .9 * awake); two("cheek", f.smile * .6 * awake); two("low", f.smile * .14 * awake);
    if (awake) { const g = h.gz / 2, G = { gazeLeft: [-.85, 0], glance: [.85, .05], gazeUp: [0, -.6], gazeDown: [0, .85] }[h.gaze ? GAZE[h.gaze][2] : ""]; if (h.glance) { to.gx = .42 * h.glance; to.gy = .05; } else if (h.ponder) { to.gx = -.3 * h.ponder; to.gy = -.22 * h.ponder; } else if (G && g) { to.gx = G[0] * g; to.gy = G[1] * g; } }
    // eyes are never quite still, and hold on to whoever they look at while the head moves
    if (now > this.fixAt) { this.fix = [(rnd() - .5) * .14, (rnd() - .5) * .1]; this.fixAt = now + 500 + rnd() * 1900; }
    const away = Math.min(1, Math.abs(to.gx || 0) * 2 + Math.abs(to.gy || 0) * 2), hold = (1 - away) * awake; add("gx", (still ? .25 : 1) * this.fix[0] * awake - (this.yaw + h.yaw * .7) * .035 * hold); add("gy", (still ? .25 : 1) * this.fix[1] * awake - (this.pitch + h.pitch * .7) * .045 * hold);
    // the lips keep to the words: what would hide the speech gives way to it
    this.talk += ((av.speaking && o.open > .03 ? 1 : 0) - this.talk) * (1 - Math.exp(-dt / .12)); const t = this.talk;
    for (const [k, a] of [["press", .9], ["purse", .45], ["pout", .6], ["chin", .5], ["jaw", .7], ["sneerL", .7], ["sneerR", .7]]) if (to[k]) to[k] *= 1 - a * t;
    if (av.p.m.noSmile) for (const k of ["cornerL", "cornerR", "cheekL", "cheekR"]) if (to[k] > 0) to[k] = 0;      // some never smile, also not between two sentences
    if (look || asleep) for (const k in to) to[k] = 0;
    // each goes there as a damped spring: quick to come, slow to leave; the eyes jump, the head has weight
    const go = (k, x, w1, w0) => { const c = this.s[k] = this.s[k] || [0, 0], w = Math.abs(x) >= Math.abs(c[0]) ? w1 : w0, j = c[0] - x, q = (c[1] + w * j) * dt, e = Math.exp(-w * dt); c[0] = x + (j + q) * e; c[1] = (c[1] - w * q) * e; return c[0]; };
    for (const k of LF.CH) { const g = k[0] === "g" ? [60, 60] : /^l(id|ow)/.test(k) ? [24, 13] : PART_OF(k) === "brows" ? [17, 8] : /cheek/.test(k) ? [10, 6] : [13, 7]; this.v[k] = go(k, to[k] || 0, ...g); }
    for (const k of HEADS) this[k] = go("h" + k, asleep || look ? 0 : H[k], 7, 4.5);
    const b = now - av.blink.next; this.blink = awake && b > -45 && b < 0 ? .34 * (b + 45) / 45 : this.wasShut && o.eyes === 0 && now - this.shutAt < 130 ? .34 * (1 - (now - this.shutAt) / 130) : 0; if (o.eyes > 0) { this.wasShut = true; this.shutAt = now; }      // the lids start and end a blink themselves; the pictures close it
    return this;
  }
}

const eyesOf = (av, eyes) => Math.max(av.looks.busy ? 0 : eyes / 2, av.nap.lids);
/* ---------- drawing. Every piece is the same net of points, bent as if it lay on a round head: the nose moves furthest, the chest not at all ---------- */
const VS = `precision highp float; attribute vec2 uv; varying vec2 t;
uniform vec4 rect; uniform vec2 at, size; uniform float scale; uniform vec4 shape, edge; uniform vec3 pose; uniform float bend; uniform mat3 body;
float sm(float v){ v = clamp(v, 0., 1.); return v * v * (3. - 2. * v); }
void main(){
  t = uv; vec2 p = rect.xy + uv * rect.zw;
  if (bend > .5) {
    float cx = shape.x, hairY = shape.y, chinY = shape.z, hf = (chinY - hairY) / 2., wide = hf * .72, midY = (hairY + chinY) / 2., neckY = chinY + .25 * hf;
    float u = (p.x - cx) / wide, v = (p.y - midY) / hf, nu = u / .28, nv = (v - .22) / .3;
    float depth = exp(-(u * u + v * v) * .9) + .22 * exp(-(nu * nu + nv * nv));
    float neck = 1. - sm((p.y - (chinY - .12 * hf)) / (.55 * hf));
    float shoulder = 1. - sm((abs(u) - .9) / .7) * sm((p.y - (chinY - .35 * hf)) / (.35 * hf));
    float rim = sm((p.x - edge.x) / (.75 * wide)) * sm((edge.z - p.x) / (.75 * wide)) * sm((p.y - edge.y) / (.55 * hf));
    vec3 s = sin(pose); float c = cos(pose.z), share = neck * shoulder * rim;
    vec2 q = vec2(p.x + wide * s.x * (depth + .18) - cx, p.y + wide * s.y * (depth + .1) - neckY);
    p += share * (vec2(cx + q.x * c - q.y * s.z, neckY + q.x * s.z + q.y * c) - p);
  }
  vec3 w = body * vec3(at + p * scale, 1.); gl_Position = vec4(w.x / size.x * 2. - 1., 1. - w.y / size.y * 2., 0., 1.);
}`;
const FS = `precision mediump float; varying vec2 t; uniform sampler2D pic; uniform float alpha, side; uniform mat4 tint; void main(){ vec4 c = texture2D(pic, t); float f = side > 0. ? smoothstep(0., side, t.x) * smoothstep(0., side, 1. - t.x) : 1.; gl_FragColor = vec4((tint * c).rgb, c.a) * alpha * f; }`;

class Avatar {
  /** True when this browser plays Ogg Opus: then the smaller Opus recordings are used, else the MP3 ones. */
  static get opus() { if (Avatar._opus === undefined) try { Avatar._opus = !!(typeof Audio !== "undefined" && new Audio().canPlayType('audio/ogg; codecs="opus"')); } catch { Avatar._opus = false; } return Avatar._opus; }
  /** A recorded line's sound for this device: its Opus one if it plays Opus, else its MP3 (or WAV). */
  static pick(line) { return line && (Avatar.opus && line.opus || line.sound) || null; }
  constructor(canvas) {
    this.canvas = canvas; this.line = null; this.speaking = false; this.listening = this.thinking = this.hearing = false; this.card = null; this.wear = new Set(); this.sleepAfter = 120000; this.busy = false; this.onstate = null;
    this.mouth = new Mouth(); this.mc = new Micro(); this.blink = new Blink(); this.face = new Expression(); this.looks = new Looks(); this.nap = new Sleep(); this.head = new Head(); this.env = null; this.t0 = 0; this.run = 0; this.p = null; this.room = null; this.frames = 0;
    const gl = this.gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true }); if (!gl) throw new Error("This browser cannot draw the avatar (no WebGL).");
    const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, LF.FS)); gl.linkProgram(pr); gl.useProgram(pr);
    this.u = {}; for (const n of ["rect", "at", "size", "scale", "shape", "edge", "pose", "bend", "body", "pic", "alpha", "tint", "side", "net", "live", "reach", "box", "eyeA", "eyeM", "eyeI", "eyeU", "eyeL"]) this.u[n] = gl.getUniformLocation(pr, n);
    this.act = new Acting(); this.netTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.netTex); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(this.u.net, 1);
    const N = 30, v = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = [x / N, y / N], b = [(x + 1) / N, y / N], c = [x / N, (y + 1) / N], d = [(x + 1) / N, (y + 1) / N]; v.push(...a, ...b, ...c, ...b, ...d, ...c); }
    this.n = v.length / 2; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, "uv"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const tick = t => { this.draw(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }
  async texture(src, sc = 1) {
    const i = new Image(); i.decoding = "async"; await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error("a picture could not be read")); i.src = src; });
    const gl = this.gl, x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { tex: x, w: i.naturalWidth / sc, h: i.naturalHeight / sc };
  }
  /** A face pack. The old face stays until the new one is complete; the last call wins.
      Fast packs (Avatar.FAST, tools/fastpack.py): a group whose pictures are not in pack.files yet is left out, so the face part shows at once and
      load(whole pack) adds the rest, keeping the pictures already on screen; manifest.scale: smaller pictures, drawn at the layer's w and h. */
  async load(pack) {
    const my = this.want = (this.want || 0) + 1, m = pack.manifest, sc = m.scale || 1, had = new Map(), made = new Map();
    if (this.p) this.each(this.p, o => had.set(o.src, o.tex));
    const pic = src => { if (!made.has(src)) made.set(src, had.has(src) ? Promise.resolve({ tex: had.get(src), old: true }) : this.texture(src, sc)); return made.get(src); };
    const one = async o => { const src = o && pack.files[o.file]; if (!src) return null; const t = await pic(src); return { tex: t.tex, src, w: o.w || (t.old ? null : t.w), h: o.h || (t.old ? null : t.h), x: o.x, y: o.y }; };
    const all = async a => { const r = await Promise.all((a || []).map(one)); return r.length && r.every(Boolean) ? r : []; };
    const want = { mouth: all(m.mouth), mouthFine: all(m.mouthFine), joyFine: all(m.joyFine), sorryFine: all(m.sorryFine), eyes: all(m.eyes), smile: one(m.smile), up: all(m.browsUp), one: all(m.browOne), browsSorry: all(m.browsSorry), mouthSorry: all(m.mouthSorry), eyesSorry: one(m.eyesSorry),
      glance: all(m.glance), ponder: all(m.ponder), gazeLeft: all(m.gazeLeft), gazeUp: all(m.gazeUp), gazeDown: all(m.gazeDown), wide: one(m.wide), person: one(m.person), scene: one(m.scene) }, mic = {}, looks = {}, wear = {};
    if (m.micro) for (const k in m.micro) if (k !== "version") mic[k] = Array.isArray(m.micro[k]) ? all(m.micro[k]) : one(m.micro[k]);      // older packs have none: the face moves as before
    for (const k in m.looks || {}) if (k !== "bow") looks[k] = all(m.looks[k]);      // 2026-12-09 the redrawn bow did not line up with the clothes: the gentle bow stays
    for (const k in m.wear || {}) wear[k] = one(m.wear[k]);
    const done = async o => { const r = {}; await Promise.all(Object.keys(o).map(async k => { r[k] = await o[k]; })); return r; };
    let p; try { const [a, u, l, w] = await Promise.all([done(want), done(mic), done(looks), done(wear)]);
      p = { m, ...a, wear: {}, looks: {}, micro: null, microOne: [] };
      for (const k in w) if (w[k]) p.wear[k] = w[k];
      for (const k in l) if (l[k].length) p.looks[k] = l[k];
      if (Object.values(u).some(v => Array.isArray(v) ? v.length : v)) { p.micro = u; p.microOne = u.browOneLeft || []; }
      // a picture kept from the face on screen takes its size from it when the manifest gives none
      const size = new Map(); if (this.p) this.each(this.p, o => size.set(o.tex, o)); this.each(p, o => { if (o.w == null) { const s = size.get(o.tex); o.w = s ? s.w : 0; o.h = s ? s.h : 0; } });
    } catch (e) { const keep = new Set(had.values()); for (const t of made.values()) t.then(o => { if (!keep.has(o.tex)) this.gl.deleteTexture(o.tex); }, () => {}); throw e; }
    if (my !== this.want) { this.free(p, new Set(this.p ? this.texes(this.p) : [])); return false; }
    const old = this.p; this.p = p; if (old) this.free(old, new Set(this.texes(p))); const was = new Set(old ? this.texes(old) : []); this.warm = []; this.each(p, o => { if (!was.has(o.tex)) this.warm.push(o); }); return true;      // warm: each new picture drawn once, unseen, so the first line does not stutter
  }
  each(p, f) { const go = o => { if (o && o.tex) f(o); else if (o && typeof o === "object") Object.values(o).forEach(go); }; for (const k in p) if (k !== "m" && k !== "net") go(p[k]); }
  texes(p) { const t = []; this.each(p, o => t.push(o.tex)); return t; }
  free(p, keep) { this.each(p, o => { if (!keep || !keep.has(o.tex)) this.gl.deleteTexture(o.tex); }); }
  /** A picture behind the avatar; null: the portrait's own plain backdrop. */
  async setScene(src) { const my = this.wantRoom = (this.wantRoom || 0) + 1, r = src ? await this.texture(src) : null; if (my !== this.wantRoom) { if (r) this.gl.deleteTexture(r.tex); return; } if (this.room) this.gl.deleteTexture(this.room.tex); this.room = r; }
  /** The wide view: a stage from tools/wide-work/stage.py ({w, h, S, tx, ty, faceX, room, body: {file, x, y, sc}}) or null. Pictures are read from base + file. */
  async setStage(st, base = "") { const my = this.wantStage = (this.wantStage || 0) + 1, gl = this.gl; let r = null, b = null;
    if (st) { [r, b] = await Promise.all([this.texture(base + st.room), st.body ? this.texture(base + st.body.file, st.body.sc) : null]); }
    if (my !== this.wantStage) { for (const o of [r, b]) if (o) gl.deleteTexture(o.tex); return; }
    if (this.stage) for (const o of [this.stage.roomT, this.stage.bodyT]) if (o) gl.deleteTexture(o.tex);
    this.stage = st ? { ...st, roomT: r, bodyT: b } : null; }

  /** Must first be called from a click: browsers allow no sound before that. True when the line was said to its end. */
  async say(text, sound) {
    const my = ++this.run; this.quiet(); let buf = null;
    if (sound) {
      this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume();
      const bytes = async s => typeof s !== "string" ? s.slice(0) : s.startsWith("data:") ? Uint8Array.from(atob(s.split(",")[1]), c => c.charCodeAt(0)).buffer : (await fetch(s)).arrayBuffer();
      const line = typeof sound === "object" && !(sound instanceof ArrayBuffer) && !ArrayBuffer.isView(sound), tries = line ? [Avatar.opus && sound.opus, sound.sound].filter(Boolean) : [sound];
      for (const [i, s] of tries.entries()) try { buf = await this.ac.decodeAudioData(await bytes(s)); break; } catch (e) { if (i === tries.length - 1) throw e; }   // Opus that cannot be read: the MP3
      if (my !== this.run) return false;
    }
    if (HELLO.test(text) && this.p && this.p.looks.bow) { this.gesture("bow"); await new Promise(ok => setTimeout(ok, 1000)); if (my !== this.run) return false; }      // a real bow comes first, the hello as the head comes up
    this.line = text; this.speaking = true; this.said = { at: performance.now(), ms: buf ? buf.duration * 1000 : 900 + text.length * 60, latin: LATIN.test(text) }; if (this.onstate) this.onstate();
    const done = await new Promise(ok => {
      this.finish = ok; if (!buf) { this.timer = setTimeout(() => ok(true), 900 + text.length * 60); return; }
      const s = this.src = this.ac.createBufferSource(); s.buffer = buf; s.connect(this.ac.destination); if (this.tap) s.connect(this.tap); this.env = envelope(buf); this.hz = brightness(buf); this.t0 = this.ac.currentTime; s.onended = () => ok(true); s.start();
    });
    if (my === this.run) { this.quiet(); if (this.onstate) this.onstate(); } return done && my === this.run;
  }
  quiet() { clearTimeout(this.timer); if (this.src) { this.src.onended = null; try { this.src.stop(); } catch (e) { /* not started */ } this.src = null; } this.env = null; this.hz = null; this.speaking = false; const f = this.finish; this.finish = null; if (f) f(false); }
  stop() { this.run++; this.quiet(); if (this.onstate) this.onstate(); }
  /** A look for a moment, or for [ms]; null: back to rest. False: this avatar was made before there were looks. */
  show(name, ms) { const l = name && Object.hasOwn(LOOKS, name) ? LOOKS[name] : null; this.looks.show(name, ms, performance.now()); this.poke = true; return !name || !!(l && this.p && (this.p.looks[l.pic] || l.alt && this.p.looks[l.alt[0]])); }
  /** A head gesture: "yes" a slight nod, "no" a slight shake, "bow" a light bow (it also bows by itself when a line starts with a greeting). */
  /** Look "left", "right", "up" or "down" (as the viewer sees it) for [ms], then back; null: back now. False: this avatar has no pictures for it (made before there were). */
  look(dir, ms = 2200) { const h = this.head, now = performance.now(); if (!dir) { h.gazeTo = now; return true; } if (!Object.hasOwn(GAZE, dir)) return false; if (h.gaze && h.gaze !== dir) h.gz = 0; h.gaze = dir; h.gazeTo = now + ms; this.poke = true; return !!(this.p && this.p[GAZE[dir][2]] && this.p[GAZE[dir][2]].length); }
  /** A micro-expression for a moment (Micro.NAMES). False: this avatar has no pictures for it (an older pack); nod and tilt always work. */
  micro(name, ms = 900, amount = 1) { this.poke = true; const ok = this.mc.show(name, ms, amount, performance.now()); return ok && (name === "nod" || name === "tilt" || !!(this.p && this.p.micro)); }
  gesture(name) { this.head.gesture(name, performance.now()); this.poke = true; return Object.hasOwn(GESTURES, name); }
  /** One small expression (EXPRESSIONS), at any degree 0..1, for a moment. */
  express(name, degree = .6, ms = 1200) { this.poke = true; return this.act.play(name, degree, ms); }
  sleep() { this.stop(); this.nap.resting = -1e12; }
  wake() { this.poke = true; }

  draw(now) {
    this.frames++; const level = this.env ? (this.env[Math.floor((this.ac.currentTime - this.t0) * 50)] ?? 0) : -1;
    const open = this.mouth.update(now, this.speaking, level), eyes = this.blink.eyes(now), was = this.nap.dozing;
    this.nap.update(now, this.speaking || this.listening || this.thinking || this.busy || this.poke, this.sleepAfter); this.poke = false;
    const K = this.looks, have = this.p ? this.p.looks : {}, meant = moodOf(this.line), mood = ["laugh", "kiss", "surprised"].includes(meant) && !have[meant] ? "happy" : meant; K.update(now, this.speaking, this.line, mood, now < this.face.tender, this.nap.dozing, have);
    this.head.update(now, this.speaking, this.listening, this.line, this.card, this.thinking, this.hearing, this.nap.dozing, K.head); if (this.head.lookedBack) this.blink.now(now);
    this.face.update(now, this.speaking, this.listening, mood, this.nap.startled, this.nap.dozing, this.head.puzzled);
    const sd = this.said, li = this.speaking && sd && sd.latin ? (this.line || "")[Math.floor(clamp((now - sd.at) / sd.ms, 0, 0.999) * (this.line || "").length)] : null, hz = this.hz && this.env ? (this.hz[Math.floor((this.ac.currentTime - this.t0) * 50)] ?? 0) : 0;
    this.mc.update(now, { speaking: this.speaking, open, level, hz, letter: li, asleep: this.nap.dozing, laughing: (K.v.laugh || 0) > 0.2, thinking: this.thinking, listening: this.listening, hearing: this.hearing, card: this.card, puzzled: this.head.puzzled,
      sad: this.face.sorry > 0.3, happy: mood === "happy", asking: mood === "asking", joy: Math.min(1, (K.v.joy || 0) + (K.v.laugh || 0)), one: this.face.one });
    if (was !== this.nap.dozing && this.onstate) this.onstate();
    const gl = this.gl, c = this.canvas, r = Math.min(2, window.devicePixelRatio || 1), W = Math.max(1, Math.round(c.clientWidth * r)), H = Math.max(1, Math.round(c.clientHeight * r));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const p = this.p; this.looks.bent = !!(p && p.m.face); if (!p || !p.wide) return; if (p.m.face && !p.net) p.net = new LF.Net(p.m.face);
    const X = this.act.update(now, this, { open, level, eyes }); const N = p.net; gl.uniform1f(this.u.live, 0);
    if (N) { const px = N.bend(X.v), q = X.v; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.netTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LF.FW, LF.FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(this.u.reach, N.range); gl.uniform4f(this.u.box, ...N.box);
      const e = N.eyes, sh = eyesOf(this, eyes) > 0 ? 0 : 1; gl.uniform4fv(this.u.eyeA, e.flatMap(o => [...o.c, ...o.ax])); gl.uniform3fv(this.u.eyeU, e.flatMap(o => o.U)); gl.uniform3fv(this.u.eyeL, e.flatMap(o => o.L)); gl.uniform4fv(this.u.eyeI, e.flatMap(o => [...o.iris, Math.min(1.25, o.brow * .8), 0]));
      gl.uniform4fv(this.u.eyeM, ["L", "R"].flatMap((s, i) => { const o = e[i], hh = o.L[0] - o.U[0], gy = (q.gy || 0) * .2, lid = Math.max(-.05, (q["lid" + s] || 0) + (gy > 0 ? gy / hh * .85 : gy / hh * .5)), low = (q["low" + s] || 0) - (gy > 0 ? gy / hh * .25 : 0); const b = X.blink || 0, lo = low * (1 - b * .6); return [(lid + (1 - lo - lid) * b) * sh, lo * sh, (q.gx || 0) * .3 * sh, gy * sh]; })); }
    const m = p.m, d = m.wide, hat = this.wear.has("hat") && p.wear.hat, f = this.face, nap = this.nap, u = this.u;
    // Fill the space, the whole head in view above the caption; a little larger than needed, so that swaying never shows an edge.
    const fr = d.frame || null, y0 = hat || fr ? d.hatY : d.hairY, y1 = d.chinY, headAt = fr ? fr.top : 0.15, chinAt = fr ? fr.chin : 0.74, vw = p.wide.w;      // frame: a wider view chosen by the pack (beret in the portrait, room behind); packs without it are framed as before
    let s = Math.max(W / vw * 1.03, H * (chinAt - headAt) / (y1 - y0), H * (1.01 - chinAt) / (d.y + p.wide.h - y1)), dw = vw * s, side = W * 0.012;
    let cx = hat ? d.centerX : (m.faceCenterX * m.width - d.x) / vw, left = clamp(W / 2 - cx * dw, W - dw + side, -side) - d.x * s;
    let top = Math.min(Math.max(H * chinAt, H * 0.03 + (y1 - y0) * s), H * 0.795) - y1 * s;
    const T = this.stage && p.person ? this.stage : null, TK = T ? Math.max(W / T.w, H / T.h) : 0, tox = T ? clamp(W * 0.6 - T.faceX * T.w * TK, W - T.w * TK, 0) : 0, toy = T ? Math.max(H - T.h * TK, Math.min(0, (H - T.h * TK) * 0.3)) : 0;      // the wide view (setStage): his room fills the space, he stands where the stage puts him
    if (T) { s = T.S * TK; left = tox + T.tx * TK; top = toy + T.ty * TK; }
    gl.uniform2f(u.size, W, H); gl.uniform1i(u.pic, 0); const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const piece = (o, a, x, y) => { if (!o || a <= 0.01) return; gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.uniform4f(u.rect, x ?? o.x, y ?? o.y, o.w, o.h); gl.uniform1f(u.alpha, Math.min(1, a)); gl.drawArrays(gl.TRIANGLES, 0, this.n); };
    gl.uniformMatrix3fv(u.body, false, ID); gl.uniform1f(u.bend, 0); gl.uniformMatrix4fv(u.tint, false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); gl.uniform1f(u.side, 0);
    if (this.warm && this.warm.length) { gl.uniform1f(u.alpha, 0); for (const o of this.warm.splice(0, 8)) { gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.uniform4f(u.rect, o.x || 0, o.y || 0, o.w || 1, o.h || 1); gl.drawArrays(gl.TRIANGLES, 0, this.n); } }
    const room = this.room && this.room.w > 1 ? this.room : p.scene || this.room;      // a picture set by the page, else the background the pack brings (manifest.scene)
    const him = T || (room && p.person) ? p.person : p.wide;
    if (T) { gl.uniform1f(u.scale, TK); gl.uniform2f(u.at, tox, toy); piece(T.roomT, 1, 0, 0); if (T.tint) gl.uniformMatrix4fv(u.tint, false, T.tint); } else if (him === p.person) { const k = Math.max(W / room.w, H / room.h); gl.uniform1f(u.scale, k); gl.uniform2f(u.at, (W - room.w * k) / 2, (H - room.h * k) / 2); piece(room, 1, 0, 0); }   // stands still while the avatar breathes
    gl.uniform1f(u.scale, s); gl.uniform2f(u.at, left, top); if (him === p.wide) piece(p.wide, 1, d.x, d.y);      // the same plain backdrop, behind the moving one
    // Breathing and swaying from the shoulders; asleep the head sinks; sorry, it leans in.
    const S = Math.sin, P2 = 2 * Math.PI, y = f.sorry, bw = this.head.bowing * (p.looks.bow ? 0.35 : 1), k = (1 + 0.0045 * S(P2 * now / 4200)) * (1 + 0.03 * X.lean) * (1 + 0.09 * nap.nod + 0.06 * y + 0.035 * bw), ang = (0.35 * S(P2 * now / 7300) + nap.nod * 2.2 + y * 2.4) * Math.PI / 180;
    const ha = this.looks.ha(now), tx = -y * H * 0.025 + this.head.sway * H * 0.007, ty = -1.5 * S(P2 * now / 4200 + 0.6) * r + nap.nod * H * 0.035 + y * Math.max(H, W) * 0.024 + bw * H * 0.03 - (this.looks.v.laugh || 0) * H * 0.009 * (ha[1] - 0.4), co = Math.cos(ang) * k, si = S(ang) * k, px = T ? tox + T.faceX * T.w * TK : W / 2, py = H;
    gl.uniformMatrix3fv(u.body, false, [co, si, 0, -si, co, 0, px - co * px + si * py + tx, py - si * px - co * py + ty, 1]);
    const G = Math.PI / 180; gl.uniform1f(u.bend, 1); gl.uniform1f(u.live, N ? 1 : 0); gl.uniform4f(u.shape, m.faceCenterX * m.width, d.hairY, d.chinY, 0); gl.uniform4f(u.edge, d.x, d.y, d.x + p.wide.w, 0); const M = this.mc, U = p.micro, hm = U || N ? 1 : 0.6; gl.uniform3f(u.pose, (this.head.yaw + M.yaw * hm + X.yaw) * G, (this.head.pitch + M.pitch * hm + X.pitch) * G, (this.head.roll + M.roll * hm + X.roll) * G);
    const frame = (set, v, a = 1) => { if (!set.length || v <= 0.01) return; const q = Math.min(1, v) * set.length, lo = Math.floor(q), t = clamp((q - lo - 0.2) / 0.6, 0, 1), k = t * t * (3 - 2 * t); if (lo >= 1) piece(set[lo - 1], a); if (lo < set.length) piece(set[lo], k * a); };      // a mouth: smooth, the next picture fades in over the middle of the way only (little doubling)
    const steps = (set, v, a = 1) => { if (!set.length || v <= 0.01) return; const q = Math.min(1, v) * set.length, lo = Math.floor(q); if (lo >= 1) piece(set[lo - 1], a); if (lo < set.length) piece(set[lo], (q - lo) * a); };
    if (T && T.side) gl.uniform1f(u.side, T.side); piece(him, 1, d.x, d.y); gl.uniform1f(u.side, 0);      // a stage may fade his picture's cut sides into the room
    if (T && T.bodyT) { gl.uniformMatrix4fv(u.tint, false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); piece(T.bodyT, 1, T.body.x, T.body.y); if (T.tint) gl.uniformMatrix4fv(u.tint, false, T.tint); }      // the painted chest over the portrait from below the moving face down, bent and breathing exactly as he does
    const rest = 1 - K.all, joy = p.looks.joy || [], lv = K.v; for (const k of ["concerned", "tender", "surprised", "kiss", "wink"]) if (p.looks[k]) steps(p.looks[k], lv[k] || 0);
    if (!N) piece(p.smile, f.smile * rest * clamp(1 - open * 25, 0, 1));                           // a closed mouth: it gives way to speaking
    if (joy.length) { piece(joy[0], lv.joy || 0); if (p.joyFine.length) steps(p.joyFine, open / Mouth.MAX, lv.joy || 0); else frame(joy.slice(1), open, lv.joy || 0); }      // the happy talking mouth (Praise me): the same smooth, little-doubling steps
    if (p.looks.laugh && lv.laugh) { const l = p.looks.laugh, q = l.length > 1 ? clamp(ha[0], 0, 1) * (l.length - 1) : 0, lo = Math.min(l.length - 1, Math.floor(q)), v = lv.laugh, on = joy.length ? clamp((v - 0.65) / 0.25, 0, 1) : v;            // through a smile that opens, so that closed lips never shine through
      if (joy.length) { piece(joy[0], v / 0.3); if (p.joyFine.length) steps(p.joyFine, clamp((v - 0.25) / 0.5, 0, 1) * 0.8); else steps(joy.slice(1), clamp((v - 0.25) / 0.5, 0, 1) * 0.6); } piece(l[lo], on); if (l[lo + 1]) piece(l[lo + 1], (q - lo) * on); }
    if (!K.busy) { piece(p.eyesSorry, y); if (!N) piece(p.glance[this.head.glance - 1] || p.ponder[this.head.ponder - 1] || (this.head.gz && this.head.gaze ? p[GAZE[this.head.gaze][2]][this.head.gz - 1] : null), 1); } if (U && !N && !K.busy) { steps(U.squint || [], M.squint * (1 - y)); steps(U.eyesOpen || [], M.open); } steps(p.eyes, Math.max(K.busy ? 0 : eyes / 2, nap.lids));
    if (!N) steps(p.up, Math.max(f.up, U ? M.flash : 0) * rest); if (!N) steps(U && M.oneLeft && p.microOne.length ? p.microOne : p.one, f.one * rest); steps(p.browsSorry, y * rest); if (U && !N) steps(U.furrow || [], M.furrow * rest * (1 - (lv.concerned || 0)));                  // after the eyes: the blink pictures carry resting brows
    const own = clamp(1 - (lv.joy || 0) - (lv.laugh || 0), 0, 1); if (p.mouthFine.length) steps(p.mouthFine, open / Mouth.MAX, own); else frame(p.mouth, open, own); if (p.mouthSorry.length) { piece(p.mouthSorry[0], y * rest); if (p.sorryFine.length) steps(p.sorryFine, open / Mouth.MAX, y * rest); else frame(p.mouthSorry.slice(1), open, y * rest); }
    if (U && !N) { const shut = clamp(1 - open * 8, 0, 1), mo = own * (1 - y), lv5 = Math.min(1, open * 5 / 3); steps(U.mouthWide || [], lv5, M.wide * mo); steps(U.mouthRound || [], lv5, M.round * mo); piece(U.mouthPress, M.press * mo * shut * rest); piece(M.side < 0 ? U.smirkLeft : U.smirkRight, M.smirk * rest * shut * (1 - f.smile)); }      // micro-expressions: mouth shapes, pressed lips, a half smile
    if (p.looks.bow) steps(p.looks.bow, this.head.bowing);              // the whole head tipped forward, over everything: the bow pictures
    for (const w of ["scarf", "glasses", "hat"]) if (this.wear.has(w)) piece(p.wear[w], 1);
  }
}
Avatar.FAST = 1;      // fast packs: parts, smaller pictures (tools/fastpack.py)
if (typeof window !== "undefined") Object.assign(window, { LF, Acting, EXPRESSIONS, Avatar, moodOf, questionIn, LOOKS });
