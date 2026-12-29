import Image from 'next/image';
import Link from 'next/link';
import { FEATURED_PROJECTS, OTHER_PROJECTS } from '@/config/project-data.config';
import SectionHead from './SectionHead';

type Featured = (typeof FEATURED_PROJECTS)[number];

function Shots({ project }: { project: Featured }) {
  const phones = project.shots.every((shot) => shot.height > shot.width);
  if (phones) {
    return (
      <div data-in="shot" className="overflow-hidden rounded-xl bg-tint">
        <div className="flex items-start justify-center gap-[6%] px-[8%] pt-[8%]">
          {project.shots.map((shot, index) => (
            <Image
              key={shot.src}
              {...shot}
              alt={shot.alt}
              sizes="(min-width: 1024px) 24vw, 40vw"
              className={`aspect-[39/56] w-[38%] rounded-t-[1.2rem] object-cover object-top ${index ? 'mt-[8%]' : ''}`}
            />
          ))}
        </div>
      </div>
    );
  }
  const [main, second] = project.shots;
  return (
    <div className="relative">
      <div data-in="shot" className="overflow-hidden rounded-xl">
        <Image {...main} alt={main.alt} sizes="(min-width: 1024px) 60vw, 100vw" className="h-auto w-full" />
      </div>
      {second && (
        <div data-drift="64" className="absolute -bottom-[8%] right-[-3%] w-[48%]">
          <Image
            {...second}
            alt={second.alt}
            data-in="rise"
            sizes="(min-width: 1024px) 30vw, 56vw"
            className="h-auto w-full rounded-lg shadow-[0_1.25rem_3rem_rgb(12_18_16/0.22)]"
          />
        </div>
      )}
    </div>
  );
}

export default function Work() {
  return (
    <section id="work" data-surface className="on-paper shell relative py-24 lg:py-36" aria-labelledby="work-title">
      <SectionHead id="work-title" title="Work you can check for yourself.">
        Four products: what was wrong, what I did and what they do now. The source is linked for every one.
      </SectionHead>

      <div className="mt-14 space-y-24 lg:mt-20 lg:space-y-36">
        {FEATURED_PROJECTS.map((project, index) => {
          const flip = index % 2 === 1;
          return (
            <article key={project.id} className="grid gap-x-10 gap-y-8 lg:grid-cols-12 xl:gap-x-16" aria-labelledby={`${project.id}-name`}>
              <div className={`lg:col-span-8 ${flip ? 'lg:order-2' : ''} ${project.shots.length > 1 ? 'pb-[5%] lg:pb-0' : ''}`}>
                <Shots project={project} />
              </div>
              <div data-in="rise" className="lg:col-span-4 lg:self-center">
                <h3 id={`${project.id}-name`} className="t-name">
                  {project.name}
                </h3>
                <p className="mt-1 text-ash">{[project.madeAt, project.year].filter(Boolean).join(', ')}</p>
                {project.award && <p className="mt-3 font-semibold leading-snug text-accent">{project.award}</p>}
                <dl className="mt-6 space-y-3.5">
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
                <p className="mt-5 font-semibold">{project.skills.join(', ')}</p>
                <ul className="mt-5 flex flex-wrap gap-x-7 gap-y-3 text-accent">
                  {project.links.map(({ label, href }) => (
                    <li key={href}>
                      <a href={href} target="_blank" rel="noopener noreferrer" className="link" aria-label={`${label}: ${project.name}`}>
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>

      <p data-in="rise" className="t-lead mt-20 max-w-3xl lg:mt-28">
        {OTHER_PROJECTS.length} more, from a web point of sale to enterprise tax software.{' '}
        <Link href="/projects" className="link whitespace-nowrap text-accent">
          See every project
        </Link>
      </p>
    </section>
  );
}
