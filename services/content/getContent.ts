import "server-only";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { bundled, readContent, type Content } from "../../lib/catalog/content";

async function fetchContent(base: string, key: string) {
  const endpoint = new URL(
    base + (process.env.CONTACT_API_VERSION || "") + "content"
  );
  if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost")
    throw new Error("Content endpoint must use HTTPS");
  const response = await fetch(endpoint, {
    headers: { "Api-Key-Access": key },
    next: { revalidate: 300 },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Content returned ${response.status}`);
  return readContent(await response.json());
}

/** The projects, skills and about rows, from the database. */
export async function getContent(): Promise<Content> {
  const base = process.env.CONTACT_API_URL;
  const key = process.env.CONTACT_API_KEY;
  if (!base || !key) return bundled;
  try {
    return await fetchContent(base, key);
  } catch (error) {
    // On the live site an error keeps the last good page. A build has none yet.
    if (process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD) throw error;
    console.warn("Content: built with the bundled copy.", error);
    return bundled;
  }
}
