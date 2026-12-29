import Image from 'next/image';
import Link from 'next/link';
import { FEATURED_PROJECTS, OTHER_PROJECTS } from '@/config/project-data.config';
import SectionHead from './SectionHead';

type Featured = (typeof FEATURED_PROJECTS)[number];

/** Same height for both pictures of a row, whatever is in them. */
function Shots({ project }: { project: Featured }) {
  const phones = project.shots.every((shot) => shot.height > shot.width);
  const [main] = project.shots;
  return (
    <div className="shot uncover h-[clamp(14rem,58vw,24rem)] overflow-hidden rounded-xl bg-tint lg:h-[clamp(20rem,29vw,30rem)]">
      {phones ? (
        <div className="flex h-full items-start justify-center gap-[7%] pt-[7%]">
          {project.shots.map((shot, index) => (
            <Image key={shot.src} {...shot} alt={shot.alt} sizes="(min-width: 1024px) 18vw, 40vw" className={`h-auto w-[36%] rounded-t-[1.1rem] ${index ? 'mt-[9%]' : ''}`} />
          ))}
        </div>
      ) : (
        <Image {...main} alt={main.alt} sizes="(min-width: 1024px) 58vw, 100vw" className="h-full w-full object-cover object-left-top" />
      )}
    </div>
  );
}

/** Straight after the first screen: four products, each understood in one look. The story is one click further. */
export default function Work() {
  return (
    <section id="work" data-surface className="on-paper shell relative pb-24 pt-20 lg:pb-32 lg:pt-28" aria-labelledby="work-title">
      <SectionHead id="work-title" title="Work you can check for yourself.">
        Four products. The source is linked for every one.
      </SectionHead>

      <div className="mt-12 grid gap-x-10 gap-y-16 lg:mt-16 lg:grid-cols-12 lg:gap-y-24">
        {FEATURED_PROJECTS.map((project, index) => (
          <article
            key={project.id}
            // Wide and narrow change places from row to row.
            className={index % 4 === 0 || index % 4 === 3 ? 'lg:col-span-7' : 'lg:col-span-5'}
            aria-labelledby={`${project.id}-name`}
          >
            <Shots project={project} />
            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-6">
              <h3 id={`${project.id}-name`} className="t-name">
                {project.name}
              </h3>
              <p className="text-ash">{[project.madeAt, project.year].filter(Boolean).join(', ')}</p>
            </div>
            <p className="t-lead mt-2 max-w-[38rem]">{project.description}</p>
            {project.award && <p className="mt-3 font-semibold text-accent">{project.award}</p>}
            <p className="mt-3 text-ash">{project.skills.join(', ')}</p>
            <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-accent">
              {project.links.map(({ label, href }) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="link" aria-label={`${label}: ${project.name}`}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <details className="more mt-2">
              <summary>The story behind it</summary>
              <dl className="max-w-[38rem] space-y-3 pb-2 pt-1">
                {[
                  { term: 'The problem', text: project.problem },
                  { term: 'My part', text: project.role },
                  { term: 'What it does now', text: project.result },
                ].map(({ term, text }) => (
                  <div key={term}>
                    <dt className="font-semibold">{term}</dt>
                    <dd className="text-ash">{text}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </article>
        ))}
      </div>

      <p className="t-lead mt-16 max-w-3xl lg:mt-20">
        {OTHER_PROJECTS.length} more, from a web point of sale to enterprise tax software.{' '}
        <Link href="/projects" className="link whitespace-nowrap text-accent">
          See every project
        </Link>
      </p>
    </section>
  );
}
