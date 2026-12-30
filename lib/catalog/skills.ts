import type { Skill } from "./content";

export const capabilities: Skill[] = [
  {
    id: "frontend",
    chest: "frontend",
    title: "Frontend engineering",
    description:
      "Responsive web experiences, reusable components and state that stays predictable as a product grows.",
    technologies: [
      "JavaScript",
      "TypeScript",
      "Angular · NgRx · NGXS",
      "React · Next.js · Redux",
      "Vue · Nuxt · Pinia",
      "HTML · CSS · Sass · Tailwind",
    ],
    projects: ["searchivo", "trescal"],
  },
  {
    id: "backend",
    chest: "backend",
    title: "Backend & data",
    description:
      "APIs and data-backed applications, connected to clear, useful interfaces.",
    technologies: ["Node.js", "Express", "MongoDB", "PostgreSQL", "MySQL"],
    projects: ["ilm", "bp"],
  },
  {
    id: "mobile",
    chest: "mobile",
    title: "Mobile development",
    description:
      "Mobile experiences with local persistence, device capabilities and thoughtful permission fallbacks.",
    technologies: [
      "React Native",
      "Expo",
      "Localization",
      "Offline-first interfaces",
    ],
    projects: ["qeblah", "sunny", "ilm"],
  },
  {
    id: "tools",
    chest: "tools",
    title: "Libraries & developer tools",
    description:
      "Focused libraries, editor tooling and repeatable local workflows that help other developers build.",
    technologies: [
      "Angular libraries",
      "Typed APIs",
      "VS Code themes",
      "Codex skills",
      "npm",
    ],
    projects: ["extra-pipe", "just-black", "screenloom"],
  },
  {
    id: "quality",
    chest: "quality",
    title: "Quality & delivery",
    description:
      "Automated checks, maintainable workflows and collaboration throughout the development cycle.",
    technologies: [
      "Jest · Jasmine",
      "Cypress",
      "Git · GitHub · GitLab",
      "Docker",
      "Azure DevOps",
      "Agile · Nx · Storybook",
    ],
    projects: ["trescal", "extra-pipe"],
  },
  {
    id: "design",
    chest: "design",
    title: "Design & supporting tools",
    description:
      "Design collaboration and the supporting tools that turn an idea into a usable experience.",
    technologies: [
      "Figma",
      "Adobe XD · Photoshop",
      "WordPress · PrestaShop",
      "UML",
      "Microsoft Office",
    ],
    projects: ["screenloom", "sunny"],
  },
  {
    id: "ai",
    chest: "ai",
    title: "AI workflows",
    description:
      "Retrieval-augmented generation and multi-step workflows with LangGraph.",
    technologies: [
      "RAG",
      "LangChain",
      "LangGraph",
      "CrewAI",
      "Langfuse",
      "LLMOps",
    ],
    projects: [],
  },
];
