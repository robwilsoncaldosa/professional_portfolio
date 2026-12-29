import type { CSSProperties } from 'react';
import { CERTIFICATIONS } from '@/config/certification-data.config';
import { EXPERIENCES } from '@/config/experience-data.config';
import { SITE } from '@/config/site.config';
import { writeTo } from './letters';
import Portrait from './Portrait';

const current = EXPERIENCES[0];
const credential = CERTIFICATIONS.find(({ id }) => id === 'generative-ai-leader');
const award = CERTIFICATIONS.find(({ category }) => category === 'Awards');

const FACTS = [
  { term: 'Now', text: `${current.title}, ${current.shortName}` },
  { term: 'Before', text: EXPERIENCES.slice(1).map(({ shortName }) => shortName).join(', ') },
  { term: 'Certified', text: `${credential?.issuer} ${credential?.title}` },
  { term: 'Awarded', text: `${award?.title}, ${award?.issuedAt.slice(0, 4)}` },
];

const at = (i: number) => ({ '--i': i }) as CSSProperties;

/** A photo on a field of colour, and one sentence that runs across both. */
export default function Hero() {
  return (
    <section data-surface className="on-paper relative isolate overflow-hidden" aria-label="Introduction">
      <Portrait />

      <div className="shell relative flex flex-col side:min-h-[calc(100svh-7rem)] side:pt-[calc(var(--header)+min(4.5rem,8svh))]">
        <div className="order-2 pt-6 side:order-1 side:w-[min(34rem,38vw)] side:pt-0">
          <h1 className="arrive t-lead font-semibold">
            {SITE.legalName}
            <span className="block text-ash">{SITE.role} in Cebu</span>
          </h1>
          <p className="arrive t-lead mt-5 text-ash side:mt-[min(1.75rem,3.5svh)]" style={at(1)}>
            I build financial software with React, Next.js, Node.js and Google Cloud. Claude Code and Codex help me move
            faster. What is correct, safe and kind to use is still my job.
          </p>
          <div className="arrive mt-7 flex flex-wrap gap-3" style={at(2)}>
            <a href={writeTo()} className="button button-solid">
              Email me
            </a>
            <a href={SITE.resume} target="_blank" rel="noopener" className="button button-soft">
              Read my resume
            </a>
          </div>
        </div>

        <p
          className="hero-line arrive t-display order-1 -mt-[1.12em] text-[min(9.7vw,5.2rem)] side:order-2 side:mb-[min(2.5rem,4.5svh)] side:mt-auto side:pt-10 side:text-[min(7vw,15svh,7.1rem)]"
          style={at(3)}
        >
          <span className="block whitespace-nowrap">Anyone can prompt.</span>
          <span className="mt-[0.22em] block side:mt-0 side:whitespace-nowrap">The work is what comes after.</span>
        </p>
      </div>

      <dl className="shell relative grid gap-x-10 gap-y-5 bg-paper pb-9 pt-10 sm:grid-cols-2 side:pt-7 lg:grid-cols-4">
        {FACTS.map(({ term, text }) => (
          <div key={term}>
            <dt className="text-ash">{term}</dt>
            <dd className="font-semibold leading-snug">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
