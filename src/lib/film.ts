/** The house on the front page, in 3D. Each room is one photo plus a picture of how far away everything in it is
 * (public/house/depth-*.png, drawn by scripts/house-depth.py), so a camera can move through it. Between rooms the photo
 * breaks into points of light, the camera flies on, and the points gather into the next room. */

export type Room = "front" | "living" | "kitchen" | "bedroom" | "patio";
/** Where the camera flies on to (in the photo, 0 to 1), how bright the room is shown, and the part that must stay in sight. */
const rooms: Record<Room, { photo: string; to: [number, number]; light: number; focus: number }> = {
  front: { photo: "/house/front.webp", to: [0.47, 0.545], light: 1, focus: 0.5 },
  living: { photo: "/house/living-wide.webp", to: [0.76, 0.5], light: 0.93, focus: 0.62 },
  kitchen: { photo: "/house/kitchen-wide.webp", to: [0.5, 0.42], light: 0.93, focus: 0.55 },
  bedroom: { photo: "/house/bedroom-wide.webp", to: [0.25, 0.42], light: 0.92, focus: 0.66 },
  patio: { photo: "/house/patio-wide.webp", to: [0.6, 0.62], light: 1, focus: 0.55 },
};
/** The part of the canvas the photo fills, from 0 to 1. The rest is the dark side where the words are. */
export type Frame = { left: number; top: number; width: number; height: number; focus?: number };
export type Film = {
  go(room: Room): void;
  /** Flies on into the dark, for the step to the next page. */
  leave(): void;
  frame(next: Frame): void;
  point(x: number, y: number): void;
  /** Where a spot in the photo is on the screen right now, in pixels. */
  place(x: number, y: number): [number, number];
  close(): void;
};

const ASPECT = 1.5;
const OVER = 1.13; // a little more picture than fits, so its edges stay out of sight when the camera moves
const FLIGHT = 2300;
const ARRIVAL = 3400;

const move = `
attribute vec4 at; // place in the photo, then two random numbers
uniform sampler2D depth;
uniform vec3 eye;
uniform vec4 fit; // size and shift on the screen
uniform float burst;
uniform float time;
varying vec2 uv;
varying float inv;
vec4 place(vec2 p, float scatter) {
  uv = p;
  inv = max(texture2D(depth, p).r * 0.4, 0.012);
  float z = 1.0 / inv;
  vec3 q = vec3((p.x - 0.5) * 1.5 * z, (0.5 - p.y) * z, z);
  float b = clamp(scatter * 1.7 - at.z * 0.7, 0.0, 1.0);
  b = b * b * (3.0 - 2.0 * b);
  float turn = b * (1.2 + at.w * 2.2);
  float a = at.w * 6.283 + time * 0.25;
  q.xy += vec2(cos(a), sin(a * 1.3)) * b * z * (0.25 + at.z * 0.75);
  q.xy = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q.xy;
  q.z = mix(z, z * (0.35 + at.w * 1.3), b);
  q -= eye;
  float w = q.z;
  return vec4((q.x * fit.x + fit.z * w), (q.y * fit.y + fit.w * w), w * 0.98 - 0.3, w);
}`;

const solidV = `${move}
void main() { gl_Position = place(at.xy, 0.0); }`;
const solidF = `
precision mediump float;
uniform sampler2D photo;
uniform float form;
uniform float light;
uniform vec2 heart;
varying vec2 uv;
varying float inv;
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
void main() {
  vec2 cell = floor(uv * vec2(240.0, 160.0));
  float late = distance(uv, heart) * 0.75 + noise(cell) * 0.3;
  float on = smoothstep(0.0, 0.16, form * 1.35 - late);
  if (on < 0.01) discard;
  vec3 c = texture2D(photo, uv).rgb;
  float edge = on * (1.0 - on) * 4.0;
  gl_FragColor = vec4(c * light + vec3(1.0, 0.72, 0.36) * edge * 0.55, on);
}`;

