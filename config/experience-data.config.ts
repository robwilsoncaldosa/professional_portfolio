/** One image with every employer's logo in its own colours. The pins and the plain fallback both use it. */
export const LOGO_SHEET = { src: "/logos/pins.webp", width: 1416, height: 666 } as const;

export interface LogoCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Work history, newest first. */
export interface ExperienceConfig {
  id: "mlhuillier" | "accenture" | "dna-micro" | "prince-retail";
  shortName: string;
  company: string;
  title: string;
  period: string;
  place: string;
  description: string;
  points: string[];
  skills: string[];
  href?: string;
  /** Where the logo sits on the sheet, in its pixels. */
  logo: LogoCell;
  /** The name to write beside a logo that is only a symbol, measured in its own letter size: where its ink begins, how wide it is, and how high the symbol stands. */
  word?: { text: string; left: number; width: number; symbol: number };
}

export const EXPERIENCES: readonly ExperienceConfig[] = [
  {
    id: "mlhuillier",
    shortName: "M\u00a0Lhuillier",
    company: "Technology Group M Lhuillier Financial Services, Inc.",
    title: "Senior Software Developer",
    period: "Feb 2026 to now",
    place: "Cebu City",
    description:
      "Financial services applications for branches, internal teams and customers, where an outage or a wrong total is a real person waiting at a counter.",
    points: [
      "Lead developer on the revamp of the loan system, designed and built full stack",
      "Handle the admin view pages for loan transactions",
      "Responsible for the CMS behind the news, events, blog and promos on mlhuillier.com",
      "Ship containerised services with Docker on Google Cloud Run",
      "Use Claude Code, Codex and Gemini CLI daily for exploration, refactoring and test drafts, with human review on every change",
    ],
    skills: ["React", "Next.js", "TypeScript", "Node.js", "NestJS", "MySQL", "Docker", "Google Cloud", "Cloud Run", "Claude Code", "Codex", "Gemini CLI"],
    href: "https://mlhuillier.com",
    logo: { x: 8, y: 8, w: 1400, h: 146 },
  },
  {
    id: "accenture",
    shortName: "Accenture",
    company: "Accenture",
    title: "Package App Development Analyst",
    period: "2025 to Jan 2026",
    place: "Cebu IT Park",
    description:
      "Enterprise systems for clients in several industries, carried from requirements to deployment with teams across time zones.",
    points: [
      "Developed enterprise applications in C#, ASP.NET Core and MS SQL",
      "Deployed containerised microservices with Docker and Azure",
      "Connected services with Kafka for event-driven communication",
    ],
    skills: ["C#", "ASP.NET Core", "MS SQL", "Docker", "Azure", "Kafka", "Microservices", "Angular"],
    href: "https://www.accenture.com/ph-en",
    logo: { x: 8, y: 358, w: 280, h: 300 },
    word: { text: "Accenture", left: 0.014, width: 4.785, symbol: 0.84 },
  },
  {
    id: "dna-micro",
    shortName: "DNA\u00a0Micro",
    company: "DNA Micro Software Inc",
    title: "Full Stack Developer",
    period: "2024 to 2025",
    place: "Cebu City",
    description: "The shared frontend components behind DNA Micro's projects.",
    points: [
      "Built and maintained core components used across all projects",
      "Set up a shared UI library with Storybook and Tailwind CSS",
      "Worked with analysts, designers and product managers to ship features",
    ],
    skills: ["React", "Next.js", "TypeScript", "JavaScript", "Node.js", "Tailwind CSS", "Storybook"],
    href: "https://www.dnamicro.com/",
    logo: { x: 8, y: 162, w: 1120, h: 188 },
  },
  {
    id: "prince-retail",
    shortName: "Prince Retail",
    company: "Prince Retail Group of Companies",
    title: "Full Stack Developer",
    period: "Feb to Nov 2023",
    place: "Mandaue City",
    description:
      "AIM and the LSM Toolbox: internal systems for hierarchical data, notifications and the approvals regional managers sent to headquarters.",
    points: [
      "Built web applications in C#, .NET Core and JavaScript",
      "Designed responsive interfaces with Bootstrap and jQuery",
    ],
    skills: ["C#", ".NET Core", "JavaScript", "jQuery", "Bootstrap"],
    href: "https://www.princeretail.com/",
    logo: { x: 296, y: 358, w: 300, h: 300 },
    word: { text: "Prince Retail", left: 0.064, width: 5.683, symbol: 1.2 },
  },
];
