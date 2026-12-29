import { EXPERIENCES } from '@/config/experience-data.config';
import JobWall from './JobWall';
import SectionHead from './SectionHead';

/** Four jobs, newest first. The pin wall beside them shows the company and the year of the one being read. */
export default function Experience() {
  return (
    <section id="experience" data-surface className="on-paper relative pb-10 pt-24 lg:pb-16 lg:pt-32" aria-labelledby="experience-title">
      <div className="shell">
        <SectionHead id="experience-title" title="Four companies, from retail systems to financial services.">
          Newest first: my position, the dates, and what I was trusted with.
        </SectionHead>
      </div>

      <JobWall>
        {EXPERIENCES.map((job) => (
          <article
            key={job.id}
            id={`job-${job.id}`}
            className="flex min-h-[64svh] scroll-mt-[calc(var(--header)+18rem)] flex-col justify-center py-10 lg:min-h-[calc(100svh-var(--header))] lg:scroll-mt-[var(--header)] lg:py-12 lg:pl-[8%]"
            aria-labelledby={`${job.id}-role`}
          >
            <p className="t-lead font-semibold text-accent">{job.period}</p>
            <h3 id={`${job.id}-role`} className="mt-2 text-[clamp(1.9rem,3vw,3rem)] font-semibold leading-[1.04] tracking-[-0.04em]">
              {job.title}
            </h3>
            <p className="mt-4">
              {job.href ? (
                <a href={job.href} target="_blank" rel="noopener noreferrer" className="link">
                  {job.company}
                </a>
              ) : (
                <span className="font-semibold">{job.company}</span>
              )}
              , {job.place}
            </p>
            <p className="t-lead mt-7">{job.description}</p>
            <ul className="mt-5 space-y-2 text-ash">
              {job.points.map((point) => (
                <li key={point} className="relative pl-5 before:absolute before:left-0 before:top-[0.6em] before:h-2 before:w-2 before:bg-accent">
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-6 font-semibold">{job.skills.join(', ')}</p>
          </article>
        ))}
      </JobWall>
    </section>
  );
}