const lightsV = `${move}
uniform float size;
varying float glow;
void main() {
  gl_Position = place(at.xy, burst);
  float near = 1.0 / max(gl_Position.w, 0.4);
  gl_PointSize = clamp(size * (0.7 + at.w * 0.9) * near / inv, 1.0, size * 6.0);
  glow = 0.75 + 0.25 * sin(time * 3.0 + at.z * 40.0);
}`;
const lightsF = `
precision mediump float;
uniform sampler2D photo;
uniform float shine;
uniform float bright;
varying vec2 uv;
varying float glow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  vec3 c = texture2D(photo, uv).rgb;
  float lamp = smoothstep(0.35, 0.95, max(c.r, c.g));
  c = mix(c * 1.1 + 0.04, vec3(1.0, 0.74, 0.42), lamp * 0.55) * bright;
  gl_FragColor = vec4(c * (1.0 - smoothstep(0.35, 1.0, d)) * shine * glow, 1.0);
}`;

type Shot = { room: Room; eye: [number, number, number]; form: number; burst: number; shine: number };
type Loaded = { photo: WebGLTexture; depth: WebGLTexture };

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Starts the film on a canvas. It throws when this browser can't draw it; the still photo stays then. */
export async function startFilm(canvas: HTMLCanvasElement, first: Room, { calm, onFrame }: { calm: boolean; onFrame: (sway: [number, number], speed: number) => void }): Promise<Film> {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) throw new Error("No 3D here.");
  const small = Math.min(screen.width, innerWidth) < 700;

  const program = (vertex: string, fragment: string) => {
    const made = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "The film's drawing code failed.");
      gl.attachShader(made, shader);
    }
    gl.bindAttribLocation(made, 0, "at");
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) ?? "The film's drawing code failed.");
    const spots = new Map<string, WebGLUniformLocation | null>();
    return { made, at: (name: string) => (spots.has(name) || spots.set(name, gl.getUniformLocation(made, name)), spots.get(name)!) };
  };
  const solid = program(solidV, solidF);
  const lights = program(lightsV, lightsF);

  const buffer = (kind: number, data: BufferSource) => {
    const made = gl.createBuffer();
    gl.bindBuffer(kind, made);
    gl.bufferData(kind, data, gl.STATIC_DRAW);
    return made;
  };
  // The photo's surface: a fine net whose knots move with the distance. 255 x 170 keeps its numbers within 16 bits.
  const [across, down] = [255, 170];
  const net = new Float32Array((across + 1) * (down + 1) * 4);
  for (let y = 0, i = 0; y <= down; y++) for (let x = 0; x <= across; x++) (net[i++] = x / across), (net[i++] = y / down), (i += 2);
  const faces = new Uint16Array(across * down * 6);
  for (let y = 0, i = 0; y < down; y++)
    for (let x = 0; x < across; x++) {
      const k = y * (across + 1) + x;
      faces.set([k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1], i);
      i += 6;
    }
  const netAt = buffer(gl.ARRAY_BUFFER, net);
  buffer(gl.ELEMENT_ARRAY_BUFFER, faces);
  const [wide, high] = small ? [210, 140] : [360, 240];
  const count = wide * high;
  const dots = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) dots.set([((i % wide) + Math.random()) / wide, (Math.floor(i / wide) + Math.random()) / high, Math.random(), Math.random()], i * 4);
  const dotsAt = buffer(gl.ARRAY_BUFFER, dots);
  gl.enableVertexAttribArray(0);

  let closed = false;
  const picture = async (src: string) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    if (closed) throw new Error("The film was closed.");
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return texture;
  };
  const waiting = new Map<Room, Promise<void>>();
  const ready = new Map<Room, Loaded>();
  const load = (room: Room) => {
    if (!waiting.has(room))
      waiting.set(room, Promise.all([picture(rooms[room].photo), picture(`/house/depth-${room}.png`)]).then(([photo, depth]) => void ready.set(room, { photo, depth })).catch((reason) => { waiting.delete(room); throw reason; }));
    return waiting.get(room)!;
  };
  await load(first);

  let frame: Frame = { left: 0, top: 0, width: 1, height: 1 };
  let shown: Frame | null = null;
  let now = first;
  let next: Room | null = null;
  let wanted = first;
  let began = performance.now();
  let arriving = true;
  let leaving = 0;
  let sway: [number, number] = [0, 0];
  let hand: [number, number] = [0, 0];
  let seen = true;
  let timer = 0;
  let before = performance.now();
  let eyeNow: [number, number, number] = [0, 0, 0];
  let slow = 0;
  let sharp = Math.min(devicePixelRatio, small ? 2 : 1.5);

  /** Size and shift that make the photo cover its part of the canvas. */
  const fitOf = (room: Room): [number, number, number, number] => {
    const part = shown ?? frame;
    const [w, h] = [canvas.clientWidth * part.width, canvas.clientHeight * part.height];
    const tall = Math.max(h, w / ASPECT) * OVER; // the photo's height on the screen
    const spare = (tall * ASPECT - w) / 2;
    const pan = Math.max(-spare, Math.min(spare, ((part.focus ?? rooms[room].focus) - 0.5) * tall * ASPECT)) * Math.min(1, Math.max(0, (spare - 60) / 120));
    const middleX = canvas.clientWidth * part.left + w / 2 - pan;
    const middleY = canvas.clientHeight * part.top + h / 2;
    return [(2 * tall) / canvas.clientWidth, (2 * tall) / canvas.clientHeight, (middleX / canvas.clientWidth) * 2 - 1, 1 - (middleY / canvas.clientHeight) * 2];
  };

  const paint = ({ room, eye, form, burst, shine }: Shot, time: number) => {
    const pictures = ready.get(room);
    if (!pictures) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pictures.photo);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pictures.depth);
    const use = ({ made, at }: typeof solid, from: WebGLBuffer | null) => {
      gl.useProgram(made);
      gl.bindBuffer(gl.ARRAY_BUFFER, from);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1i(at("photo"), 0);
      gl.uniform1i(at("depth"), 1);
      gl.uniform3fv(at("eye"), eye);
      gl.uniform4fv(at("fit"), fitOf(room));
      gl.uniform1f(at("time"), time);
      gl.uniform1f(at("burst"), burst);
    };
    if (form > 0) {
      use(solid, netAt);
      gl.uniform1f(solid.at("form"), form);
      gl.uniform1f(solid.at("light"), rooms[room].light);
      gl.uniform2fv(solid.at("heart"), rooms[room].to);
      gl.enable(gl.DEPTH_TEST);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    }
    if (shine > 0.01) {
      use(lights, dotsAt);
      const tall = (fitOf(room)[1] * canvas.height) / 2;
      gl.uniform1f(lights.at("size"), (tall / high) * 1.25);
      gl.uniform1f(lights.at("shine"), shine * (1 - 0.75 * Math.min(1, form))); // the photo is under them already
      gl.uniform1f(lights.at("bright"), room === "front" || room === "patio" ? 1 : 0.62); // daylight rooms would be a snowstorm
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, count);
    }
  };

  /** Toward the room's way out: far enough to pass what is near, and never through the wall. */
  const toward = (room: Room, far: number): [number, number, number] => {
    const [x, y] = rooms[room].to;
    return [(x - 0.5) * ASPECT * far, (0.5 - y) * far, far];
  };
  const out = (room: Room, t: number): Shot => {
    const go = t ** 2.4;
    return { room, eye: toward(room, go * 9), form: 1 - smooth(0.45, 0.95, t), burst: smooth(0.5, 1.15, t) * 0.6, shine: smooth(0.3, 0.6, t) * (1 - smooth(0.8, 1, t)) };
  };
  const into = (room: Room, t: number, far: number): Shot => ({ room, eye: [0, 0, -far * (1 - easeOut(t))], form: smooth(0.42, 0.98, t), burst: 1 - easeOut(Math.min(1, t * 1.25)), shine: smooth(0, 0.18, t) * (1 - smooth(0.72, 1, t)) });

  const size = () => {
    const [w, h] = [Math.round(canvas.clientWidth * sharp), Math.round(canvas.clientHeight * sharp)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    gl.viewport(0, 0, w, h);
  };
  const draw = (stamp: number) => {
    timer = 0;
    if (closed || !seen) return;
    const step = Math.min(100, stamp - before);
    before = stamp;
    // A computer that can't keep up gets fewer pixels, not a slower house.
    slow = step > 34 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow > 24 && sharp > 0.75) (sharp *= 0.75), (slow = 0);
    size();
    const time = stamp / 1000;
    const ease = 1 - Math.exp(-step / 260);
    if (!shown || calm) shown = { ...frame };
    shown.focus = frame.focus;
    for (const key of ["left", "top", "width", "height"] as const) shown[key] += (frame[key] - shown[key]) * ease;
    const drift = calm ? 0 : 1;
    sway[0] += (hand[0] * 0.13 + Math.sin(time * 0.31) * 0.05 * drift - sway[0]) * ease;
    sway[1] += (hand[1] * 0.05 + Math.sin(time * 0.23 + 1) * 0.015 * drift - sway[1]) * ease;
    gl.enable(gl.BLEND);
    gl.clearColor(0.063, 0.055, 0.118, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const shots: Shot[] = [];
    let speed = 0;
    if (leaving) {
      const t = Math.min(1, (stamp - leaving) / 1100);
      shots.push(out(now, t));
      speed = t;
    } else if (arriving) {
      const t = Math.min(1, (stamp - began) / ARRIVAL);
      shots.push(into(now, t, 5));
      if (t === 1) {
        arriving = false;
        (Object.keys(rooms) as Room[]).forEach((room) => load(room).catch(() => {}));
      }
    } else if (next) {
      const t = Math.min(1, (stamp - began) / (calm ? 500 : FLIGHT));
      if (calm) shots.push({ room: now, eye: [0, 0, 0], form: 2, burst: 0, shine: 0 }, { room: next, eye: [0, 0, 0], form: t * 2, burst: 0, shine: 0 });
      else {
        if (t < 0.52) shots.push(out(now, t / 0.52));
        if (t > 0.36) shots.push(into(next, (t - 0.36) / 0.64, 2.6));
        speed = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 2;
      }
      if (t === 1) (now = next), (next = null);
    } else {
      shots.push({ room: now, eye: [0, 0, 0], form: 2, burst: 0, shine: 0 });
      if (wanted !== now && ready.has(wanted)) (next = wanted), (began = stamp);
    }
    for (const shot of shots) {
      shot.eye = [shot.eye[0] + sway[0], shot.eye[1] + sway[1], shot.eye[2]];
      eyeNow = shot.eye;
      if (shots.length > 1) gl.clear(gl.DEPTH_BUFFER_BIT);
      paint(shot, time);
    }
    onFrame(sway, speed);
    timer = requestAnimationFrame(draw);
  };
  const wake = () => {
    if (timer || closed) return;
    before = performance.now();
    timer = requestAnimationFrame(draw);
  };
  const watch = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
  });
  watch.observe(canvas);
  if (calm) (arriving = false), (Object.keys(rooms) as Room[]).forEach((room) => load(room).catch(() => {}));
  began = performance.now();
  wake();

  return {
    go(room) {
      wanted = room;
      load(room).catch(() => {});
    },
    leave() {
      leaving = performance.now();
    },
    frame(part) {
      frame = part;
    },
    point(x, y) {
      if (!calm) hand = [x, y];
    },
    place(x, y) {
      const fit = fitOf(now);
      const z = 15; // the front of the house, where all the spots are
      const w = z - eyeNow[2];
      const cx = (((x - 0.5) * ASPECT * z - eyeNow[0]) / w) * fit[0] + fit[2];
      const cy = (((0.5 - y) * z - eyeNow[1]) / w) * fit[1] + fit[3];
      return [((cx + 1) / 2) * canvas.clientWidth, ((1 - cy) / 2) * canvas.clientHeight];
    },
    close() {
      closed = true;
      cancelAnimationFrame(timer);
      watch.disconnect();
    },
  };
}
