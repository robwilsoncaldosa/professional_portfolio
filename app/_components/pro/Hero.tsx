import type { CSSProperties } from 'react';
import { CERTIFICATIONS } from '@/config/certification-data.config';
import { EXPERIENCES } from '@/config/experience-data.config';
import { SITE } from '@/config/site.config';
import { writeTo } from './letters';
import PinPortrait from './PinPortrait';
import Words from './Words';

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

export default function Hero() {
  return (
    <section data-surface className="on-paper relative isolate overflow-hidden" aria-label="Introduction">
      <div className="shell flex flex-col pt-[var(--header)] side:min-h-[calc(100svh-6.5rem)]">
        <PinPortrait />

        <div className="pointer-events-none relative z-10 mt-auto pb-10 pt-[calc(var(--portrait)+0.75rem)] side:pb-[min(3.5rem,6svh)] side:pt-6 [&_a]:pointer-events-auto">
          <h1 className="arrive t-lead font-semibold side:max-w-[44vw]">
            {SITE.legalName}
            <span className="block text-ash">{SITE.role} in Cebu</span>
          </h1>
          <p className="hero-words t-display mt-3 text-[clamp(2.3rem,10.5vw,6.6rem)] side:mt-[min(1.5rem,3svh)] side:text-[min(5.2vw,11svh,5.8rem)]">
            <span className="block text-accent">
              <Words>Anyone can prompt.</Words>
            </span>
            <span className="block">
              <Words from={3}>The work is</Words> <br />
              <Words from={6}>what comes after.</Words>
            </span>
          </p>
          <p className="arrive t-lead mt-4 max-w-[34rem] text-ash side:mt-[min(1.75rem,3.5svh)] side:max-w-[min(33rem,41vw)]" style={at(7)}>
            I build financial software with React, Next.js, Node.js and Google Cloud. Claude Code and Codex help me move
            faster. What is correct, safe and kind to use is still my job.
          </p>
          <div className="arrive mt-6 flex side:mt-7 flex-wrap gap-3" style={at(8)}>
            <a href={writeTo()} className="button button-solid">
              Email me
            </a>
            <a href={SITE.resume} target="_blank" rel="noopener" className="button button-soft">
              Read my resume
            </a>
          </div>
        </div>
      </div>

      <dl className="shell relative z-10 grid gap-x-10 gap-y-4 bg-paper pb-8 sm:grid-cols-2 lg:grid-cols-4">
        {FACTS.map(({ term, text }, i) => (
          <div key={term} data-in="wipe" style={at(i)} className="border-t border-seam pt-3">
            <dt className="text-ash">{term}</dt>
            <dd className="font-semibold leading-snug">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
