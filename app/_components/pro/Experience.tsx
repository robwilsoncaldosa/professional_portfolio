import { EXPERIENCES, LOGO_SHEET, type LogoCell } from '@/config/experience-data.config';
import SectionHead from './SectionHead';

const isWide = (cell: LogoCell) => cell.w > cell.h * 2;

/** The company's own logo, cut from one shared sheet so that all four cost a single request. */
function Logo({ cell }: { cell: LogoCell }) {
  return (
    <div
      aria-hidden
      className={isWide(cell) ? 'w-[min(64vw,16rem)] lg:w-full' : 'w-20 lg:w-[6.5rem]'}
      style={{
        aspectRatio: `${cell.w} / ${cell.h}`,
        backgroundImage: `url(${LOGO_SHEET.src})`,
        backgroundSize: `${(LOGO_SHEET.width / cell.w) * 100}% auto`,
        backgroundPosition: `${(cell.x / (LOGO_SHEET.width - cell.w)) * 100}% ${(cell.y / (LOGO_SHEET.height - cell.h)) * 100}%`,
      }}
    />
  );
}

/** Four jobs on one screen: who, what, when. The details open on demand. */
export default function Experience() {
  return (
    <section id="experience" data-surface className="on-paper shell pb-24 pt-10 lg:pb-32 lg:pt-16" aria-labelledby="experience-title">
      <SectionHead id="experience-title" title="Four companies, from retail systems to financial services.">
        Newest first: my position, the dates, and what I was trusted with.
      </SectionHead>

      <div className="mt-12 space-y-14 lg:mt-16 lg:space-y-16">
        {EXPERIENCES.map((job) => (
          <article key={job.id} className="grid gap-x-10 gap-y-5 lg:grid-cols-12" aria-labelledby={`${job.id}-role`}>
            <div className="lg:col-span-3 lg:pt-1.5">
              <Logo cell={job.logo} />
            </div>
            <div className="lg:col-span-4">
              <h3 id={`${job.id}-role`} className="t-name">
                {job.title}
              </h3>
              <p className="mt-1.5">
                {job.href ? (
                  <a href={job.href} target="_blank" rel="noopener noreferrer" className="link">
                    {job.company}
                  </a>
                ) : (
                  <span className="font-semibold">{job.company}</span>
                )}
              </p>
              <p className="mt-1 text-ash">
                {job.period}, {job.place}
              </p>
            </div>
            <div className="lg:col-span-5">
              <p>{job.description}</p>
              <p className="mt-2 text-ash">{job.skills.join(', ')}</p>
              <details className="more mt-1">
                <summary>What I did there</summary>
                <ul className="space-y-1.5 pb-2 text-ash">
                  {job.points.map((point) => (
                    <li
                      key={point}
                      className="relative pl-5 before:absolute before:left-0 before:top-[0.72em] before:h-[2px] before:w-2.5 before:bg-accent"
                    >
                      {point}
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
