import TransferLab from './TransferLab';

const METHOD = [
  { name: 'Brief', text: 'I write down the goal, the limits and what done looks like before an agent touches the code.' },
  { name: 'Build', text: 'Claude Code, Codex and Gemini CLI explore the codebase, refactor and draft the tests.' },
  { name: 'Break', text: 'I read every change and try the paths real people take, including the wrong ones.' },
  { name: 'Own', text: 'Architecture, trade-offs and what ships are my call. So are the bugs.' },
];

export default function Approach() {
  return (
    <section id="approach" data-surface className="on-field shell relative py-24 lg:py-36" aria-labelledby="approach-title">
      <div className="grid gap-8 lg:grid-cols-12">
        <h2 id="approach-title" className="t-section lg:col-span-8">
          The first answer is not the product.
        </h2>
        <p className="t-lead lg:col-span-4 lg:self-end">
          Here is the kind of form an AI agent hands back in a minute, and the four passes that make it safe to put in
          front of someone sending money home.
        </p>
      </div>

      <TransferLab />

      <ol className="mt-20 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:mt-28 lg:grid-cols-4">
        {METHOD.map(({ name, text }) => (
          <li key={name} className="border-t-2 border-ink pt-4">
            <h3 className="text-2xl font-extrabold tracking-tight [font-stretch:118%]">{name}</h3>
            <p className="mt-2">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
