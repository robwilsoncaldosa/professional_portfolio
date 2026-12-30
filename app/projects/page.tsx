import type { Metadata } from 'next';
import { pageMetadata } from '@/config/site.config';
import PageShell from '../_components/pro/PageShell';
import { PROJECTS } from '@/config/project-data.config';

const lead = 'Employer work, family and client work, hackathons and side projects, newest first. Team projects are marked, and what belongs to a company stays private.';

export const metadata: Metadata = pageMetadata({
  title: 'All projects',
  description: `Every project by Rob Caldosa, from React and Next.js products to ASP.NET Core enterprise systems. ${lead}`,
  path: '/projects',
});

const byYear = [...PROJECTS].sort((a, b) => b.year - a.year || Number(Boolean(b.shelf)) - Number(Boolean(a.shelf)));

export default function ProjectsPage() {
  return (
    <PageShell title="All projects." lead={lead}>
      <ul>
        {byYear.map((project) => (
          <li key={project.id} className="grid gap-x-10 gap-y-3 border-t border-seam py-7 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="text-2xl font-semibold leading-tight tracking-tight lg:text-3xl">{project.name}</h2>
              <p className="mt-1 text-ash">
                {[project.madeAt, project.year, project.isTeam && 'team project'].filter(Boolean).join(', ')}
              </p>
            </div>
            <div className="lg:col-span-5">
              <p>{project.description}</p>
              {project.award && <p className="mt-2 font-semibold text-accent">{project.award}</p>}
              <p className="mt-2 font-semibold text-ash">{project.skills.join(', ')}</p>
            </div>
            <div className="lg:col-span-3 lg:text-right">
              {project.links.length > 0 ? (
                <ul className="flex flex-wrap gap-x-6 gap-y-2 text-accent lg:justify-end">
                  {project.links.map(({ label, href }) => (
                    <li key={href}>
                      <a href={href} target="_blank" rel="noopener noreferrer" className="link" aria-label={`${label}: ${project.name}`}>
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ash">Private</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
