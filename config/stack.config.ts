import { EXPERIENCES } from "./experience-data.config";
import { FEATURED_PROJECTS, PROJECTS } from "./project-data.config";

/**
 * Skills shown in the Stack table. Nothing here says where a skill was used:
 * that is looked up from the work history and project data, so the table can
 * only claim what those files back up.
 */
const GROUPS: { name: string; skills: { label: string; also?: string[] }[] }[] = [
  {
    name: "Frontend",
    skills: [
      { label: "React" },
      { label: "Next.js" },
      { label: "TypeScript" },
      { label: "JavaScript" },
      { label: "Tailwind CSS" },
      { label: "Storybook" },
      { label: "Angular" },
    ],
  },
  {
    name: "Backend",
    skills: [
      { label: "Node.js", also: ["Vercel Functions"] },
      { label: "C# and .NET", also: ["C#", ".NET Core", "ASP.NET Core"] },
      { label: "MS SQL" },
      { label: "PostgreSQL with Supabase", also: ["Supabase"] },
      { label: "Kafka" },
    ],
  },
  {
    name: "Cloud and delivery",
    skills: [
      { label: "Docker" },
      { label: "Google Cloud", also: ["Cloud Run"] },
      { label: "Azure" },
      { label: "Microservices" },
      { label: "Automated tests", also: ["Playwright", "Vitest"] },
    ],
  },
  {
    name: "AI",
    skills: [{ label: "Claude Code" }, { label: "Codex" }, { label: "Gemini CLI" }, { label: "AI APIs" }],
  },
];

export const STACK_PLACES = [
  ...EXPERIENCES.map(({ id, shortName }) => ({ id: id as string, name: shortName })),
  { id: "projects", name: "Own projects" },
];

export const STACK = GROUPS.map((group) => ({
  name: group.name,
  skills: group.skills.map(({ label, also = [] }) => {
    const names = new Set([label, ...also]);
    const uses = (skills: string[]) => skills.some((skill) => names.has(skill));
    const places = EXPERIENCES.filter((job) => uses(job.skills)).map((job) => job.id as string);
    if (PROJECTS.some((project) => !project.madeAt?.match(/Accenture|DNA Micro|Prince/) && uses(project.skills))) {
      places.push("projects");
    }
    if (places.length === 0) throw new Error(`stack.config: nothing backs up "${label}"`);
    return {
      label,
      places,
      projects: FEATURED_PROJECTS.filter((project) => uses(project.skills)).map((project) => project.name),
    };
  }),
}));

/** Also used, but too small or too old to claim a row. From the resume, projects and certificates. */
export const ALSO_USED = ["HTML", "CSS", "PHP", "Laravel", "MySQL", "Bootstrap", "jQuery", "Git", "Figma", "Jira", "Scrum"];
