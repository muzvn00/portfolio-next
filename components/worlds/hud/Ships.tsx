import { useEffect, useRef } from "react";
import { falling, step, type Someone } from "../core/company";
import { rig } from "../core/rig";
import { useNeighbours } from "../hooks/useCompany";
import { dyes, type Look } from "../model/look";

/** Pictures in one row of ships.webp, from a bank to the left to one to the right. */
const banks = 7;
const rows = Object.keys(dyes);
/** Every ship on the page, one's own among them. */
const hulls = new Map<number, HTMLElement>();
const mineId = -1;
const ease = (rate: number, delta: number) => 1 - Math.exp(-rate * delta);
const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));

/**
 * A spot in front of the holes, counted along the line from one to the other
 * and across it. Every screen has its own shape, but a visitor who flies around
 * a hole flies around that hole for everybody.
 */
function spot(x: number, y: number) {
  const [from, to] = rig.holes;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const square = dx * dx + dy * dy || 1;
  const [ox, oy] = [x - from.x, y - from.y];
  return [(ox * dx + oy * dy) / square, (oy * dx - ox * dy) / square];
}
function onScreen([along, across]: number[]) {
  const [from, to] = rig.holes;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return [from.x + along * dx - across * dy, from.y + along * dy + across * dx];
}

/** Everything one ship remembers from frame to frame. */
const flight = () => ({
  x: NaN,
  y: NaN,
  vx: 0,
  vy: 0,
  heading: 0,
  bank: 0,
  thrust: 0,
});
type Flight = ReturnType<typeof flight>;

/** Puts a ship where it is, turned the way it goes. */
function draw(
  element: HTMLElement,
  ship: Flight,
  [x, y]: number[],
  scale: number,
  delta: number
) {
  if (Number.isNaN(ship.x)) Object.assign(ship, { x, y });
  const soft = ease(14, delta);
  ship.vx += ((x - ship.x) / delta - ship.vx) * soft;
  ship.vy += ((y - ship.y) / delta - ship.vy) * soft;
  Object.assign(ship, { x, y });
  const speed = Math.hypot(ship.vx, ship.vy);
  let turning = 0;
  if (speed > 45) {
    const off = Math.atan2(ship.vx, -ship.vy) - ship.heading;
    turning = Math.atan2(Math.sin(off), Math.cos(off));
    ship.heading += turning * ease(4 + speed / 90, delta);
  }
  ship.bank +=
    (clamp(turning * 1.6, -1, 1) * clamp(speed / 260) - ship.bank) *
    ease(7, delta);
  ship.thrust += (clamp(speed / 900) - ship.thrust) * ease(8, delta);
  const { style } = element;
  style.opacity = `${clamp(scale * 3)}`;
  style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  style.setProperty("--turn", `${ship.heading.toFixed(3)}rad`);
  style.setProperty("--size", scale.toFixed(3));
  style.setProperty("--thrust", ship.thrust.toFixed(3));
  const column = Math.round(((ship.bank + 1) / 2) * (banks - 1));
  style.setProperty("--column", `${column}`);
}

/** On the way into a hole: around it, and smaller with every turn. */
function swirl([x, y]: number[], hole: { x: number; y: number }, k: number) {
  const turn = k * k * 7;
  const left = (1 - k) ** 1.4;
  const [dx, dy] = [x - hole.x, y - hole.y];
  return [
    hole.x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * left,
    hole.y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * left,
  ];
}

const seen = ({ place, at, passed }: Someone) =>
  place === "gate"
    ? at.length > 0
    : !!passed && !passed.out && performance.now() - passed.when < falling;

function Ship({
  id,
  dye,
  name,
}: {
  id: number;
  dye: Look["dye"];
  name: string;
}) {
  return (
    <div
      ref={(element) => {
        if (element) hulls.set(id, element);
        else hulls.delete(id);
      }}
      className="worlds-ship"
      data-own={id === mineId || undefined}
      style={{ "--row": rows.indexOf(dye) } as React.CSSProperties}
    >
      <i />
      <b dir="auto">{name}</b>
    </div>
  );
}

/**
 * In front of the holes every visitor is a small ship. One's own flies where
 * the mouse is, in place of its arrow, or where the glass was touched.
 */
