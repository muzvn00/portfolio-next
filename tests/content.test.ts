import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bundled, readContent } from "../lib/catalog/content";
import { getContent } from "../services/content/getContent";

vi.mock("server-only", () => ({}));
const project = {
  id: "new-app",
  name: "New app",
  category: "Web Apps",
  description: "Something new.",
};

describe("rows from the database", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it("say the same as the bundled copy when they are the same", () => {
    const copy = JSON.parse(JSON.stringify(bundled));
    expect(JSON.parse(JSON.stringify(readContent(copy)))).toEqual(copy);
    expect(warn).not.toHaveBeenCalled();
  });

  it("need only a few fields", () => {
    const { projects, skills } = readContent({
      projects: [project],
      skills: [
        { id: "games", title: "Games", description: "Verse.", chest: "boat" },
      ],
    });
    expect(projects).toEqual([
      expect.objectContaining({ ...project, technologies: [], links: [] }),
    ]);
    // A chest that has no model becomes one that has.
    expect(skills[0].chest).toBe("tools");
  });

  it("leave out what cannot be shown, and keep the rest", () => {
    const { projects } = readContent({
      projects: [
        null,
        "text",
        { ...project, id: "No spaces" },
        { ...project, id: "no-name", name: "" },
        { ...project, id: "phone" },
        { ...project, id: "old-portfolio" },
        project,
        { ...project, name: "The same id again" },
      ],
    });
    expect(projects.map(({ name }) => name)).toEqual(["New app"]);
    expect(warn).toHaveBeenCalledTimes(7);
  });

  it("only lead to safe links and known pictures", () => {
    const read = (image: string) =>
      readContent({
        projects: [
          {
            ...project,
            image,
            links: [
              { label: "Bad", href: "javascript:alert(1)" },
              { label: "", href: "https://example.com" },
              { label: "Good", href: "https://example.com/a" },
            ],
          },
        ],
      }).projects[0];
    expect(read("/images/a.png").links).toEqual([
      { label: "Good", href: "https://example.com/a" },
    ]);
    expect(read("/images/a.png").image).toBe("/images/a.png");
    for (const logo of [
      "https://portfolio-images.anasmasti-pro.workers.dev/projects/a.png",
      "https://raw.githubusercontent.com/yovi-labs/a/main/a.svg",
    ])
      expect(read(logo).image).toBe(logo);
    for (const other of [
      "https://example.com/a.png",
      "//example.com/a.png",
      "https://raw.githubusercontent.com.example.com/a.png",
      "data:image/png;base64,AAAA",
    ])
      expect(read(other).image, other).toBeUndefined();
  });

  it("fall back to the bundled copy when a collection is empty", () => {
    expect(readContent({ projects: [] })).toEqual(bundled);
    expect(readContent(null)).toEqual(bundled);
  });
});

describe("the database", () => {
  beforeEach(() => {
    vi.stubEnv("CONTACT_API_URL", "https://api.example.com/api/");
    vi.stubEnv("CONTACT_API_VERSION", "v1/");
    vi.stubEnv("CONTACT_API_KEY", "key");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is asked with the key", async () => {
    const fetch = vi.fn(async () => Response.json({ projects: [project] }));
    vi.stubGlobal("fetch", fetch);
    expect((await getContent()).projects[0].name).toBe("New app");
    const [address, options] = fetch.mock.calls[0] as unknown as [
      URL,
      RequestInit,
    ];
    expect(address.href).toBe("https://api.example.com/api/v1/content");
    expect(options.headers).toEqual({ "Api-Key-Access": "key" });
  });

  it("is not needed for a build, but an error on the live site stays one", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 }))
    );
    // Next then keeps showing the last good page.
    await expect(getContent()).rejects.toThrow("503");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(await getContent()).toBe(bundled);
  });

  it("never sends the key over an open line", async () => {
    vi.stubEnv("CONTACT_API_URL", "http://api.example.com/api/");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(getContent()).rejects.toThrow("HTTPS");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("is left alone when nothing is configured", async () => {
    vi.stubEnv("CONTACT_API_URL", "");
    expect(await getContent()).toBe(bundled);
  });
});
