'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EXPERIENCES, LOGO_SHEET, type LogoCell } from '@/config/experience-data.config';
import type { Board } from '@/lib/pins/board';

/** The logo as a plain picture, cut from the shared sheet: what is there before, or without, the pins. */
function Logo({ cell }: { cell: LogoCell }) {
  return (
    <div
      className={cell.w > cell.h * 2 ? 'w-full' : 'h-full min-h-0'}
      style={{
        aspectRatio: `${cell.w} / ${cell.h}`,
        backgroundImage: `url(${LOGO_SHEET.src})`,
        backgroundSize: `${(LOGO_SHEET.width / cell.w) * 100}% auto`,
        backgroundPosition: `${(cell.x / (LOGO_SHEET.width - cell.w)) * 100}% ${(cell.y / (LOGO_SHEET.height - cell.h)) * 100}%`,
      }}
    />
  );
}

/**
 * The wall stays in view while the jobs pass beside it (above them on a
 * phone), and shows the company and the year of the one being read.
 */
export default function JobWall({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const board = useRef<Board | null>(null);
  const [active, setActive] = useState(0);
  const [ready, setReady] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    latest.current = active;
    board.current?.show(active);
  }, [active]);

  useEffect(() => {
    const area = root.current;
    const node = canvas.current;
    if (!area || !node) return;
    const articles = EXPERIENCES.map(({ id }) => area.querySelector<HTMLElement>(`#job-${id}`)!);
    // The job being read is the last one whose top has passed a line a little below the middle,
    // however far the page has jumped.
    const passed = new Set<Element>();
    const line = new IntersectionObserver(
      (entries) => {
        entries.forEach(({ isIntersecting, target }) => (isIntersecting ? passed.add(target) : passed.delete(target)));
        setActive(Math.max(0, articles.findLastIndex((article) => passed.has(article))));
      },
      { rootMargin: '99999px 0px -41% 0px' }
    );
    articles.forEach((article) => line.observe(article));

    let gone = false;
    const start = () =>
      import('@/lib/pins/board')
        .then(({ mountBoard }) =>
          gone ? null : mountBoard(node, EXPERIENCES.map(({ logo, since }) => ({ logo, year: since })), latest.current)
        )
        .then((mounted) => {
          if (!mounted) return;
          if (gone) return mounted.dispose();
          board.current = mounted;
          mounted.show(latest.current);
          setReady(true);
        })
        .catch(() => {}); // no WebGL: the plain pictures stay
    // Only fetched when the section is about to be seen.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        void start();
      },
      { rootMargin: '80% 0px' }
    );
    near.observe(area);
    return () => {
      gone = true;
      line.disconnect();
      near.disconnect();
      board.current?.dispose();
      board.current = null;
    };
  }, []);

  const job = EXPERIENCES[active];
  return (
    <div ref={root} className="shell mt-6 lg:mt-10 lg:grid lg:grid-cols-12 lg:gap-x-10">
      <div className="sticky top-[var(--header)] z-10 -mx-3 bg-paper pb-2 lg:col-span-7 lg:mx-0 lg:flex lg:h-[calc(100svh-var(--header))] lg:flex-col lg:pb-7 lg:pt-4">
        <div className="relative h-[clamp(11rem,29svh,17rem)] lg:h-auto lg:min-h-0 lg:flex-1" aria-hidden>
          <div className={`absolute inset-3 flex flex-col items-start justify-between gap-4 overflow-hidden transition-opacity duration-300 ${ready ? 'opacity-0' : ''}`}>
            <Logo cell={job.logo} />
            <span className="t-display text-[clamp(5rem,20svh,14rem)] text-accent">{job.since}</span>
          </div>
          <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        </div>
        <ol className="hidden gap-x-8 pt-5 lg:flex">
          {EXPERIENCES.map(({ id, shortName }, index) => (
            <li key={id}>
              <a
                href={`#job-${id}`}
                aria-current={index === active ? 'true' : undefined}
                className="block py-1 font-semibold text-ash decoration-2 underline-offset-[7px] transition-colors duration-200 aria-[current=true]:text-accent aria-[current=true]:underline [@media(hover:hover)]:hover:text-ink"
              >
                {shortName}
              </a>
            </li>
          ))}
        </ol>
      </div>
      <div className="lg:col-span-5">{children}</div>
    </div>
  );
}
