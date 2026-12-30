import { SITE } from '@/config/site.config';
import DoorLink from '../DoorLink';
import Words from './Words';
import WriteToMe from './WriteToMe';

const LINKS = [
  { label: 'LinkedIn', href: SITE.linkedin },
  { label: 'GitHub', href: SITE.github },
  { label: 'Resume', href: SITE.resume },
];

export default function Contact() {
  return (
    <footer id="contact">
      <section data-surface className="on-paper shell flex min-h-[70svh] flex-col justify-between gap-12 border-t border-seam pb-14 pt-16 lg:gap-16 lg:pt-36" aria-labelledby="contact-title">
        <div>
          <h2 id="contact-title" data-in="words" className="t-display max-w-[15ch] text-[clamp(2.6rem,7vw,7rem)]">
            <Words>Have something in mind? Write to me.</Words>
          </h2>
          <p className="t-lead mt-6 text-ash">Always happy to talk about good work.</p>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
          <WriteToMe />
          <ul className="flex flex-wrap gap-x-8 gap-y-3 text-lg">
            {LINKS.map(({ label, href }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="link">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <DoorLink to="after-hours" className="tear group relative block overflow-hidden bg-black text-white">
        <span data-surface className="shell block bg-black py-14 text-white lg:py-20">
          <span className="block text-lg font-medium text-white/70">That was the day job.</span>
          <span data-in="tear" className="relative mt-3 inline-block text-[clamp(2.8rem,10.5vw,11.5rem)] font-[850] leading-[0.88] tracking-[-0.045em] [font-stretch:125%]">
            After Hours
            <span aria-hidden className="tear-a">After Hours</span>
            <span aria-hidden className="tear-b">After Hours</span>
          </span>
          <span className="mt-5 block max-w-xl text-lg text-white/80">
            Four episodes, each in its own art style: code, play, ride, lift.
          </span>
        </span>
      </DoorLink>

      <p data-surface className="shell bg-black pb-10 pt-2 text-white/70">
        Designed and built by {SITE.legalName} in Cebu, with Claude Code. Next.js, three.js and a lot of review.
      </p>
    </footer>
  );
}
