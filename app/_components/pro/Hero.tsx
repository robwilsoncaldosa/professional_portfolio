import type { CSSProperties } from 'react';
import { EXPERIENCES } from '@/config/experience-data.config';
import { SITE } from '@/config/site.config';
import PinPortrait from './PinPortrait';
import Words from './Words';

const [current] = EXPERIENCES;

const at = (i: number) => ({ '--i': i }) as CSSProperties;

export default function Hero() {
  return (
    <section data-surface className="on-paper relative isolate overflow-hidden" aria-label="Introduction">
      <div className="shell flex flex-col pt-[var(--header)] side:min-h-[min(100svh-4rem,var(--header)+var(--beside)+2.5rem)]">
        <PinPortrait />

        <div className="pointer-events-none relative z-10 mt-auto pb-10 pt-[calc(var(--portrait)+0.75rem)] side:pb-[min(3.5rem,6svh)] side:pt-6 [&_a]:pointer-events-auto">
          {/* His name stands right above, in the header. */}
          <h1 className="arrive t-lead font-semibold side:max-w-[44vw]">
            <span className="sr-only">{SITE.legalName}, </span>
            {current.title} at {current.shortName}, Cebu
          </h1>
          <p className="hero-words t-display mt-3 text-[clamp(2.3rem,10.5vw,6.6rem)] side:mt-[min(1.5rem,3svh)] side:text-[min(5.2vw,11svh,5.5rem)]">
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
          <div className="arrive mt-6 side:mt-7" style={at(8)}>
            <a href={SITE.resume} target="_blank" rel="noopener" className="button button-solid">
              Read my resume
            </a>
          </div>
        </div>
      </div>

      {/* The line he stands on. */}
      <div className="shell relative z-10 bg-paper">
        <div className="border-t border-seam" />
      </div>
    </section>
  );
}
