import type { CSSProperties } from 'react';
import { EXPERIENCES, LOGO_SHEET, type ExperienceConfig } from '@/config/experience-data.config';
import { WORD, signOf } from '@/lib/pins/sign';
import SectionHead from './SectionHead';
import Signs from './Signs';

const at = (i: number) => ({ '--i': i }) as CSSProperties;

/** The company across the whole width. The pins replace the picture once they are ready. */
function Sign({ job }: { job: Omit<ExperienceConfig, 'featured'> }) {
  const { logo } = job;
  const sign = signOf(job);
  return (
    <div data-sign={job.id} aria-hidden className="relative" style={{ aspectRatio: `1000 / ${sign.height.toFixed(2)}` }}>
      <svg
        viewBox={`0 0 1000 ${sign.height.toFixed(2)}`}
        className="absolute inset-0 h-full w-full transition-opacity duration-300 group-data-[pins=on]/signs:opacity-0"
      >
        <svg {...{ x: sign.logo.x, y: sign.logo.y, width: sign.logo.w, height: sign.logo.h }} viewBox={`${logo.x} ${logo.y} ${logo.w} ${logo.h}`}>
          <image href={LOGO_SHEET.src} width={LOGO_SHEET.width} height={LOGO_SHEET.height} />
        </svg>
        {sign.word && (
          <text x={sign.word.x} y={sign.word.y} fontSize={sign.word.size} fontWeight={WORD.weight} letterSpacing={WORD.tracking * sign.word.size} fill="currentColor">
            {sign.word.text}
          </text>
        )}
      </svg>
      <canvas className="sign-pins" />
    </div>
  );
}

/** Four jobs, newest first, each under its company's name: the role, the work to remember, and what stands out in it. */
export default function Experience() {
  return (
    <section id="experience" data-surface className="on-paper relative overflow-x-clip pt-14 lg:pt-28" aria-labelledby="experience-title">
      <div className="shell">
        <SectionHead id="experience-title" title="Four companies since 2023.">
          Most of this work is private to them, so I describe it in words and show no screens.
        </SectionHead>
      </div>

      <Signs>
        {/* The room above a sign is never less than its canvas stands out (.sign-pins), or it would cover the words there. */}
        {EXPERIENCES.map(({ featured, ...job }) => (
          <article key={job.id} id={`job-${job.id}`} className="shell pt-14 last:pb-10 lg:pt-24 lg:first:pt-16" aria-labelledby={`${job.id}-role`}>
            <Sign job={job} />

            <div className="relative mt-6 grid gap-x-10 gap-y-6 lg:mt-10 lg:grid-cols-12">
              <div data-in="rise" className="lg:col-span-4">
                <h3 id={`${job.id}-role`} className="t-job">
                  {job.title}
                  <span className="mt-1 block text-xl font-medium tracking-tight text-ash lg:mt-2 lg:text-2xl">{job.period}</span>
                </h3>
                <p className="mt-2 text-lg leading-snug lg:mt-3">
                  {job.href ? (
                    <a href={job.href} target="_blank" rel="noopener noreferrer" className="link">
                      {job.company}
                    </a>
                  ) : (
                    <span className="font-semibold">{job.company}</span>
                  )}
                  , {job.place}
                </p>
              </div>
              <div data-in="rise" style={at(1)} className="max-w-[52rem] lg:col-span-8">
                <h4 className="t-name">{featured.name}</h4>
                <p className="t-lead mt-3">{featured.text}</p>
                {featured.more && <p className="mt-3 text-ash">{featured.more}</p>}
                <p className="mt-5 font-semibold">{job.skills.join(', ')}</p>
              </div>
            </div>

            <dl className="relative mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-3 lg:mt-12">
              {featured.facts.map(({ what, value, note }, i) => (
                <div key={what} data-in="wipe" style={at(i)} className="border-t border-seam pt-3">
                  <dt>{what}</dt>
                  <dd>
                    <span className="t-name mt-1 block text-accent">{value}</span>
                    <span className="mt-1 block text-ash">{note}</span>
                  </dd>
                </div>
              ))}
            </dl>
            {featured.measured && <p className="mt-5 text-ash">{featured.measured}</p>}
          </article>
        ))}
      </Signs>
    </section>
  );
}
