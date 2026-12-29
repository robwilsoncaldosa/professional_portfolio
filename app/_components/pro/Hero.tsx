import { CERTIFICATIONS } from '@/config/certification-data.config';
import { EXPERIENCES } from '@/config/experience-data.config';
import { SITE } from '@/config/site.config';
import HeroRelief from './HeroRelief';

const current = EXPERIENCES[0];
const credential = CERTIFICATIONS.find(({ id }) => id === 'generative-ai-leader');
const award = CERTIFICATIONS.find(({ category }) => category === 'Awards');

const FACTS = [
  { term: 'Now', text: `${current.title}, ${current.shortName}` },
  { term: 'Before', text: EXPERIENCES.slice(1).map(({ shortName }) => shortName).join(', ') },
  { term: 'Certified', text: `${credential?.issuer} ${credential?.title}` },
  { term: 'Awarded', text: `${award?.title}, ${award?.issuedAt.slice(0, 4)}` },
];

export default function Hero() {
  return (
    <section data-surface className="on-field relative isolate overflow-hidden" aria-label="Introduction">
      <div className="shell flex flex-col pt-[var(--header)] side:min-h-[calc(100svh-7.25rem)]">
        <HeroRelief />

        <div className="relative z-10 mt-auto max-w-[62rem] pt-[clamp(14rem,32svh,30rem)] side:pt-6">
          <h1 className="arrive text-xl font-bold leading-tight tracking-tight side:max-w-[44vw] lg:text-2xl">
            Rob Caldosa, {SITE.role} in Cebu
          </h1>
          <p className="mt-4 text-[clamp(2.5rem,13.4vw,8rem)] side:mt-[min(1.75rem,3svh)] side:text-[min(7.1vw,12svh,8rem)]">
            <span className="t-loud say-loud block">Anyone</span>
            <span className="t-loud say-loud block" style={{ '--i': 1 } as React.CSSProperties}>
              can prompt.
            </span>
            <span className="t-precise arrive mt-[0.14em] block">
              The work is <br />
              what comes after.
            </span>
          </p>
        </div>

        <div className="relative z-10 mt-7 pb-10 side:mt-[min(2.75rem,4svh)] side:max-w-[min(34rem,41vw)] side:pb-[min(2.75rem,4svh)]">
          <div className="arrive" style={{ '--i': 1 } as React.CSSProperties}>
            <p className="t-lead">
              I build financial software with React, Next.js, Node.js and Google Cloud. Claude Code and Codex help me
              move faster. What is correct, safe and kind to use is still my job.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={SITE.resume} target="_blank" rel="noopener" className="button button-solid">
                Read my resume
              </a>
              <a href={`mailto:${SITE.email}`} className="button button-line">
                Email me
              </a>
            </div>
          </div>
        </div>
      </div>

      <dl data-surface className="shell relative z-10 grid gap-x-10 gap-y-4 bg-ink py-6 text-bone sm:grid-cols-2 lg:grid-cols-4">
        {FACTS.map(({ term, text }) => (
          <div key={term}>
            <dt className="t-term text-field">{term}</dt>
            <dd className="font-medium">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
