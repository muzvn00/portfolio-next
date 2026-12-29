import { describe, expect, it } from "vitest";
import { decide, meter, type Meter } from "../components/worlds/core/quality";

/** A computer: how long its card needs at full size, and what else holds it up. */
type Machine = {
  screen: number;
  card: number;
  other?: number;
  clock?: boolean;
  /** How unevenly it works, as a share of each frame. */
  uneven?: number;
};

/** Runs windows of frames, as Pulse does, and returns every size it chose. */
function run(machine: Machine, windows: number, start: Meter = meter(1)) {
  const { screen, card, other = 0, clock = true, uneven = 0 } = machine;
  const sizes: number[] = [];
  let state = start;
  for (let i = 0; i < windows; i++) {
    const cost = 1 + card * state.share ** 2;
    const gapOf = (at: number) => {
      const spent = Math.max(cost * (1 + uneven * Math.sin(at * 1.7)), other);
      return Math.ceil(spent / screen - 1e-6) * screen;
    };
    const count = Math.max(12, Math.round(600 / gapOf(0)));
    const gaps = Array.from({ length: count }, (_, at) => gapOf(at));
    state = decide(state, gaps, clock ? gaps.map(() => cost) : [], 0.5);
    sizes.push(state.share);
  }
  return { sizes, state, last: sizes.at(-1)! };
}

describe("quality", () => {
  it("stays whole on a fast card", () => {
    expect(run({ screen: 6.94, card: 3 }, 20).last).toBe(1);
    expect(run({ screen: 16.7, card: 9 }, 20).last).toBe(1);
  });

  it("does not chase 144 frames at the price of sharpness", () => {
    // Sixty frames and more at full size, though never 144.
    expect(run({ screen: 6.94, card: 9.5 }, 20).last).toBe(1);
  });

  it("shrinks for a slow card until frames are on time, then rests", () => {
    const { sizes, last } = run({ screen: 16.7, card: 30 }, 60);
    expect(last).toBeLessThan(0.75);
    expect(1 + 30 * last ** 2).toBeLessThan(16.7);
    expect(new Set(sizes.slice(20)).size).toBeLessThan(3);
  });

  it("comes back once whatever kept the card busy is over", () => {
    const busy = run({ screen: 16.7, card: 60 }, 12);
    expect(busy.last).toBeLessThan(0.6);
    expect(run({ screen: 16.7, card: 8 }, 130, busy.state).last).toBe(1);
  });

  for (const clock of [true, false])
    it(`keeps the picture when the card is not to blame, ${clock ? "with" : "without"} its clock`, () => {
      // A busy processor, and a battery saver that allows thirty frames.
      expect(run({ screen: 16.7, card: 5, other: 30, clock }, 30).last).toBe(1);
      expect(run({ screen: 33.3, card: 5, clock }, 30).last).toBe(1);
    });

  it("finds a size by trying where no clock is lent out", () => {
    const { last } = run({ screen: 16.7, card: 25, clock: false }, 60);
    expect(last).toBeLessThan(0.85);
    expect(last).toBeGreaterThan(0.5);
  });

  it("remembers where it failed instead of climbing there again and again", () => {
    for (const screen of [6.94, 16.7]) {
      const slow = { screen, card: 19, uneven: 0.25, clock: false };
      const settled = run(slow, 200).sizes.slice(60);
      expect(Math.min(...settled)).toBeGreaterThan(0.6);
      // A look upward now and then, and otherwise rest.
      const moves = settled.filter((size, i) => i && size !== settled[i - 1]);
      expect(moves.length).toBeLessThan(14);
    }
  });

  it("comes back without a clock too", () => {
    const busy = run({ screen: 16.7, card: 40, clock: false }, 20);
    expect(busy.last).toBeLessThan(0.75);
    const after = run({ screen: 16.7, card: 8, clock: false }, 130, busy.state);
    expect(after.last).toBe(1);
  });
});
