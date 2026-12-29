import Image from 'next/image';
import Link from 'next/link';
import { FEATURED_PROJECTS, OTHER_PROJECTS } from '@/config/project-data.config';

type Featured = (typeof FEATURED_PROJECTS)[number];

function Shots({ project, priority }: { project: Featured; priority: boolean }) {
  const phones = project.shots.every((shot) => shot.height > shot.width);
  if (phones) {
    return (
      <div className="uncover overflow-hidden bg-[#12203f]">
        <div className="flex items-start justify-center gap-[6%] px-[8%] pt-[9%]">
          {project.shots.map((shot, index) => (
            <Image
              key={shot.src}
              {...shot}
              alt={shot.alt}
              sizes="(min-width: 1024px) 24vw, 40vw"
              className={`aspect-[39/62] w-[42%] rounded-t-[1.4rem] object-cover object-top ${index ? 'mt-[9%]' : ''}`}
            />
          ))}
        </div>
      </div>
    );
  }
  const [main, second] = project.shots;
  return (
    <div className="relative">
      <div className="uncover overflow-hidden">
        <Image {...main} alt={main.alt} priority={priority} sizes="(min-width: 1024px) 64vw, 100vw" className="h-auto w-full" />
      </div>
      {second && (
        <Image
          {...second}
          alt={second.alt}
          sizes="(min-width: 1024px) 34vw, 60vw"
          className="absolute -bottom-[9%] right-[4%] h-auto w-[52%] shadow-[0_1.5rem_4rem_rgb(0_0_0/0.45)]"
        />
      )}
    </div>
  );
}

export default function Work() {
  return (
    <section id="work" data-surface className="on-ink relative" aria-labelledby="work-title">
      <div className="shell grid gap-8 pb-16 pt-24 lg:grid-cols-12 lg:pb-24 lg:pt-36">
        <h2 id="work-title" className="t-section lg:col-span-8">
          Work you can check for yourself.
        </h2>
        <p className="t-lead text-ash lg:col-span-4 lg:self-end">
          Four products: what was wrong, what I did and what they do now. The source is linked for every one.
        </p>
      </div>

      <div className="space-y-28 lg:space-y-44">
        {FEATURED_PROJECTS.map((project, index) => {
          const flip = index % 2 === 1;
          return (
            <article key={project.id} className="grid gap-y-8 lg:grid-cols-12 lg:gap-x-10" aria-labelledby={`${project.id}-name`}>
              <div className={`lg:col-span-8 ${flip ? 'lg:order-2 lg:col-start-5' : ''}`}>
                <Shots project={project} priority={index === 0} />
              </div>
              <div
                className={`px-[var(--gutter)] lg:col-span-4 lg:self-end ${
                  flip ? 'lg:col-start-1 lg:row-start-1 lg:pr-0' : 'lg:pl-0'
                } ${project.shots.length > 1 && project.shots[0].width > project.shots[0].height ? 'pt-[6%] lg:pt-0' : ''}`}
              >
                <h3 id={`${project.id}-name`} className="t-name">
                  {project.name}
                </h3>
                <p className="mt-2 font-medium text-ash">
                  {[project.madeAt, project.year].filter(Boolean).join(', ')}
                </p>
                {project.award && <p className="mt-4 text-lg font-bold leading-snug text-field">{project.award}</p>}
                <dl className="mt-7 space-y-4">
                  <div>
                    <dt className="t-term">The problem</dt>
                    <dd className="text-ash">{project.problem}</dd>
                  </div>
                  <div>
                    <dt className="t-term">My part</dt>
                    <dd className="text-ash">{project.role}</dd>
                  </div>
                  <div>
                    <dt className="t-term">What it does now</dt>
                    <dd className="text-ash">{project.result}</dd>
                  </div>
                </dl>
                <p className="mt-6 font-semibold">{project.skills.join(', ')}</p>
                <ul className="mt-6 flex flex-wrap gap-x-7 gap-y-3 text-field">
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

      <div className="shell py-24 lg:py-36">
        <p className="t-lead max-w-3xl">
          {OTHER_PROJECTS.length} more, from a web point of sale to enterprise tax software.{' '}
          <Link href="/projects" className="link whitespace-nowrap text-field">
            See every project
          </Link>
        </p>
      </div>
    </section>
  );
}
