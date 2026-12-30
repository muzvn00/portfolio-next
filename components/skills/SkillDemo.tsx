"use client";
import type { Project } from "../../lib/catalog/content";
import SkillInstrument, { demos, type DemoId } from "./SkillInstrument";

/** A skill that can be tried on the spot, folded until somebody wants to. */
export default function SkillDemo({
  id,
  projects,
}: {
  id: string;
  projects: Project[];
}) {
  if (!(id in demos)) return null;
  const { project, description } = demos[id as DemoId];
  return (
    <details className="demo">
      <summary>Try {project}</summary>
      <p>{description}</p>
      <SkillInstrument id={id as DemoId} projects={projects} />
    </details>
  );
}
