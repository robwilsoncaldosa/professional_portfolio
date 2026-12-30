import { EXPERIENCES } from "./experience-data.config";
import { PROJECTS } from "./project-data.config";

/**
 * What a hiring team scans for, strongest first. Nothing here says where a
 * skill was used: that is looked up from the work history and project data,
 * so the section can only claim what those files back up.
 */
const GROUPS: { name: string; proof: string; skills: { label: string; also?: string[] }[] }[] = [
  {
    name: "Frontend",
    proof: "Customer and branch applications at M\u00a0Lhuillier, and the shared component library behind every DNA Micro project.",
    skills: [{ label: "React" }, { label: "Next.js" }, { label: "TypeScript" }, { label: "Tailwind CSS" }, { label: "Storybook" }],
  },
  {
    name: "Backend",
    proof: "Financial services in Node.js today. Before that, enterprise systems in .NET at Accenture and Prince Retail.",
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
    proof: "Containers on Google Cloud Run today, microservices on Azure before.",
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
    proof: "Used every day to explore, refactor and draft tests. A person reads every change.",
    skills: [{ label: "Claude Code" }, { label: "Codex" }, { label: "Gemini CLI" }, { label: "AI APIs" }],
  },
];

const EMPLOYERS = /Lhuillier|Accenture|DNA Micro|Prince/;

export const SKILLS = GROUPS.map((group) => ({
  ...group,
  skills: group.skills.map(({ label, also = [] }) => {
    const names = new Set([label, ...also]);
    const uses = (skills: string[]) => skills.some((skill) => names.has(skill));
    const jobs = EXPERIENCES.filter((job) => uses(job.skills));
    const projects = PROJECTS.filter((project) => !project.madeAt?.match(EMPLOYERS) && uses(project.skills));
    const places = [...jobs.map((job) => job.shortName), ...projects.slice(0, 3).map((project) => project.name)];
    if (places.length === 0) throw new Error(`skills.config: nothing backs up "${label}"`);
    return { label, places, today: jobs[0] === EXPERIENCES[0] };
  }),
}));

/** Also used, but too small or too old to claim a place above. From the resume, projects and certificates. */
export const ALSO_USED = ["JavaScript", "HTML", "CSS", "Angular", "PHP", "Laravel", "MySQL", "Bootstrap", "jQuery", "Git", "Figma", "Jira", "Scrum"];
