import { EXPERIENCES, LOGO_SHEET, type LogoCell } from '@/config/experience-data.config';
import LogoWall from './LogoWall';
import SectionHead from './SectionHead';

const isWide = (cell: LogoCell) => cell.w > cell.h * 2;

/** The logo as a plain picture, cut from the sheet. The pin wall reads its position and replaces it. */
function Logo({ id, cell }: { id: string; cell: LogoCell }) {
  return (
    <div
      data-logo={id}
      aria-hidden
      className={`transition-opacity duration-300 group-data-[wall=on]/wall:opacity-0 ${
        isWide(cell) ? 'w-full' : 'w-[min(58vw,38svh)] lg:w-[min(34vw,60svh)]'
      }`}
      style={{
        aspectRatio: `${cell.w} / ${cell.h}`,
        backgroundImage: `url(${LOGO_SHEET.src})`,
        backgroundSize: `${(LOGO_SHEET.width / cell.w) * 100}% auto`,
        backgroundPosition: `${(cell.x / (LOGO_SHEET.width - cell.w)) * 100}% ${(cell.y / (LOGO_SHEET.height - cell.h)) * 100}%`,
      }}
    />
  );
}

export default function Experience() {
  return (
    <section id="experience" data-surface className="on-paper relative pt-24 lg:pt-36" aria-labelledby="experience-title">
      <LogoWall>
        <div className="shell">
          <SectionHead id="experience-title" title="Four companies, from retail systems to financial services.">
            Newest first: my position, the dates, and what I was trusted with.
          </SectionHead>
        </div>

        {EXPERIENCES.map((job) => {
          const wide = isWide(job.logo);
          return (
            <article
              key={job.id}
              className={`shell flex min-h-[92svh] gap-x-10 gap-y-10 py-16 lg:py-20 ${
                wide ? 'flex-col justify-center lg:gap-y-14' : 'flex-col justify-center lg:flex-row-reverse lg:items-center lg:justify-between'
              }`}
              aria-labelledby={`${job.id}-role`}
            >
              <Logo id={job.id} cell={job.logo} />

              <div className={`grid gap-x-10 gap-y-7 ${wide ? 'lg:grid-cols-12' : 'lg:max-w-[38rem] lg:flex-1'}`}>
                <div className={wide ? 'lg:col-span-5' : undefined}>
                  <h3 id={`${job.id}-role`} className="t-name">
                    {job.title}
                    <span className="block text-ash">{job.period}</span>
                  </h3>
                  <p className="mt-3">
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
                <div className={wide ? 'lg:col-span-7' : undefined}>
                  <p className="t-lead">{job.description}</p>
                  <ul className="mt-5 space-y-2 text-ash">
                    {job.points.map((point) => (
                      <li key={point} className="relative pl-5 before:absolute before:left-0 before:top-[0.72em] before:h-[2px] before:w-2.5 before:bg-accent">
                        {point}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 font-semibold">{job.skills.join(', ')}</p>
                </div>
              </div>
            </article>
          );
        })}
      </LogoWall>
    </section>
  );
}
