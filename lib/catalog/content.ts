import { about } from "./about";
import { archivedPortfolios } from "./archive";
import { projects } from "./projects";
import { capabilities } from "./skills";

export type Link = { label: string; href: string };
export type Project = {
  id: string;
  name: string;
  /** One of `categories`, or a new one, which gets a shelf of its own. */
  category: string;
  description: string;
  technologies: string[];
  image?: string;
  imageAlt?: string;
  links: Link[];
};
/** The chests a skill can lie in. A new shape needs a new model. */
export const chestIds = [
  "frontend",
  "backend",
  "mobile",
  "tools",
  "quality",
  "design",
  "ai",
] as const;
export type ChestId = (typeof chestIds)[number];
export type Skill = {
  id: string;
  title: string;
  description: string;
  technologies: string[];
  /** The projects it was used in, by id. */
  projects: string[];
  chest: ChestId;
};
export type About = {
  id: string;
  title: string;
  text: string;
  /** The small print of its frame in the 3D room. */
  lines: string[];
  links: Link[];
};
export type Content = { projects: Project[]; skills: Skill[]; about: About[] };

/** Shown until the database answers, and when a release is built without it. */
export const bundled: Content = { projects, skills: capabilities, about };

/** Where pictures may come from, besides the site's own folder. */
const pictures = [
  "https://portfolio-images.anasmasti-pro.workers.dev/",
  "https://raw.githubusercontent.com/",
];

const words = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const list = (value: unknown) =>
  Array.isArray(value) ? value.map(words).filter(Boolean) : [];
const links = (value: unknown): Link[] =>
  (Array.isArray(value) ? value : []).flatMap((row) => {
    const link = { label: words(row?.label), href: words(row?.href) };
    return link.label &&
      /^https:\/\//i.test(link.href) &&
      URL.canParse(link.href)
      ? [link]
      : [];
  });
const picture = (value: unknown) => {
  const source = words(value);
  const known =
    /^\/\w/.test(source) || pictures.some((from) => source.startsWith(from));
  return known ? source : undefined;
};

/** Other things in the worlds already answer to these names. */
const taken = ["cat", "letter", "look", "phone", "tv"].concat(
  archivedPortfolios.map(({ id }) => id)
);

/** Keeps the rows that can be shown. One bad row never hides the others. */
function read<T>(
  name: string,
  rows: unknown,
  fallback: T[],
  make: (row: Record<string, unknown>, id: string) => T | null
): T[] {
  const seen = new Set(taken);
  const good = (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const id = words(row?.id);
    const made =
      /^[a-z0-9-]+$/.test(id) && !seen.has(id) ? make(row, id) : null;
    if (!made) {
      console.warn(
        `Content: a row of "${name}" was left out: ${id || "no id"}`
      );
      return [];
    }
    seen.add(id);
    return [made];
  });
  return good.length ? good : fallback;
}

/** Reads what the database sent, which can be anything. */
export function readContent(data: unknown): Content {
  const rows = (data ?? {}) as Record<keyof Content, unknown>;
  return {
    projects: read("projects", rows.projects, projects, (row, id) => {
      const project: Project = {
        id,
        name: words(row.name),
        category: words(row.category),
        description: words(row.description),
        technologies: list(row.technologies),
        image: picture(row.image),
        imageAlt: words(row.imageAlt),
        links: links(row.links),
      };
      const { name, category, description } = project;
      return name && category && description ? project : null;
    }),
    skills: read("skills", rows.skills, capabilities, (row, id) => {
      const wanted = words(row.chest) || id;
      const skill: Skill = {
        id,
        title: words(row.title),
        description: words(row.description),
        technologies: list(row.technologies),
        projects: list(row.projects),
        chest: chestIds.find((chest) => chest === wanted) ?? "tools",
      };
      return skill.title && skill.description ? skill : null;
    }),
    about: read("about", rows.about, about, (row, id) => {
      const part: About = {
        id,
        title: words(row.title),
        text: words(row.text),
        lines: list(row.lines),
        links: links(row.links),
      };
      return part.title && part.text ? part : null;
    }),
  };
}
