import { describe, expect, it } from "vitest";
import { seeded, Take } from "../components/audio/synth";

describe("one resonance", () => {
  it.each([
    [55, 0.6],
    [1318.51, 0.75],
    [10100, 0.06],
  ])("is a sine of %d Hz that dies away", (hz, decay) => {
    const rate = 48000;
    const take = new Take(rate, 1, seeded(7));
    take.mode(0, hz, decay, 0.8);
    const phase = seeded(7)() * Math.PI * 2;
    let worst = 0;
    for (let n = 0; n < Math.min(rate, decay * 7 * rate); n++) {
      const sine = Math.sin((2 * Math.PI * hz * n) / rate + phase);
      const wanted =
        0.8 *
        Math.SQRT1_2 *
        sine *
        Math.exp(-n / (decay * rate)) *
        Math.min(1, n / 24);
      worst = Math.max(worst, Math.abs(take.l[n] - wanted));
    }
    expect(worst).toBeLessThan(1e-6);
  });
});
