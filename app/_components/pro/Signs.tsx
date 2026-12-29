'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EXPERIENCES } from '@/config/experience-data.config';

/** Finds the companies' signs in the page and hands them to the pins. Until then, and without WebGL, they are ordinary pictures. */
export default function Signs({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const area = root.current;
    if (!area) return;
    let gone = false;
    let release = () => {};
    const start = () =>
      import('@/lib/pins/signs')
        .then(({ mountSigns }) => {
          if (gone) return null;
          return mountSigns(
            EXPERIENCES.map((job) => {
              const slot = area.querySelector<HTMLElement>(`[data-sign="${job.id}"]`)!;
              return { slot, canvas: slot.querySelector('canvas')!, job };
            })
          );
        })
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
      { rootMargin: '80% 0px' }
    );
    near.observe(area);
    return () => {
      gone = true;
      near.disconnect();
      release();
    };
  }, []);

  return (
    <div ref={root} data-pins={ready ? 'on' : undefined} className="group/signs">
      {children}
    </div>
  );
}
