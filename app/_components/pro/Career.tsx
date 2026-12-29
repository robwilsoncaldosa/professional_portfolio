import type { CSSProperties } from 'react';
import { EXPERIENCES } from '@/config/experience-data.config';
import StackedPanels from './StackedPanels';

/** Type size, in vw, at which each name spans the page. */
const FIT = { mlhuillier: 17.4, accenture: 16.1, 'dna-micro': 16.2, 'prince-retail': 13.8 } as const;

/** Full-bleed panels in each employer's colour. On large screens each one slides over the last. */
export default function Career() {
  return (
    <section id="career" aria-labelledby="career-title">
      <h2 id="career-title" className="sr-only">
        Career
      </h2>
      <StackedPanels>
      {EXPERIENCES.map((job) => (
        <article
          key={job.id}
          data-surface
          className="career-panel shell flex flex-col justify-between gap-12 py-14 lg:py-16"
          style={{ backgroundColor: job.field, color: job.text, '--ring': job.text } as CSSProperties}
          aria-labelledby={`${job.id}-name`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2 text-lg font-bold md:text-xl">
            <p>{job.title}</p>
            <p>{job.period}</p>
          </div>
          <h3
            id={`${job.id}-name`}
            className="t-loud -ml-[0.04em] whitespace-nowrap text-[length:var(--fit)] !tracking-[-0.038em]"
            style={{ '--fit': `min(${FIT[job.id]}vw, 34svh)` } as CSSProperties}
          >
            {job.shortName}
          </h3>
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-12">
            <p className="t-lead lg:col-span-5">{job.description}</p>
            <ul className="space-y-2 lg:col-span-4">
              {job.points.map((point) => (
                <li key={point} className="border-t border-current pt-2">
                  {point}
                </li>
              ))}
            </ul>
            <div className="lg:col-span-3">
              <p className="font-bold">{job.skills.join(', ')}</p>
              <p className="mt-4">
                {job.href ? (
                  <a href={job.href} target="_blank" rel="noopener noreferrer" className="link">
                    {job.company}
                  </a>
                ) : (
                  job.company
                )}
                , {job.place}
              </p>
            </div>
          </div>
        </article>
      ))}
      </StackedPanels>
    </section>
  );
}
