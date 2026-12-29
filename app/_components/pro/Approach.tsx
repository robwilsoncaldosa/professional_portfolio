import { PROJECTS } from '@/config/project-data.config';
import SectionHead from './SectionHead';

const METHOD = [
  { name: 'Brief', text: 'I write down the goal, the limits and what done looks like before an agent touches the code.' },
  { name: 'Build', text: 'Claude Code, Codex and Gemini CLI explore the codebase, refactor and draft the tests.' },
  { name: 'Break', text: 'I read every change and try the paths real people take, including the wrong ones.' },
  { name: 'Own', text: 'Architecture, trade-offs and what ships are my call. So are the bugs.' },
];

/** Where the claim above can be checked, in projects whose source is public. */
const RECEIPTS = [
  {
    id: 'sulyap',
    text: 'The AI only ever changes the picture. Every peso is worked out by plain, tested TypeScript, in whole centavos.',
  },
  {
    id: 'pila-to-tapos',
    text: 'Claude Code wrote most of the code. A script fails unless every quote matches the official text word for word.',
  },
].map(({ id, text }) => {
  const project = PROJECTS.find((item) => item.id === id)!;
  return { id, text, name: project.name, link: project.links.find(({ label }) => label === 'Read the code')! };
});

export default function Approach() {
  return (
    <section id="approach" data-surface className="on-ink shell py-24 lg:py-36" aria-labelledby="approach-title">
      <SectionHead id="approach-title" title="AI writes fast. I answer for what ships.">
        Claude Code and Codex are part of my working day. This is what keeps the result something people can trust.
      </SectionHead>

      <ol className="mt-14 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
        {METHOD.map(({ name, text }) => (
          <li key={name} className="border-t border-seam pt-4">
            <h3 className="t-name">{name}</h3>
            <p className="mt-2 text-ash">{text}</p>
          </li>
        ))}
      </ol>

      <h3 className="mt-20 font-semibold lg:mt-28">Check it in the source</h3>
      <ul className="mt-5 grid gap-x-10 gap-y-10 lg:grid-cols-2">
        {RECEIPTS.map(({ id, name, text, link }) => (
          <li key={id}>
            <p className="t-name !font-medium !leading-[1.22]">{text}</p>
            <p className="mt-4">
              <a href={link.href} target="_blank" rel="noopener noreferrer" className="link text-accent" aria-label={`${link.label}: ${name}`}>
                {name}, read the code
              </a>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
