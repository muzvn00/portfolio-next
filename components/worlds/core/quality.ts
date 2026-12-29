import type { World } from "../../../lib/catalog/world";

/** What is being drawn. Each costs something else, so each keeps its own size. */
export type Load = "still" | "fall" | World;

/**
 * How large each picture is drawn, as a share of its full width. Read by the
 * scene in every frame and written only by `measure` below.
 */
export const quality = {
  /** What the frame being drawn is, or null when it says nothing about speed. */
  load: null as Load | null,
  share: { still: 1, fall: 0.6, anas: 1, muzvn00: 1 } as Record<Load, number>,
};

/** Smaller than this looks worse than a few late frames feel. */
const least: Record<Load, number> = {
  still: 0.5,
  fall: 0.3,
  anas: 0.6,
  muzvn00: 0.6,
};

/** The longest frame that still feels smooth, in milliseconds. */
const smooth = 17.5;
/** The share of a frame the graphics card may fill. */
const room = 0.8;

export type Meter = {
  share: number;
  /** The shortest steady step this screen has shown. */
  beat: number;
  /** Where a trial without a clock on the card started, and what it cost. */
  trial: { from: number; gap: number } | null;
  /** Without that clock: the largest size not yet known to be too much. */
  top: number;
  /** Windows to wait before the next step up, longer after each that failed. */
  wait: number;
  patience: number;
  /** Lowering did not help here: something else is holding the frames. */
  bound: number;
};
export const meter = (share: number): Meter => ({
  share,
  beat: 99,
  trial: null,
  top: 1,
  wait: 2,
  patience: 8,
  bound: 0,
});

const part = (values: number[], at: number) =>
  [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * at)];

/**
 * Decides on the next size from about half a second of frames. Sharpness comes
 * first: a screen of 144 Hz is given every frame only when that costs hardly
 * any, and otherwise an even fraction of them, never fewer than sixty.
 *
 * `costs` is what the graphics card says each frame took. Where no browser
 * tells, sizes are tried instead, and a step that changes nothing is undone:
 * a busy processor or a battery saver must not cost anybody the picture.
 */
export function decide(
  old: Meter,
  gaps: number[],
  costs: number[],
  min: number
): Meter {
  const beat = Math.min(old.beat, Math.max(3, part(gaps, 0.2)));
  const next = { ...old, beat, bound: Math.max(0, old.bound - 1) };
  const pace = Math.min(beat, smooth) * Math.max(1, Math.floor(smooth / beat));
  const keep = (share: number) => Math.min(1, Math.max(min, share));
  const lateFor = (budget: number) =>
    gaps.filter((gap) => gap > budget * 1.35).length / gaps.length;

  if (costs.length >= 8) {
    const cost = part(costs, 0.5);
    const fits = (budget: number) =>
      old.share * Math.sqrt((budget * room) / cost);
    const quick = beat < pace && fits(beat) >= 0.9;
    const want = keep(quick ? fits(beat) : fits(pace));
    // An idle card runs slowly and says so, so frames have to be late as well.
    if (want < old.share * 0.96 && (lateFor(pace) > 0.1 || cost > pace * 0.95))
      return {
        ...next,
        share: Math.max(want, old.share * 0.7),
        // Rest here a while, and longer each time, so the size never swings.
        wait: old.patience,
        patience: Math.min(120, old.patience * 2),
      };
    next.wait = Math.max(0, old.wait - 1);
    if (!next.wait && want > old.share * 1.1 && lateFor(pace) < 0.1)
      next.share = Math.min(want, old.share * 1.2);
    return next;
  }

  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const missed = lateFor(pace);
  const late = missed > 0.15;
  /** The size before was fine: stay there, longer each time this happens. */
  const rest = {
    wait: old.patience,
    patience: Math.min(120, old.patience * 2),
  };
  if (old.trial) {
    const { from, gap } = old.trial;
    next.trial = null;
    if (old.share < from && late && mean > gap * 0.92)
      // Fewer pixels, the same delay: it was never the graphics card.
      return { ...next, share: from, top: from, bound: 40 };
    if (old.share > from && late)
      return { ...next, share: from, top: from, ...rest };
  }
  if (late) {
    if (old.share <= min || next.bound) return next;
    const top = keep(old.share * 0.93);
    // Close to the size that fits, a small step down is enough.
    if (old.top < 1 && missed < 0.4)
      return { ...next, share: top, top, ...rest };
    // One deep step, then small ones back up. A shallow one may fall short of
    // the screen's next beat and look as if it had changed nothing.
    return {
      ...next,
      share: keep(old.share * 0.6),
      top,
      trial: { from: old.share, gap: mean },
      wait: 1,
    };
  }
  next.wait = Math.max(0, old.wait - 1);
  if (old.share < 1 && !next.wait) {
    // Back up to the size that is known to fit, and now and then beyond it.
    if (old.share > old.top * 0.99) next.top = Math.min(1, old.top * 1.1);
    return {
      ...next,
      share: Math.min(next.top, keep(old.share * 1.12)),
      trial: { from: old.share, gap: mean },
      wait: 2,
    };
  }
  return next;
}

const meters = new Map<Load, Meter>();
/** Takes half a second of frames of one kind and sets the size of the next. */
export function measure(load: Load, gaps: number[], costs: number[]) {
  const old = meters.get(load) ?? meter(quality.share[load]);
  const next = decide(old, gaps, costs, least[load]);
  meters.set(load, next);
  quality.share[load] = next.share;
}

type Timer = {
  /** Around the frame, so the card says how long it worked on it. */
  begin(): void;
  end(tag: Load | null): void;
  /** The answers that have come back since. */
  read(take: (tag: Load, milliseconds: number) => void): void;
};
/** The clock inside the graphics card, which only desktop Chromium lends out. */
export function timerOf(gl: WebGL2RenderingContext): Timer | null {
  const clock = gl.getExtension("EXT_disjoint_timer_query_webgl2") as {
    TIME_ELAPSED_EXT: number;
    GPU_DISJOINT_EXT: number;
  } | null;
  if (!clock) return null;
  const asked: { query: WebGLQuery; tag: Load | null }[] = [];
  let open: WebGLQuery | null = null;
  return {
    begin() {
      if (asked.length > 8) return;
      open = gl.createQuery();
      if (open) gl.beginQuery(clock.TIME_ELAPSED_EXT, open);
    },
    end(tag) {
      if (!open) return;
      gl.endQuery(clock.TIME_ELAPSED_EXT);
      asked.push({ query: open, tag });
      open = null;
    },
    read(take) {
      while (
        asked.length &&
        gl.getQueryParameter(asked[0].query, gl.QUERY_RESULT_AVAILABLE)
      ) {
        const { query, tag } = asked.shift()!;
        const time = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        if (tag && time > 0 && !gl.getParameter(clock.GPU_DISJOINT_EXT))
          take(tag, time);
        gl.deleteQuery(query);
      }
    },
  };
}

// Lets a measuring script hold a size still. Not part of the published site.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
  Object.assign(window, { quality });
