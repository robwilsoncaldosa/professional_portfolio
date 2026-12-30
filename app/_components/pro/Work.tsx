import Image from 'next/image';
import Link from 'next/link';
import { OTHER_PROJECTS, SHOWN_PROJECTS } from '@/config/project-data.config';
import SectionHead from './SectionHead';

type Shown = (typeof SHOWN_PROJECTS)[number];

const employer = SHOWN_PROJECTS.filter(({ shelf }) => shelf === 'employer');
const own = SHOWN_PROJECTS.filter(({ shelf }) => shelf === 'own');
const hackathons = SHOWN_PROJECTS.filter(({ shelf }) => shelf === 'hackathon');

function Picture({ project, sizes }: { project: Shown; sizes: string }) {
  const [main] = project.shots;
  return (
    <div>
      <div data-in="shot" className="overflow-hidden rounded-xl">
        <Image {...main} alt={main.alt} sizes={sizes} className="aspect-[16/10] h-auto w-full object-cover object-top" />
      </div>
    </div>
  );
}

function Links({ project }: { project: Shown }) {
  if (!project.links.length) return null;
  return (
    <ul className="mt-5 flex flex-wrap gap-x-7 gap-y-5 text-accent">
      {project.links.map(({ label, href }) => (
        <li key={href}>
          <a href={href} target="_blank" rel="noopener noreferrer" className="link" aria-label={`${label}: ${project.name}`}>
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Story({ project }: { project: Shown }) {
  return (
    <>
      <h4 id={`${project.id}-name`} className="t-name">
        {project.name}
      </h4>
      <p className="mt-1 text-ash">{[project.madeAt, project.year].filter(Boolean).join(', ')}</p>
      {project.award && <p className="mt-3 font-semibold leading-snug text-accent">{project.award}</p>}
      <p className="mt-4">{project.story}</p>
      <p className="mt-3 text-ash">
        <span className="font-semibold text-ink">My part.</span> {project.role}
      </p>
      <p className="mt-4 font-semibold">{project.skills.join(', ')}</p>
      <Links project={project} />
    </>
  );
}

/** Two beside each other. */
function Pair({ projects }: { projects: Shown[] }) {
  return (
    <div className="mt-8 grid gap-x-10 gap-y-14 md:grid-cols-2 lg:mt-10">
      {projects.map((project) => (
        <article key={project.id} aria-labelledby={`${project.id}-name`}>
          <Picture project={project} sizes="(min-width: 768px) 46vw, 100vw" />
          <div data-in="rise" className="mt-6 max-w-[36rem]">
            <Story project={project} />
          </div>
        </article>
      ))}
    </div>
  );
}

/** What anyone can open: the public site of his employer first, then what he made outside of work, newest first. */
export default function Work() {
  return (
    <section data-surface className="on-paper shell relative pb-10 pt-20 lg:pb-16 lg:pt-32" aria-labelledby="work-title">
      <SectionHead id="work-title" title="And this part anyone can open.">
        One public website from my job, then personal projects and hackathons.
      </SectionHead>

      {employer.map((project) => {
        const [desk, phone] = project.shots;
        return (
          <article key={project.id} className="mt-10 lg:mt-16" aria-labelledby={`${project.id}-name`}>
            <div className="relative pb-[8%] lg:pb-0">
              <div data-in="shot" className="overflow-hidden rounded-xl bg-[#fbeceb] lg:mr-[13%]">
                <Image {...desk} alt={desk.alt} sizes="(min-width: 1024px) 80vw, 100vw" className="h-auto w-full" />
              </div>
              {phone && (
                <div data-drift="56" className="absolute bottom-0 right-0 w-[24%] lg:-bottom-[6%] lg:w-[19%]">
                  <Image
                    {...phone}
                    alt={phone.alt}
                    data-in="rise"
                    sizes="(min-width: 1024px) 19vw, 24vw"
                    className="h-auto w-full rounded-[clamp(0.6rem,1.6vw,1.6rem)] shadow-[0_1.25rem_3rem_rgb(12_18_16/0.24)]"
                  />
                </div>
              )}
            </div>
            <div data-in="rise" className="mt-6 max-w-[44rem] lg:mt-10">
              <Story project={project} />
            </div>
          </article>
        );
      })}

      <h3 data-in="wipe" className="mt-20 border-t border-seam pt-4 text-xl font-semibold tracking-tight lg:mt-32">
        Personal projects
      </h3>
      {own.map((project, i) => (
        <article
          key={project.id}
          className={`grid items-center gap-x-12 gap-y-6 lg:grid-cols-12 ${i ? 'mt-16 lg:mt-24' : 'mt-8 lg:mt-10'}`}
          aria-labelledby={`${project.id}-name`}
        >
          <div className={i % 2 ? 'lg:order-last lg:col-span-7' : 'lg:col-span-7'}>
            <Picture project={project} sizes="(min-width: 1024px) 56vw, 100vw" />
          </div>
          <div data-in="rise" className="lg:col-span-5">
            <Story project={project} />
          </div>
        </article>
      ))}

      <h3 data-in="wipe" className="mt-20 border-t border-seam pt-4 text-xl font-semibold tracking-tight lg:mt-32">
        At hackathons
      </h3>
      <Pair projects={hackathons} />

      <p data-in="rise" className="t-lead mt-14 max-w-3xl lg:mt-24">
        {OTHER_PROJECTS.length} more, from a web point of sale to enterprise tax software.{' '}
        <Link href="/projects" className="link whitespace-nowrap text-accent">
          See every project
        </Link>
        . And this site has a past:{' '}
        <Link href="/versions" className="link whitespace-nowrap text-accent">
          see its versions
        </Link>
      </p>
    </section>
  );
}
