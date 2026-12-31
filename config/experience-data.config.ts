/** One image with every employer's logo in its own colours. The pins and the plain fallback both use it. */
export const LOGO_SHEET = { src: "/logos/pins.webp", width: 1416, height: 666 } as const;

export interface LogoCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Work history, newest first. Most of these systems belong to the employer and
 * stay behind its login. Words only, and general ones: no pictures, no internal
 * addresses, nothing about how they are protected. Say "team" where it was a
 * team. A figure only when it was really measured, with where and when.
 */
export interface ExperienceConfig {
  id: "mlhuillier" | "accenture" | "dna-micro" | "prince-retail";
  shortName: string;
  company: string;
  title: string;
  period: string;
  place: string;
  /** The one piece of work to remember from this job. Every job has one, shown in the same way. */
  featured: {
    name: string;
    /** What it is and who uses it, then his part in it. */
    text: string;
    more?: string;
    /** Up to three things worth reading in large letters: a measured number, or a word. */
    facts: readonly { what: string; value: string; note: string }[];
    /** Where the numbers come from. */
    measured?: string;
  };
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
    featured: {
      name: "Loan system",
      text: "The life of a loan, from application and approval to release, payments and closing, used by company staff. I am the lead developer of its full revamp, frontend and backend, with the team.",
      more: "The new screens carry less clutter: shared tables, cards and dialogs, key amounts on top, dates shown as steps. I also handle the admin view pages for loan transactions, and the content system of mlhuillier.com.",
      facts: [
        { what: "Loans list", value: "0.5 to 0.7 s", note: "from 1.2 to 1.5 s" },
        { what: "Operations dashboard", value: "0.5 s", note: "from 1.3 to 1.4 s" },
        { what: "Main dashboard", value: "0.35 s", note: "from 0.9 s" },
      ],
      measured: "Response times before and after tuning the new version, measured in development, November 2026.",
    },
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
    featured: {
      name: "Tax services",
      text: "Digital tax services for a client: C# services behind Angular screens.",
      facts: [
        { what: "My part", value: "Requirements to deployment", note: "with teams across time zones" },
        { what: "Shipped as", value: "Containers", note: "microservices with Docker and Azure" },
        { what: "Connected by", value: "Kafka", note: "events carried between the services" },
      ],
    },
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
    featured: {
      name: "Shared component framework",
      text: "The frontend base every DNA Micro product was built on. I built and maintained its core components and advanced form fields, together with analysts, designers and product managers.",
      facts: [
        { what: "Branding", value: "Per project", note: "one base, each product with its own look" },
        { what: "Component library", value: "Storybook", note: "set up with Tailwind CSS" },
        { what: "Built on it", value: "MyGo Gorentals", note: "a marketing site I kept fast and consistent" },
      ],
    },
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
    featured: {
      name: "Application and approval systems",
      text: "Two internal web applications for headquarters and the regional managers, with responsive screens.",
      facts: [
        { what: "Applications", value: "AIM", note: "the company's applications in one hierarchy, with notifications" },
        { what: "Approvals", value: "LSM Toolbox", note: "requests from regional managers to headquarters" },
      ],
    },
    skills: ["C#", ".NET Core", "JavaScript", "jQuery", "Bootstrap"],
    href: "https://www.princeretail.com/",
    logo: { x: 296, y: 358, w: 300, h: 300 },
    word: { text: "Prince Retail", left: 0.064, width: 5.683, symbol: 1.2 },
  },
];
