// The other visitors of this moment. They come through one WebSocket, whose
// other end is worker/src/visitors.js in portfolio-backend. Whenever it is not
// there, everybody is simply alone, and nothing says so.
import { asLook, type Look } from "../model/look";

export type Someone = {
  id: number;
  name: string;
  look: Look;
  /** "gate", a world, or a world and the room in it. */
  place: string;
  /** Changes with every step, without telling React. Empty until heard. */
  at: number[];
  /** The hole they went through last, and when. */
  passed: { hole: 0 | 1; out: boolean; when: number } | null;
};
export type Me = { name: string; look: Partial<Look>; place: string };

/** How long somebody can still be seen falling into a hole. */
export const falling = 1700;
/** Milliseconds between two steps that are told to the others. */
const pace = 125;
/** Without an answer this often, the rest of the visit is spent alone. */
const patience = 5;

const address = process.env.NEXT_PUBLIC_VISITORS_URL;

const others = new Map<number, Someone>();
const nobody: Someone[] = [];
let list = nobody;
const watchers = new Set<() => void>();
/** The name tags over the canvas, moved by whoever draws the bodies. */
export const tags = new Map<number, HTMLElement>();

let socket: WebSocket | undefined;
let me: Me | null = null;
let known: (name: string) => void = () => {};
let failures = 0;
let again: ReturnType<typeof setTimeout> | undefined;
let beat: ReturnType<typeof setInterval> | undefined;
/** Somebody new has to hear where this visitor is, even if they stand still. */
let news = true;
let told: number[] = [];
let toldAt = 0;

const tell = () => {
  list = others.size ? [...others.values()] : nobody;
  watchers.forEach((watcher) => watcher());
};
export const everybody = () => list;
export const nobodyYet = () => nobody;
export function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

type Visitor = { id: number; name: string; look: unknown; place: string };
function meet({ id, name, look, place }: Visitor) {
  const old = others.get(id);
  if (place === me?.place && old?.place !== place) news = true;
  if (old?.place === place) {
    others.set(id, Object.assign(old, { name, look: asLook(look) }));
    return;
  }
  // Out of one place and into another: between the gate and a world that is a fall.
  const out = place === "gate";
  const world = (out ? old?.place : place)?.split("/")[0];
  const passed =
    old && (out || old.place === "gate")
      ? {
          hole: world === "muzvn00" ? (1 as const) : (0 as const),
          out,
          when: performance.now(),
        }
      : null;
  others.set(id, { id, name, look: asLook(look), place, at: [], passed });
  if (passed && !out) setTimeout(tell, falling + 50);
}

function hear(data: unknown) {
  if (typeof data !== "string" || data === "pong") return;
  const said = JSON.parse(data) as
    | number[]
    | {
        you?: number;
        name: string;
        others?: Visitor[];
        visitor?: Visitor;
        gone?: number;
      };
  if (Array.isArray(said)) {
    const [id, ...at] = said;
    const someone = others.get(id);
    if (!someone) return;
    const first = !someone.at.length;
    someone.at = at;
    if (!first) return;
    // Seen for the first time here, so they come out of the hole now.
    if (someone.passed) someone.passed.when = performance.now();
    return tell();
  }
  if (said.you !== undefined) {
    if (said.name !== me?.name) known(said.name);
    if (!said.others) return;
    others.clear();
    said.others.forEach(meet);
  } else if (said.visitor) meet(said.visitor);
  else if (said.gone !== undefined) others.delete(said.gone);
  tell();
}

function connect() {
  clearTimeout(again);
  if (!address || !me || socket || failures >= patience) return;
  const line = (socket = new WebSocket(address));
  line.onopen = () => {
    failures = 0;
    news = true;
    line.send(JSON.stringify(me));
    // Says that this end is still there. Nobody has to wake up for it.
    beat = setInterval(() => line.send("ping"), 40_000);
  };
  line.onmessage = ({ data }) => {
    if (line === socket) hear(data);
  };
  line.onclose = () => {
    if (line !== socket) return;
    drop();
    failures++;
    again = setTimeout(connect, 1500 * 2 ** failures);
  };
}
function drop() {
  clearInterval(beat);
  socket = undefined;
  if (!others.size) return;
  others.clear();
  tell();
}

/** Shows this visitor to the others, or tells them what has changed. */
export function appear(now: Me, onNamed: (name: string) => void) {
  if (now.place !== me?.place) news = true;
  me = now;
  known = onNamed;
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(me));
  else connect();
}
export function vanish() {
  clearTimeout(again);
  const line = socket;
  me = null;
  failures = 0;
  drop();
  line?.close();
}

/** Tells the next step, if there is one and somebody here to see it. */
export function step(at: number[]) {
  const now = performance.now();
  if (now - toldAt < pace || socket?.readyState !== WebSocket.OPEN) return;
  if (!news && at.every((value, i) => Math.abs(value - told[i]) < 0.002))
    return;
  if (!list.some(({ place }) => place === me?.place)) return;
  news = false;
  told = at;
  toldAt = now;
  socket.send(
    JSON.stringify(at.map((value) => Math.round(value * 1000) / 1000))
  );
}
