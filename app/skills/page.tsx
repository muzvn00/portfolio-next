import type { Metadata } from "next";
import Link from "next/link";
import Place from "../../components/places/Place";
import SkillDemo from "../../components/skills/SkillDemo";
import { getContent } from "../../services/content/getContent";
export const revalidate = 300;
export const metadata: Metadata = {
  title: "Skills",
  description:
    "Frontend, backend, mobile, developer tools, quality, design and AI workflows, with the projects behind them.",
  alternates: { canonical: "/skills" },
};
export default async function SkillsPage() {
  const { skills, projects } = await getContent();
  return (
    <Place
      id="skills"
      intro={
        <p className="place-lead">
          What I work with, and the projects behind it. Some of it you can try
          right here.
        </p>
      }
    >
      {skills.map(({ id, title, description, technologies, projects: ids }) => {
        const used = projects.filter((project) => ids.includes(project.id));
        return (
          <section
            key={id}
            id={id}
            className="shelf"
            aria-labelledby={`${id}-title`}
          >
            <h2 id={`${id}-title`}>{title}</h2>
            <div className="skill">
              <p className="skill-say">{description}</p>
              <ul className="skill-parts" aria-label={`${title} technologies`}>
                {technologies.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
              {used.length > 0 && (
                <p className="quiet">
                  Used in{" "}
                  {used.map((project, index) => (
                    <span key={project.id}>
                      {index > 0 && ", "}
                      <Link href={`/projects#${project.id}`}>
                        {project.name}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
              <SkillDemo id={id} projects={projects} />
            </div>
          </section>
        );
      })}
    </Place>
  );
}
