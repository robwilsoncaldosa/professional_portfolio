import type { CSSProperties } from 'react';
import { EXPERIENCES } from '@/config/experience-data.config';
import { PRIVATE_WORK } from '@/config/private-work.config';
import SectionHead from './SectionHead';

const companies = EXPERIENCES.map((job) => ({ job, systems: PRIVATE_WORK.filter(({ company }) => company === job.id) })).filter(
  ({ systems }) => systems.length > 0
);

/** The larger part of the career: systems nobody outside the company can open. Dark, and without a single picture. */
export default function Inside() {
  return (
    <section data-surface className="on-ink shell relative mt-10 py-20 lg:mt-20 lg:py-32" aria-labelledby="inside-title">
      <SectionHead id="inside-title" title="Most of my work sits behind a company login.">
        It belongs to the companies and the people in their records, so I tell you what it does and show no screens.
      </SectionHead>

      <div className="mt-10 lg:mt-20">
        {companies.map(({ job, systems }) => (
          <div key={job.id} data-in="wipe" className="grid gap-x-10 gap-y-5 border-t border-seam py-7 lg:grid-cols-12 lg:py-9">
            <p className="text-ash lg:col-span-2 lg:pt-1.5">
              <span className="font-semibold text-paper">{job.shortName}</span>
              <span className="block">{job.period}</span>
            </p>
            <ul className="space-y-8 lg:col-span-10">
              {systems.map(({ name, purpose, part, screens, measured }, i) => (
                <li key={name} style={{ '--i': i } as CSSProperties} className="grid gap-x-10 gap-y-2 lg:grid-cols-10">
                  <h3 className="t-name lg:col-span-4">{name}</h3>
                  <div className="lg:col-span-6 lg:pt-1.5">
                    <p>{purpose}</p>
                    <p className="mt-2 text-ash">{part}</p>
                    {screens && <p className="mt-2 text-ash">{screens}</p>}
                    {measured && (
                      <>
                        <dl className="mt-7 grid gap-x-8 gap-y-5 sm:grid-cols-3">
                          {measured.rows.map(({ what, before, after }) => (
                            <div key={what}>
                              <dt>{what}</dt>
                              <dd>
                                <span className="t-name mt-1 block whitespace-nowrap text-accent">{after}</span>
                                <span className="text-ash">from {before}</span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <p className="mt-4 text-ash">{measured.note}</p>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
