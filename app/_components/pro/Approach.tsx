import type { CSSProperties } from 'react';
import Image from 'next/image';
import { SHOWN_PROJECTS } from '@/config/project-data.config';
import SectionHead from './SectionHead';
import Words from './Words';

/** One real project in place of a claim: what the AI was given, what it was not, and the test that holds the line between them. */
const example = SHOWN_PROJECTS.find(({ shelf }) => shelf === 'example')!;
const [looks, payments] = example.shots;

const LINE = [
  { shot: looks, name: 'AI may change the picture', text: 'One photo becomes two looks in about 20 seconds, measured in November 2026.' },
  { shot: payments, name: 'AI may not touch the payments', text: 'Plain TypeScript works them out, in whole centavos.' },
];

/** What a hiring team asks about any project. The counts are from the public repository. */
const ANSWERS = [
  { name: 'The problem', text: example.story },
  { name: 'My part', text: example.role },
  { name: 'My decision', text: 'A wrong picture is a small problem. A wrong total is a big one. So the AI gets the picture and nothing else.' },
  { name: 'The proof', text: '12 unit tests and 55 browser checks. One of them fails if a preview ever changes the payment table.' },
];

const LINKS = [...example.links, { label: 'Read the payment test', href: 'https://github.com/robwilsoncaldosa/sulyap/blob/main/src/domain/rental.test.ts' }];

const at = (i: number) => ({ '--i': i }) as CSSProperties;

export default function Approach() {
  return (
    <section id="approach" data-surface className="on-ink py-20 lg:py-32" aria-labelledby="approach-title">
      <div className="shell grid gap-x-10 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <h2 id="approach-title" data-read className="t-display text-[clamp(2.3rem,5.6vw,5.8rem)]">
            <Words>“If you do not know which port you are sailing to, no wind is the right wind.”</Words>
          </h2>
          <p className="mt-6 text-lg text-ash">Seneca, about two thousand years before AI</p>
        </div>
        <p data-in="rise" className="t-lead lg:col-span-4 lg:self-end">
          AI is a very strong wind. I learned to steer first, building software by hand just before these tools arrived.
          So I still ask, plan, sketch and agree on what done means before I build, and I read every change after.
        </p>
      </div>

      <div className="shell mt-20 lg:mt-36">
        <SectionHead id="example-title" title={`In ${example.name}, AI changes the picture and never the total.`}>
          Try two rental dresses on your own photo, next to the cash each one needs. {example.madeAt}, {example.year}.
        </SectionHead>

        <div className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:mt-16">
          {LINE.map(({ shot, name, text }) => (
            <figure key={name}>
              <div>
                <div data-in="shot" className="overflow-hidden rounded-xl">
                  <Image {...shot} alt={shot.alt} sizes="(min-width: 768px) 46vw, 100vw" className="h-auto w-full" />
                </div>
              </div>
              <figcaption data-in="rise" className="mt-4">
                <span className="t-name block text-accent">{name}</span>
                <span className="mt-1 block">{text}</span>
              </figcaption>
            </figure>
          ))}
        </div>

        <dl className="mt-12 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
          {ANSWERS.map(({ name, text }, i) => (
            <div key={name} data-in="wipe" style={at(i)} className="border-t border-seam pt-3">
              <dt className="font-semibold">{name}</dt>
              <dd className="mt-1 text-ash">{text}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-8 font-semibold lg:mt-12">{example.skills.join(', ')}</p>
        <ul className="mt-5 flex flex-wrap gap-x-7 gap-y-5 text-accent">
          {LINKS.map(({ label, href }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener noreferrer" className="link" aria-label={`${label}: ${example.name}`}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
