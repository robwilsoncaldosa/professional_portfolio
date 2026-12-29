import type { ReactNode } from 'react';
import { SITE } from '@/config/site.config';
import SiteHeader from './SiteHeader';

/** Frame for the pages behind the home page: a field title band, then ink. */
export default function PageShell({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader home={false} />
      <main id="content">
        <div data-surface className="on-field shell grid gap-8 pb-14 pt-32 lg:grid-cols-12 lg:pb-20 lg:pt-44">
          <h1 className="t-section lg:col-span-8">{title}</h1>
          <p className="t-lead lg:col-span-4 lg:self-end">{lead}</p>
        </div>
        <div data-surface className="on-ink shell pb-28 pt-12 lg:pt-16">
          {children}
        </div>
      </main>
      <footer data-surface className="on-field shell flex flex-wrap items-end justify-between gap-6 py-12">
        <p className="t-name max-w-[14ch]">Always happy to talk about good work.</p>
        <a href={`mailto:${SITE.email}`} className="link text-lg">
          {SITE.email}
        </a>
      </footer>
    </>
  );
}
