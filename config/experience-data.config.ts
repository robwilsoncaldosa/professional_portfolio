/** One image with every employer's logo in the page's own two inks. The pin wall and the plain fallback both use it. */
export const LOGO_SHEET = { src: "/logos/pins.webp", width: 1024, height: 520 } as const;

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
  /** The year it began, which the pin wall shows beside the logo. */
  since: string;
  place: string;
  description: string;
  points: string[];
  skills: string[];
  href?: string;
  /** Where the logo sits on the sheet, in its pixels. */
  logo: LogoCell;
}

export const EXPERIENCES: readonly ExperienceConfig[] = [
  {
    id: "mlhuillier",
    shortName: "M\u00a0Lhuillier",
    company: "Technology Group M Lhuillier Financial Services, Inc.",
    title: "Senior Software Developer",
    period: "Feb 2026 to now",
    since: "2026",
    place: "Cebu City",
    description:
      "Financial services applications for branches, internal teams and customers, where an outage or a wrong total is a real person waiting at a counter.",
    points: [
      "Build and maintain applications in React, Next.js and Node.js",
      "Ship containerised services with Docker on Google Cloud Run",
      "Use Claude Code, Codex and Gemini CLI daily for exploration, refactoring and test drafts, with human review on every change",
    ],
    skills: ["React", "Next.js", "Node.js", "Docker", "Google Cloud", "Cloud Run", "Claude Code", "Codex", "Gemini CLI"],
    logo: { x: 8, y: 8, w: 1008, h: 105 },
  },
  {
    id: "accenture",
    shortName: "Accenture",
    company: "Accenture",
    title: "Package App Development Analyst",
    period: "2025 to Jan 2026",
    since: "2025",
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
    logo: { x: 8, y: 250, w: 252, h: 270 },
  },
  {
    id: "dna-micro",
    shortName: "DNA\u00a0Micro",
    company: "DNA Micro Software Inc",
    title: "Full Stack Developer",
    period: "2024 to 2025",
    since: "2024",
    place: "Cebu City",
    description: "The shared frontend components behind DNA Micro's projects.",
    points: [
      "Built and maintained core components used across all projects",
      "Set up a shared UI library with Storybook and Tailwind CSS",
      "Worked with analysts, designers and product managers to ship features",
    ],
    skills: ["React", "Next.js", "TypeScript", "JavaScript", "Node.js", "Tailwind CSS", "Storybook"],
    href: "https://www.dnamicro.com/",
    logo: { x: 8, y: 128, w: 700, h: 118 },
  },
  {
    id: "prince-retail",
    shortName: "Prince Retail",
    company: "Prince Retail Group of Companies",
    title: "Full Stack Developer",
    period: "Feb to Nov 2023",
    since: "2023",
    place: "Mandaue City",
    description:
      "AIM and the LSM Toolbox: internal systems for hierarchical data, notifications and the approvals regional managers sent to headquarters.",
    points: [
      "Built web applications in C#, .NET Core and JavaScript",
      "Designed responsive interfaces with Bootstrap and jQuery",
    ],
    skills: ["C#", ".NET Core", "JavaScript", "jQuery", "Bootstrap"],
    href: "https://www.princeretail.com/",
    logo: { x: 270, y: 246, w: 270, h: 270 },
  },
];
