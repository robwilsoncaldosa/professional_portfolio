import { EXPERIENCES } from "./experience-data.config";
import { PROJECTS } from "./project-data.config";

/**
 * What a hiring team scans for, strongest first. Nothing here says where a
 * skill was used: that is looked up from the work history and project data,
 * so the section can only claim what those files back up.
 */
const GROUPS: { name: string; skills: { label: string; also?: string[] }[] }[] = [
  {
    name: "Frontend",
    skills: [{ label: "React" }, { label: "Next.js" }, { label: "TypeScript" }, { label: "Tailwind CSS" }, { label: "Storybook" }],
  },
  {
    name: "Backend",
    skills: [
      { label: "Node.js", also: ["Vercel Functions"] },
      { label: "C# and .NET", also: ["C#", ".NET Core", "ASP.NET Core"] },
      { label: "MS SQL" },
      { label: "PostgreSQL", also: ["Supabase"] },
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
    name: "AI tools",
    skills: [{ label: "Claude Code" }, { label: "Codex" }, { label: "Gemini CLI" }, { label: "AI APIs" }],
  },
];

const EMPLOYERS = /Lhuillier|Accenture|DNA Micro|Prince/;

export const SKILLS = GROUPS.map((group) => {
  const skills = group.skills.map(({ label, also = [] }) => {
    const names = new Set([label, ...also]);
    const uses = (skills: string[]) => skills.some((skill) => names.has(skill));
    const jobs = EXPERIENCES.filter((job) => uses(job.skills));
    const projects = PROJECTS.filter((project) => !project.madeAt?.match(EMPLOYERS) && uses(project.skills));
    const places = [...jobs.map((job) => job.shortName), ...projects.slice(0, 3).map((project) => project.name)];
    if (places.length === 0) throw new Error(`skills.config: nothing backs up "${label}"`);
    return { label, places, jobs, today: jobs[0] === EXPERIENCES[0] };
  });
  return {
    name: group.name,
    /** The companies where any of them was used. */
    companies: EXPERIENCES.filter((job) => skills.some(({ jobs }) => jobs.includes(job))).map(({ shortName }) => shortName),
    skills: skills.map(({ label, places, today }) => ({ label, places, today })),
  };
});

/** Also used, but too small or too old to claim a place above. From the resume, projects and certificates. */
export const ALSO_USED = ["JavaScript", "HTML", "CSS", "Angular", "PHP", "Laravel", "MySQL", "Bootstrap", "jQuery", "Git", "Figma", "Jira", "Scrum"];
