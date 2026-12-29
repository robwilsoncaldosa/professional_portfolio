/**
 * Every project on the site. Used by the Work section on the home page and
 * by the full list at /projects.
 *
 * To add one: append to `RAW_PROJECTS` with a new kebab-case `id`. Set
 * `isFeatured` and fill in `problem`, `role`, `result` and `shots` to show it
 * on the home page. The checks at the bottom run at build time and fail the
 * build when something required is missing.
 */

export type ProjectId =
  | "barangay-konek"
  | "sulyap"
  | "pila-to-tapos"
  | "net-notify"
  | "iras"
  | "linkhaus"
  | "borak"
  | "aliplace"
  | "raf-portfolio"
  | "shobi-portfolio"
  | "swiftpos"
  | "portfolio-v1"
  | "portfolio-v2"
  | "portfolio"
  | "lp4y-capstone"
  | "gorentals"
  | "platform-7"
  | "aim"
  | "lsm";

export interface ProjectLink {
  label: string;
  href: string;
}

export interface ProjectShot {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface ProjectConfig {
  id: ProjectId;
  year: number;
  name: string;
  /** Employer, client or event. */
  madeAt?: string;
  description: string;
  skills: string[];
  links: ProjectLink[];
  /** Recognition the project received. */
  award?: string;
  /** Built with other people. Shown so nobody mistakes team work for solo work. */
  isTeam?: boolean;
  isFeatured?: boolean;
  /** The next four are required when `isFeatured` is set. */
  problem?: string;
  role?: string;
  result?: string;
  shots?: ProjectShot[];
}

const RAW_PROJECTS: ProjectConfig[] = [
  {
    id: "barangay-konek",
    year: 2025,
    name: "Barangay Konek",
    madeAt: "Hacktoberfest Cebu",
    description: "Online requests, live status tracking and role-based dashboards for barangay offices.",
    award: "Best Use of Blockchain, Hacktoberfest Cebu 2025",
    problem:
      "Barangay offices ran resident requests and certificates through walk-ins and paper logs, so nobody could say where a request was.",
    role: "Frontend and user flow on a team build, and most of the commits in the repository.",
    result:
      "A working hackathon build. Residents file online and watch the status change live, staff get role-based dashboards with in-app chat, and certificates can be verified on a blockchain testnet.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Supabase", "Blockchain", "Claude Code", "Codex"],
    links: [
      { label: "Open it", href: "https://barangay-konek.vercel.app" },
      { label: "Read the code", href: "https://github.com/robwilsoncaldosa/barangay-konek" },
    ],
    shots: [
      { src: "/work/barangay-konek.webp", alt: "Barangay Konek home page with a globe of residents and a Get Started button", width: 1600, height: 1000 },
    ],
    isTeam: true,
    isFeatured: true,
  },
  {
    id: "sulyap",
    year: 2026,
    name: "Sulyap",
    madeAt: "YouCam API hackathon",
    description: "See two rental dresses on your own photo, next to the cash each one really needs.",
    problem:
      "Renting an occasion dress means guessing twice: how it will look on you, and how much cash you need after fees and deposits.",
    role: "Sole developer, from product decisions to tests.",
    result:
      "Live, with real AI try-on renders. The AI only ever changes the picture. Every peso is worked out by plain, tested TypeScript in whole centavos.",
    skills: ["React", "TypeScript", "AI APIs", "Vercel Functions", "Playwright", "Vitest"],
    links: [
      { label: "Open it", href: "https://sulyap-gilt.vercel.app" },
      { label: "Read the code", href: "https://github.com/robwilsoncaldosa/sulyap" },
      { label: "Watch the demo", href: "https://youtu.be/YgNzSFA-P7Y" },
    ],
    shots: [
      { src: "/work/sulyap-occasion.webp", alt: "Sulyap first step: rental dates and cash limit beside a sage green dress", width: 1600, height: 1000 },
      { src: "/work/sulyap-shortlist.webp", alt: "Sulyap shortlist: dresses with rent and total cash needed", width: 1600, height: 1000 },
    ],
    isFeatured: true,
  },
  {
    id: "pila-to-tapos",
    year: 2026,
    name: "Pila to Tapos",
    madeAt: "Devpost, Build With AI",
    description: "The whole path to closing a freelancer's BIR registration, before leaving the house.",
    problem:
      "Closing a freelance tax registration takes several documents and two visits, and most people learn what is missing at the counter.",
    role: "Product decisions, sources and the checks. Claude Code wrote most of the code inside those limits.",
    result:
      "One plan with every document, fee and visit, plus a phone queue ticket and waiting-room screen. A script fails unless each quote matches the official text word for word.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Claude Code"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/pila-to-tapos" }],
    shots: [
      { src: "/work/pila-plan.webp", alt: "Pila to Tapos plan screen: one document missing, bring 30 pesos, about three working days", width: 780, height: 1600 },
      { src: "/work/pila-line.webp", alt: "Pila to Tapos queue ticket B-001 with all documents ready", width: 780, height: 1600 },
    ],
    isFeatured: true,
  },
  {
    id: "net-notify",
    year: 2025,
    name: "Net Notify",
    description: "Scheduled, templated SMS billing reminders with delivery status for every message.",
    problem: "Monthly billing reminders went out by copying customer details into text messages, one at a time.",
    role: "Sole developer: interface, scheduling and the SMS layer.",
    result:
      "Customer details merge into templates, messages go out on a schedule, and each one reports whether it was delivered.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "SMS Automation"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/-net-notify" }],
    shots: [
      { src: "/work/net-notify.webp", alt: "Net Notify customer table with SMS template and overdue reminder buttons; customer data is blurred", width: 1536, height: 1024 },
    ],
    isFeatured: true,
  },
  {
    id: "iras",
    year: 2025,
    name: "IRAS",
    madeAt: "Accenture",
    description: "Digital tax services, built as part of an Accenture team in the Philippines.",
    skills: ["ASP.NET Core", "Docker", "Angular"],
    links: [],
    isTeam: true,
  },
  {
    id: "linkhaus",
    year: 2025,
    name: "LinkHaus",
    description: "A creator's link page, native ad placements and payouts in one product.",
    skills: ["Next.js", "React", "Tailwind CSS", "T3 Stack", "Supabase", "Prisma"],
    links: [{ label: "Open it", href: "https://linkthree-bice.vercel.app" }],
    isTeam: true,
  },
  {
    id: "borak",
    year: 2025,
    name: "Borak",
    description: "Booking site for Cebu tour packages and van transfers.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
    links: [{ label: "Open it", href: "https://borak.vercel.app" }],
    isTeam: true,
  },
  {
    id: "aliplace",
    year: 2025,
    name: "AliPlace",
    description: "Property search with an interactive map and filterable listings.",
    skills: ["Next.js", "React", "Tailwind CSS"],
    links: [],
    isTeam: true,
  },
  {
    id: "raf-portfolio",
    year: 2025,
    name: "Raf Portfolio",
    description: "Portfolio for a video editor, dancer and virtual assistant.",
    skills: ["Next.js", "React"],
    links: [{ label: "Open it", href: "https://raf-s-portfolio.vercel.app/" }],
  },
  {
    id: "shobi-portfolio",
    year: 2025,
    name: "Shobi Portfolio",
    description: "Portfolio for a UI/UX and brand designer.",
    skills: ["Next.js", "React", "TypeScript"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/shobi-portfolio" }],
  },
  {
    id: "portfolio-v2",
    year: 2026,
    name: "This site, version 2",
    description: "The first one with an After Hours side, still online as it was.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "three.js"],
    links: [
      { label: "Open it", href: "https://robwilsoncaldosa-v2.vercel.app" },
      { label: "Read the code", href: "https://github.com/robwilsoncaldosa/professional_portfolio/tree/v2" },
    ],
  },
  {
    id: "portfolio-v1",
    year: 2025,
    name: "This site, version 1",
    description: "The portfolio before After Hours, still online as it was.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
    links: [
      { label: "Open it", href: "https://robwilsoncaldosa-v1.vercel.app" },
      { label: "Read the code", href: "https://github.com/robwilsoncaldosa/professional_portfolio/tree/v1" },
    ],
  },
  {
    id: "swiftpos",
    year: 2024,
    name: "SwiftPOS",
    description: "Point of sale for the web with secure sign-in and a short checkout.",
    skills: ["Next.js", "TypeScript", "Tailwind CSS"],
    links: [{ label: "Open it", href: "https://rjk-pos.vercel.app" }],
  },
  {
    id: "gorentals",
    year: 2024,
    name: "MyGo Gorentals",
    madeAt: "DNA Micro",
    description: "Marketing site kept fast and consistent on the company's shared components.",
    skills: ["Next.js", "React", "Tailwind CSS"],
    links: [],
    isTeam: true,
  },
  {
    id: "platform-7",
    year: 2024,
    name: "Platform",
    madeAt: "DNA Micro",
    description: "Shared component framework with per-project branding, used across DNA Micro products.",
    skills: ["React", "Next.js", "Storybook"],
    links: [],
    isTeam: true,
  },
  {
    id: "lp4y-capstone",
    year: 2023,
    name: "LP4Y Capstone",
    madeAt: "LP4Y",
    description: "Programme coordination and participant management for a youth non-profit.",
    skills: ["Laravel", "PHP", "JavaScript"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/LP4YCapstone" }],
  },
  {
    id: "aim",
    year: 2023,
    name: "AIM",
    madeAt: "Prince Retail",
    description: "Application management with hierarchical data and proactive notifications.",
    skills: ["C#", ".NET Core", "JavaScript"],
    links: [],
    isTeam: true,
  },
  {
    id: "lsm",
    year: 2023,
    name: "LSM Toolbox",
    madeAt: "Prince Retail",
    description: "Approval workflows between regional managers and headquarters.",
    skills: ["C#", ".NET Core", "JavaScript"],
    links: [],
    isTeam: true,
  },
  {
    id: "portfolio",
    year: 2024,
    name: "First portfolio",
    description: "My first portfolio, in plain HTML, CSS and JavaScript.",
    skills: ["HTML", "CSS", "JavaScript"],
    links: [{ label: "Open it", href: "https://robwilsoncaldosa.github.io/Portfolio/" }],
  },
];

type FeaturedProject = ProjectConfig & Required<Pick<ProjectConfig, "problem" | "role" | "result" | "shots">>;

const fail = (message: string): never => {
  throw new Error(`project-data.config: ${message}`);
};

const isFeatured = (project: ProjectConfig): project is FeaturedProject => Boolean(project.isFeatured);

function validateProjects(projects: ProjectConfig[]): readonly ProjectConfig[] {
  const seen = new Set<string>();
  for (const project of projects) {
    for (const key of [project.id, project.name]) {
      if (!key || seen.has(key)) fail(`missing or duplicate id or name "${key}"`);
      seen.add(key);
    }
    if (!Number.isInteger(project.year)) fail(`"${project.id}" has an invalid year`);
    if (!project.description) fail(`"${project.id}" has no description`);
    if (project.skills.length === 0) fail(`"${project.id}" has no skills`);
    for (const { href } of project.links) {
      if (!URL.canParse(href) || !href.startsWith("https://")) fail(`"${project.id}" has an invalid link "${href}"`);
    }
    if (project.isFeatured && !(project.problem && project.role && project.result && project.shots?.length)) {
      fail(`featured project "${project.id}" needs problem, role, result and shots`);
    }
  }
  return projects;
}

export const PROJECTS = validateProjects(RAW_PROJECTS);
export const FEATURED_PROJECTS: readonly FeaturedProject[] = PROJECTS.filter(isFeatured);
export const OTHER_PROJECTS = PROJECTS.filter((project) => !project.isFeatured);
