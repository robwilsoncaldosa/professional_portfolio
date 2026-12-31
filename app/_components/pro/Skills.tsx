'use client';
import { useState } from 'react';
import { ALSO_USED, SKILLS } from '@/config/skills.config';
import SectionHead from './SectionHead';

const list = new Intl.ListFormat('en');

/** Four rows a recruiter can read in one look. Pointing at a skill says where it was used. */
export default function Skills() {
  const [shown, setShown] = useState<string | null>(null);
  return (
    <section id="skills" data-surface className="on-paper shell pb-20 pt-10 lg:pb-32 lg:pt-16" aria-labelledby="skills-title">
      <SectionHead id="skills-title" title="What I work with.">
        The highlighted ones I use at my job today. Pick any skill to see where I have used it.
      </SectionHead>

      <div className="mt-8 lg:mt-16">
        {SKILLS.map(({ name, companies, skills }) => {
          const picked = skills.find(({ label }) => label === shown);
          return (
            <div key={name} data-in="wipe" className="grid gap-x-10 gap-y-3 border-t border-seam py-5 lg:grid-cols-12 lg:py-9">
              <h3 className="font-semibold lg:col-span-2 lg:pt-2">{name}</h3>
              <ul className="flex flex-wrap gap-x-6 gap-y-1 lg:col-span-6">
                {skills.map(({ label, today, places }) => (
                  <li key={label}>
                    <button
                      type="button"
                      aria-pressed={shown === label}
                      onPointerEnter={(event) => event.pointerType === 'mouse' && setShown(label)}
                      onPointerLeave={(event) => event.pointerType === 'mouse' && setShown(null)}
                      onFocus={(event) => event.currentTarget.matches(':focus-visible') && setShown(label)}
                      onClick={() => setShown(label)}
                      className={`t-name min-h-11 text-left !leading-tight decoration-2 underline-offset-[6px] transition-opacity duration-200 aria-pressed:underline ${
                        today ? 'text-accent' : ''
                      } ${picked && shown !== label ? 'opacity-45' : ''}`}
                    >
                      {label}
                      <span className="sr-only">
                        {today ? ', in use at my job today' : ''}, used at {places.join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="min-h-[3.1em] text-ash lg:col-span-4 lg:pt-2">
                {picked ? (
                  <>
                    <span className="font-semibold text-ink">{picked.label}</span> at {list.format(picked.places)}.
                  </>
                ) : (
                  list.format(companies)
                )}
              </p>
            </div>
          );
        })}
      </div>
      <p className="border-t border-seam pt-6 text-ash">Also worked with {list.format(ALSO_USED)}.</p>
    </section>
  );
}
