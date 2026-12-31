import { FiArrowUpRight } from "react-icons/fi";
import { archivedPortfolios } from "../../../lib/catalog/archive";
import type { Link } from "../../../lib/catalog/content";
import { videos as featured } from "../../../lib/catalog/videos";
import type { MediumPost } from "../../../lib/feeds/medium";
import type { GameplayVideo } from "../../../lib/feeds/youtube";
import { content } from "../model/rooms";
import Letter from "./Letter";
import Sheet from "./Sheet";
import Television from "./Television";

const Links = ({ links }: { links: Link[] }) =>
  links.length > 0 && (
    <p className="worlds-links">
      {links.map(({ label, href }) => (
        <a key={href} href={href} target="_blank" rel="noreferrer">
          {label}
          <FiArrowUpRight aria-hidden="true" />
        </a>
      ))}
    </p>
  );

/** What an exhibit has to say, beside it. */
export default function Panel({
  place,
  exhibit,
  posts,
  videos,
  onSent,
  onClose,
}: {
  place: string | null;
  exhibit: string;
  posts: MediumPost[];
  videos: GameplayVideo[] | null | undefined;
  onSent: () => void;
  onClose: () => void;
}) {
  if (exhibit === "tv")
    return (
      <Television
        videos={videos?.length ? videos : featured}
        onClose={onClose}
      />
    );
  const letter = exhibit === "letter" || exhibit === "phone";
  const plaque =
    place === "about" && content.about.find(({ id }) => id === exhibit);
  const project =
    place === "projects" &&
    [...content.projects, ...archivedPortfolios].find(
      ({ id }) => id === exhibit
    );
  const skill =
    place === "skills" && content.skills.find(({ id }) => id === exhibit);
  const post = place === "writing" ? posts[+exhibit] : undefined;
  return (
    <Sheet
      label="Details"
      kind={letter ? exhibit : undefined}
      onClose={onClose}
    >
      {letter && <Letter phone={exhibit === "phone"} onSent={onSent} />}
      {plaque && (
        <>
          <h2>{plaque.title}</h2>
          <p>{plaque.text}</p>
          <Links links={plaque.links} />
        </>
      )}
      {project && (
        <>
          <h2>{project.name}</h2>
          <p>{project.description}</p>
          <p className="worlds-parts">{project.technologies.join(", ")}</p>
          <Links links={project.links} />
        </>
      )}
      {skill && (
        <>
          <h2>{skill.title}</h2>
          <p>{skill.description}</p>
          <ul>
            {skill.technologies.map((technology) => (
              <li key={technology}>{technology}</li>
            ))}
          </ul>
        </>
      )}
      {place === "writing" && (
        <>
          <h2>{post?.title ?? "Stories by Anas"}</h2>
          <p>
            {post
              ? `Published ${post.date}. The full story is on Medium.`
              : "The latest stories could not be fetched. All of them are on Medium."}
          </p>
          <Links
            links={[
              {
                label: post ? "Read the story" : "Open Medium",
                href: post?.link ?? "https://anasmasti.medium.com/",
              },
            ]}
          />
        </>
      )}
    </Sheet>
  );
}
