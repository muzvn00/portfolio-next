import type { About } from "./content";

export const about: About[] = [
  {
    id: "anas",
    title: "Anas Masti",
    text: "I’m Anas Masti, a full-stack JavaScript engineer in Casablanca, Morocco. I build web and mobile apps, and the tools other developers build with.",
    lines: [
      "Full-stack JavaScript engineer",
      "Casablanca, Morocco",
      "Web, mobile, developer tools",
    ],
    links: [
      { label: "GitHub", href: "https://github.com/muzvn00" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/anasmasti/" },
    ],
  },
  {
    id: "angular",
    title: "Angular contributor",
    text: "I contribute to Angular, and write libraries for it: Searchivo for search and Extra Pipe for templates.",
    lines: ["Anas Masti", "github.com/muzvn00"],
    links: [{ label: "GitHub", href: "https://github.com/muzvn00" }],
  },
  {
    id: "yovi",
    title: "Yovi Labs",
    text: "The workshop where my open-source libraries and developer tools live. Everything is there to read, use and improve.",
    lines: [
      "Open-source libraries and tools that make the next build better",
      "github.com/yovi-labs",
    ],
    links: [{ label: "Yovi Labs", href: "https://github.com/yovi-labs" }],
  },
  {
    id: "casablanca",
    title: "Casablanca",
    text: "Where I live and work: a port city on the Atlantic, at 33.57° north and 7.59° west.",
    lines: ["33.57° N, 7.59° W"],
    links: [],
  },
  {
    id: "muzvn00",
    title: "Muzvn00",
    text: "Me, after hours. As Muzvn00 I play games and record them. That world is behind the second black hole.",
    lines: ["The same person, after hours", "Games, rain and a warm TV"],
    links: [{ label: "X", href: "https://x.com/muzvn00" }],
  },
];
