import type { ReactNode } from 'react';
import Words from './Words';

/** The heading every section opens with: what it says on the left, why it matters on the right. */
export default function SectionHead({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-4 lg:grid-cols-12">
      <h2 id={id} data-in="words" className="t-section lg:col-span-7">
        <Words>{title}</Words>
      </h2>
      <p data-in="rise" className="t-lead text-ash lg:col-span-4 lg:col-start-9 lg:self-end">{children}</p>
    </div>
  );
}