export default function Ships({
  name,
  dye,
  motion,
}: {
  name: string;
  dye: Look["dye"];
  motion: boolean;
}) {
  const others = useNeighbours(seen);
  const root = useRef<HTMLDivElement>(null);
  const crowd = useRef(others);
  useEffect(() => {
    crowd.current = others;
  }, [others]);

  useEffect(() => {
    const stage = root.current!.parentElement!;
    const flights = new Map<number, Flight>();
    const mine = flight();
    // Where a finger has not said anything yet. Not everybody waits in one spot.
    const rest = [0.5, 0.36].map((at) => at + (Math.random() - 0.5) * 0.24);
    const pointer = { x: 0, y: 0, mouse: false, here: false, busy: false };
    const follow = (event: PointerEvent) => {
      const { target } = event;
      Object.assign(pointer, {
        x: event.clientX,
        y: event.clientY,
        mouse: event.pointerType === "mouse",
        here: true,
        // Over something to press, the hand that presses it is clearer.
        busy: target instanceof Element && !target.closest("canvas"),
      });
    };
    const gone = () => (pointer.here = false);
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const delta = clamp((now - last) / 1000, 0.001, 0.05);
      last = now;
      const { dive, holes } = rig;
      const { innerWidth: width, innerHeight: height } = window;
      const small = Math.min(1, Math.max(0.72, width / 1100));

      const own = hulls.get(mineId);
      const steered = pointer.here && pointer.mouse && motion;
      stage.toggleAttribute("data-ship", steered && !pointer.busy);
      if (own) {
        // A mouse is exactly where it is. A finger only says where to go.
        let place = [pointer.x, pointer.y];
        if (!pointer.mouse) {
          const goal = pointer.here ? place : onScreen(rest);
          const soft = Number.isNaN(mine.x) ? 1 : ease(3.2, delta);
          place = [
            (mine.x || 0) + (goal[0] - (mine.x || 0)) * soft,
            (mine.y || 0) + (goal[1] - (mine.y || 0)) * soft,
          ];
        }
        const k = clamp(dive / 0.6);
        const there = k ? swirl(place, holes[rig.aim > 0 ? 1 : 0], k) : place;
        const shown = pointer.mouse
          ? steered && !pointer.busy
          : matchMedia("(pointer: coarse)").matches;
        draw(own, mine, there, shown ? small * (1 - k) : 0, delta);
        if (dive < 0.02 && (pointer.here || !pointer.mouse))
          step(spot(place[0], place[1]));
      }

      for (const { id, at, place, passed } of crowd.current) {
        const element = hulls.get(id);
        if (!element) continue;
        let ship = flights.get(id);
        if (!ship) flights.set(id, (ship = flight()));
        const age = passed ? now - passed.when : 1e4;
        if (place !== "gate") {
          // Gone from the gate, but still to be seen on the way down.
          if (Number.isNaN(ship.x)) continue;
          const k = clamp(age / falling);
          const hole = holes[passed!.hole];
          const from = [ship.x, ship.y];
          const next = swirl(from, hole, clamp(delta * (1.2 + k * 5)));
          draw(element, ship, next, small * (1 - k), delta);
          continue;
        }
        const [x, y] = onScreen(at);
        const goal = [clamp(x, 26, width - 26), clamp(y, 26, height - 40)];
        if (motion) goal[1] += Math.sin(now / 900 + id) * 3;
        if (Number.isNaN(ship.x)) {
          const start = age < 900 ? holes[passed!.hole] : null;
          Object.assign(ship, {
            x: start?.x ?? goal[0],
            y: start?.y ?? goal[1],
          });
        }
        const soft = ease(age < 1500 ? 2.6 : 9, delta);
        draw(
          element,
          ship,
          [
            ship.x + (goal[0] - ship.x) * soft,
            ship.y + (goal[1] - ship.y) * soft,
          ],
          small * clamp(age / 700) * (1 - clamp(dive * 2.5)),
          delta
        );
      }
    };
    frame = requestAnimationFrame(tick);
    stage.addEventListener("pointermove", follow);
    stage.addEventListener("pointerdown", follow);
    stage.addEventListener("pointerleave", gone);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("pointermove", follow);
      stage.removeEventListener("pointerdown", follow);
      stage.removeEventListener("pointerleave", gone);
      stage.removeAttribute("data-ship");
    };
  }, [motion]);

  return (
    <div ref={root} className="worlds-ships" aria-hidden="true">
      {others.map(({ id, name, look }) => (
        <Ship key={id} id={id} dye={look.dye} name={name} />
      ))}
      <Ship id={mineId} dye={dye} name={name} />
    </div>
  );
}
