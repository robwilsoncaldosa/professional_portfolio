'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EXPERIENCES } from '@/config/experience-data.config';

/**
 * The pin wall behind the work history. The logos are ordinary pictures in
 * the page; once the wall is drawing they step aside and the pins take over.
 */
export default function LogoWall({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const node = canvas.current;
    const area = root.current;
    if (!node || !area) return;
    let gone = false;
    let release = () => {};
    const start = () =>
      import('@/lib/pins/wall')
        .then(({ mountWall }) =>
          gone
            ? null
            : mountWall(
                node,
                EXPERIENCES.map(({ id, logo }) => ({ slot: area.querySelector<HTMLElement>(`[data-logo="${id}"]`)!, cell: logo }))
              )
        )
        .then((dispose) => {
          if (!dispose) return;
          release = dispose;
          if (gone) release();
          else setReady(true);
        })
        .catch(() => {}); // no WebGL: the pictures stay
    // Only fetched when the section is about to be seen.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        void start();
      },
      { rootMargin: '100% 0px' }
    );
    near.observe(area);
    return () => {
      gone = true;
      near.disconnect();
      release();
    };
  }, []);

  return (
    <div ref={root} data-wall={ready ? 'on' : undefined} className="group/wall relative">
      <div className="pointer-events-none sticky top-0 -mb-[100svh] h-svh" aria-hidden>
        <canvas ref={canvas} className="h-full w-full" />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
