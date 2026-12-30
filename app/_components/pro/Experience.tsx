import type { CSSProperties } from 'react';
import { EXPERIENCES, LOGO_SHEET, type ExperienceConfig } from '@/config/experience-data.config';
import { WORD, signOf } from '@/lib/pins/sign';
import SectionHead from './SectionHead';
import Signs from './Signs';

/** The company across the whole width. The pins replace the picture once they are ready. */
function Sign({ job }: { job: ExperienceConfig }) {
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

/** Four jobs, newest first, each under its company's name. */
export default function Experience() {
  return (
    <section id="experience" data-surface className="on-paper relative overflow-x-clip pt-14 lg:pt-32" aria-labelledby="experience-title">
      <div className="shell">
        <SectionHead id="experience-title" title="Four companies, from retail systems to financial services.">
          Newest first: my position, the dates, and what I was trusted with.
        </SectionHead>
        {/* The whole career in four lines, for whoever has only a moment. */}
        <ol className="mt-8 lg:mt-14">
          {EXPERIENCES.map((job, i) => (
            <li key={job.id} data-in="wipe" style={{ '--i': i } as CSSProperties}>
              <a href={`#job-${job.id}`} className="career-line grid grid-cols-[1fr_auto] gap-x-6 py-2.5 sm:grid-cols-12 sm:gap-x-10 sm:py-3">
                <span className="font-semibold sm:col-span-5">{job.shortName}</span>
                <span className="order-last col-span-2 text-ash sm:order-none sm:col-span-5">{job.title}</span>
                <span className="text-right tabular-nums sm:col-span-2">{job.period}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>

      <Signs>
        {EXPERIENCES.map((job) => (
          <article key={job.id} id={`job-${job.id}`} className="shell pt-14 last:pb-10 lg:pt-24" aria-labelledby={`${job.id}-role`}>
            <Sign job={job} />

            <div className="relative mt-6 grid gap-x-10 gap-y-6 lg:mt-10 lg:grid-cols-12">
              <div data-in="rise" className="lg:col-span-5">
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
              <div data-in="rise" style={{ '--i': 1 } as CSSProperties} className="lg:col-span-7">
                <p className="t-lead">{job.description}</p>
                <ul className="mt-5 space-y-2 text-ash">
                  {job.points.map((point) => (
                    <li key={point} className="relative pl-5 before:absolute before:left-0 before:top-[0.6em] before:h-2 before:w-2 before:bg-accent">
                      {point}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 font-semibold">{job.skills.join(', ')}</p>
              </div>
            </div>
          </article>
        ))}
      </Signs>
    </section>
  );
}
