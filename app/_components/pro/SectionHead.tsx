import type { ReactNode } from 'react';
import Words from './Words';

/** The heading every section opens with. What stands at its right is only there when it says something the section does not. */
export default function SectionHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-4 lg:grid-cols-12">
      <h2 id={id} data-in="words" className="t-section lg:col-span-7">
        <Words>{title}</Words>
      </h2>
      {children && (
        <p data-in="rise" className="t-lead text-ash lg:col-span-4 lg:col-start-9 lg:self-end">
          {children}
        </p>
      )}
    </div>
  );
}
