import { PROJECTS } from '@/config/project-data.config';
import SectionHead from './SectionHead';
import Words from './Words';
import Touch from './Touch';

/** The order of work. The tools are new, the order is not. */
const METHOD = [
  { name: 'Ask', text: 'I ask until the requirements are clear, then write down what done looks like.' },
  { name: 'Plan', text: 'Scope, risks and the order of work come before any code, so everything is accounted for.' },
  { name: 'Sketch', text: 'A storyboard for the flow and a wireframe for the screens. Easy to change, easy to agree on.' },
  { name: 'Build', text: 'Claude Code, Codex and Gemini CLI speed up the typing, in small steps. I steer.' },
  { name: 'Test', text: 'I read every change and try the paths real people take, including the wrong ones.' },
  { name: 'Own', text: 'It ships when it matches what we agreed. Architecture and trade-offs are my call. So are the bugs.' },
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
    <section id="approach" data-surface className="on-ink py-24 lg:py-32" aria-labelledby="approach-title">
      <div className="shell">
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <h2 id="approach-title" data-read className="t-display text-[clamp(2.3rem,5.6vw,5.8rem)]">
              <Words>“If you do not know which port you are sailing to, no wind is the right wind.”</Words>
            </h2>
            <p className="mt-6 text-lg text-ash">Seneca, about two thousand years before AI</p>
          </div>
          <p data-in="rise" className="t-lead lg:col-span-4 lg:self-end">
            AI is a very strong wind. It takes you far, fast, and it does not care where. I learned to steer first,
            building software by hand just before these tools arrived. I am still getting better at it, because choosing
            the port is my job.
          </p>
        </div>

        <ol className="mt-20 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:mt-28 lg:grid-cols-3 lg:gap-y-14">
          {METHOD.map(({ name, text }) => (
            <li key={name} data-in="rise">
              <h3 className="t-name text-accent">{name}</h3>
              <p className="mt-2 max-w-[26rem]">{text}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="shell mt-24 lg:mt-40">
        <SectionHead id="touch-title" title="If it looks like a machine made it, it is not finished.">
          The same small shop page, twice. Drag the handle to see what a prompt gives you, and what I would hand over.
        </SectionHead>
        <Touch />
      </div>

      <div className="shell mt-24 lg:mt-36">
        <h3 className="font-semibold text-ash">Check it in the source</h3>
        <ul className="mt-5 grid gap-x-10 gap-y-10 lg:grid-cols-2">
          {RECEIPTS.map(({ id, name, text, link }) => (
            <li key={id} data-in="rise">
              <p className="t-name !font-medium !leading-[1.22]">{text}</p>
              <p className="mt-4">
                <a href={link.href} target="_blank" rel="noopener noreferrer" className="link text-accent" aria-label={`${link.label}: ${name}`}>
                  {name}, read the code
                </a>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
