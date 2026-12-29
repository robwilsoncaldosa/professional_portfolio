import type { ReactNode } from 'react';

/** The heading every section opens with: what it says on the left, why it matters on the right. */
export default function SectionHead({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-12">
      <h2 id={id} className="t-section lg:col-span-7">
        {title}
      </h2>
      <p className="t-lead text-ash lg:col-span-4 lg:col-start-9 lg:self-end">{children}</p>
    </div>
  );
}
