import type { Metadata } from 'next';
import { pageMetadata } from '@/config/site.config';
import PageShell from '../_components/pro/PageShell';
import { PROJECTS } from '@/config/project-data.config';

const lead = 'Client work, employer work, hackathons and side projects, newest first. Team projects are marked.';

export const metadata: Metadata = pageMetadata({
  title: 'All projects',
  description: `Every project by Rob Caldosa, from React and Next.js products to ASP.NET Core enterprise systems. ${lead}`,
  path: '/projects',
});

const byYear = [...PROJECTS].sort((a, b) => b.year - a.year || Number(b.isFeatured ?? 0) - Number(a.isFeatured ?? 0));

export default function ProjectsPage() {
  return (
    <PageShell title="All projects." lead={lead}>
      <ul>
        {byYear.map((project) => (
          <li key={project.id} className="grid gap-x-10 gap-y-3 border-t border-seam py-7 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="text-2xl font-extrabold leading-tight tracking-tight [font-stretch:116%] lg:text-3xl">{project.name}</h2>
              <p className="mt-1 text-ash">
                {[project.year, project.madeAt, project.isTeam && 'team project'].filter(Boolean).join(', ')}
              </p>
            </div>
            <div className="lg:col-span-5">
              <p>{project.description}</p>
              {project.award && <p className="mt-2 font-bold text-field">{project.award}</p>}
              <p className="mt-2 font-semibold text-ash">{project.skills.join(', ')}</p>
            </div>
            <div className="lg:col-span-3 lg:text-right">
              {project.links.length > 0 ? (
                <ul className="flex flex-wrap gap-x-6 gap-y-2 text-field lg:justify-end">
                  {project.links.map(({ label, href }) => (
                    <li key={href}>
                      <a href={href} target="_blank" rel="noopener noreferrer" className="link" aria-label={`${label}: ${project.name}`}>
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ash">Not public</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
