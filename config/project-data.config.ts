/**
 * Every project on the site. Used by the Work section on the home page and
 * by the full list at /projects.
 *
 * To add one: append to `RAW_PROJECTS` with a new kebab-case `id`. Give it a
 * `shelf` and fill in `story`, `role` and `shots` to show it on the home page.
 * The checks at the bottom run at build time and fail the build when something
 * required is missing. Systems that stay inside a company are described in
 * `private-work.config.ts`.
 */

/** Where a project stands on the home page: work for an employer that anyone can open, personal work, or a hackathon. */
export type Shelf = "employer" | "own" | "hackathon";

export type ProjectId =
  | "mlhuillier-site"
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
  /** Set to show it on the home page. The next three are then required. */
  shelf?: Shelf;
  story?: string;
  role?: string;
  shots?: ProjectShot[];
}

const RAW_PROJECTS: ProjectConfig[] = [
  {
    id: "mlhuillier-site",
    year: 2026,
    name: "M\u00a0Lhuillier website",
    madeAt: "M\u00a0Lhuillier",
    description: "The public website of a financial services company with more than 3,000 branches, and the content system behind its posts.",
    story:
      "News, events, blog posts and promos reach this site through a content system, so a new post needs no change to the code.",
    role: "Responsible for that content system. On the website before this one, I was the one optimizing the pages.",
    skills: ["React", "Next.js", "Node.js"],
    links: [
      { label: "Open the website", href: "https://mlhuillier.com" },
      { label: "Read the news and events", href: "https://mlhuillier.com/news-and-events" },
    ],
    shots: [
      { src: "/work/mlhuillier-promos.webp", alt: "Promos page of the M Lhuillier website, with a jewelry sale at the top and more posts under it", width: 1440, height: 900 },
      { src: "/work/mlhuillier-promos-phone.webp", alt: "The same promos page on a phone", width: 600, height: 1298 },
    ],
    isTeam: true,
    shelf: "employer",
  },
  {
    id: "raf-portfolio",
    year: 2026,
    name: "Raf Caldoza",
    madeAt: "For my brother",
    description: "Portfolio for a video editor: his own frames fly together in 3D and become his showreel.",
    story:
      "My brother edits videos, so his site behaves like an edit. Frames from his real work drift in 3D, fly together as you scroll and turn into his showreel.",
    role: "Everything, including the editor he uses to add videos from his phone without asking me.",
    skills: ["Next.js", "React", "TypeScript", "three.js", "Cloudflare R2"],
    links: [{ label: "Open it", href: "https://raf-s-portfolio.vercel.app" }],
    shots: [{ src: "/work/raf.webp", alt: "Raf Caldoza's site: his name in giant white letters over a dark wall of video frames", width: 1600, height: 1000 }],
    shelf: "own",
  },
  {
    id: "portfolio-v2",
    year: 2025,
    name: "Version 2",
    madeAt: "My second portfolio",
    description: "My second portfolio and the first in Next.js, with a layout inspired by Brittany Chiang. Still online as it was.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
    links: [
      { label: "Open version 2", href: "https://robwilsoncaldosa-v1.vercel.app" },
      { label: "Read its code", href: "https://github.com/robwilsoncaldosa/professional_portfolio/tree/v1" },
    ],
  },
  {
    id: "portfolio",
    year: 2024,
    name: "The notebook",
    madeAt: "My first portfolio",
    description: "My first portfolio: a book you page through, in plain HTML, CSS and JavaScript. Same design, brought up to date in 2026.",
    skills: ["HTML", "CSS", "JavaScript"],
    links: [{ label: "Turn the pages", href: "https://robwilsoncaldosa.github.io/Portfolio/" }],
  },
  {
    id: "sulyap",
    year: 2026,
    name: "Sulyap",
    madeAt: "YouCam API hackathon",
    description: "See two rental dresses on your own photo, next to the cash each one really needs.",
    story:
      "Renting an occasion dress means guessing twice: how it looks on you, and how much cash you need. The AI only changes the picture. Every peso is worked out by plain, tested TypeScript.",
    role: "Sole developer, from product decisions to tests.",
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
    shelf: "hackathon",
  },
  {
    id: "barangay-konek",
    year: 2025,
    name: "Barangay Konek",
    madeAt: "Hacktoberfest Cebu",
    description: "Online requests, live status tracking and role-based dashboards for barangay offices.",
    award: "Best Use of Blockchain, Hacktoberfest Cebu 2025",
    story:
      "Barangay offices ran requests on walk-ins and paper logs, so nobody could say where a request was. In this hackathon build residents file online, watch the status change live and get certificates that can be checked on a test blockchain.",
    role: "Frontend and user flow on a team build, and most of the commits in the repository.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Supabase", "Blockchain", "Claude Code", "Codex"],
    links: [
      { label: "Open it", href: "https://barangay-konek.vercel.app" },
      { label: "Read the code", href: "https://github.com/robwilsoncaldosa/barangay-konek" },
    ],
    shots: [
      { src: "/work/barangay-konek.webp", alt: "Barangay Konek home page with a globe of residents and a Get Started button", width: 1600, height: 1000 },
    ],
    isTeam: true,
    shelf: "hackathon",
  },
  {
    id: "pila-to-tapos",
    year: 2026,
    name: "Pila to Tapos",
    madeAt: "Devpost, Build With AI",
    description: "The whole path to closing a freelancer's BIR registration, before leaving the house.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Claude Code"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/pila-to-tapos" }],
  },
  {
    id: "net-notify",
    year: 2025,
    name: "Net Notify",
    description: "Scheduled, templated SMS billing reminders with delivery status for every message.",
    skills: ["Next.js", "React", "TypeScript", "Tailwind CSS", "SMS Automation"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/-net-notify" }],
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
    id: "shobi-portfolio",
    year: 2025,
    name: "Shobi Portfolio",
    description: "Portfolio for a UI/UX and brand designer.",
    skills: ["Next.js", "React", "TypeScript"],
    links: [{ label: "Read the code", href: "https://github.com/robwilsoncaldosa/shobi-portfolio" }],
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
];

type ShownProject = ProjectConfig & Required<Pick<ProjectConfig, "shelf" | "story" | "role" | "shots">>;

const fail = (message: string): never => {
  throw new Error(`project-data.config: ${message}`);
};

const isShown = (project: ProjectConfig): project is ShownProject => Boolean(project.shelf);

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
    if (project.shelf && !(project.story && project.role && project.shots?.length)) {
      fail(`"${project.id}" is on the home page and needs story, role and shots`);
    }
  }
  return projects;
}

export const PROJECTS = validateProjects(RAW_PROJECTS);
export const SHOWN_PROJECTS: readonly ShownProject[] = PROJECTS.filter(isShown);
export const OTHER_PROJECTS = PROJECTS.filter((project) => !project.shelf);
