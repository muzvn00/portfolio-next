import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plain } from "../components/worlds/model/look";

/** The other end of the line, as this test plays it. */
class Line {
  static OPEN = 1;
  static all: Line[] = [];
  readyState = 0;
  sent: unknown[] = [];
  onopen = () => {};
  onclose = () => {};
  onmessage: (event: { data: string }) => void = () => {};
  constructor(public url: string) {
    Line.all.push(this);
  }
  send(data: string) {
    this.sent.push(data === "ping" ? data : JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose();
  }
  open() {
    this.readyState = 1;
    this.onopen();
  }
  say(data: unknown) {
    this.onmessage({ data: JSON.stringify(data) });
  }
}
const me = { name: "Vega 12", look: plain, place: "gate" };
const visitor = (id: number, place = "gate") => ({
  id,
  name: `Mizar ${id}`,
  look: { dye: "garnet", clothes: "nothing" },
  place,
});

const load = () => import("../components/worlds/core/company");
let company: Awaited<ReturnType<typeof load>>;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Line);
  vi.stubEnv("NEXT_PUBLIC_VISITORS_URL", "ws://room.test/visitors");
  vi.resetModules();
  Line.all = [];
  company = await load();
});
afterEach(() => {
  company.vanish();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function meet(named = vi.fn()) {
  company.appear(me, named);
  const line = Line.all.at(-1)!;
  line.open();
  line.say({ you: 1, name: "Vega 12", others: [visitor(2)] });
  return line;
}

describe("the other visitors", () => {
  it("are there, dressed in clothes that exist", () => {
    const line = meet();
    expect(line.sent).toEqual([me]);
    expect(company.everybody()).toMatchObject([
      { id: 2, name: "Mizar 2", at: [], look: { ...plain, dye: "garnet" } },
    ]);
    line.say([2, 0.5, 0.25]);
    expect(company.everybody()[0].at).toEqual([0.5, 0.25]);
    line.say({ gone: 2 });
    expect(company.everybody()).toEqual([]);
  });

  it("hear of steps only when they can see them, and not too often", () => {
    const line = meet();
    vi.advanceTimersByTime(200);
    company.step([0.1, 0.2]);
    company.step([0.2, 0.2]);
    expect(line.sent.slice(1)).toEqual([[0.1, 0.2]]);
    vi.advanceTimersByTime(200);
    company.step([0.1, 0.2]);
    expect(line.sent).toHaveLength(2);
    // Whoever comes in later has to hear it, too.
    line.say({ visitor: visitor(3) });
    company.step([0.1, 0.2]);
    expect(line.sent).toHaveLength(3);
    // Alone in a world there is nothing to say.
    company.appear({ ...me, place: "anas" }, vi.fn());
    vi.advanceTimersByTime(200);
    company.step([4, 5, 0]);
    expect(line.sent).toHaveLength(4);
  });

  it("fall through the hole of the world they go to", () => {
    const line = meet();
    line.say([2, 0.5, 0.25]);
    line.say({ visitor: visitor(2, "muzvn00") });
    expect(company.everybody()[0]).toMatchObject({
      at: [],
      passed: { hole: 1, out: false },
    });
    line.say({ visitor: visitor(2) });
    expect(company.everybody()[0].passed).toMatchObject({ hole: 1, out: true });
  });

  it("know one by the name the server allows", () => {
    const named = vi.fn();
    const line = meet(named);
    expect(named).not.toHaveBeenCalled();
    company.appear({ ...me, name: "Admin" }, named);
    line.say({ you: 1, name: "Vega 12" });
    expect(named).toHaveBeenCalledWith("Vega 12");
  });

  it("are looked for again after a break, but not forever", () => {
    meet().close();
    expect(company.everybody()).toEqual([]);
    vi.advanceTimersByTime(3_000);
    expect(Line.all).toHaveLength(2);
    for (let i = 0; i < 9; i++) {
      Line.all.at(-1)!.close();
      vi.advanceTimersByTime(120_000);
    }
    expect(Line.all).toHaveLength(5);
  });

  it("do not see somebody who left", () => {
    const line = meet();
    company.vanish();
    expect(line.readyState).toBe(3);
    vi.advanceTimersByTime(120_000);
    expect(Line.all).toHaveLength(1);
  });
});
