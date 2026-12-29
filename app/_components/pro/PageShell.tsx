import type { ReactNode } from 'react';
import { SITE } from '@/config/site.config';
import Professional from './Professional';
import SiteHeader from './SiteHeader';
import Words from './Words';

/** Frame for the pages behind the home page: a title, then the list. */
export default function PageShell({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <Professional>
      <SiteHeader home={false} />
      <main id="content">
        <div data-surface className="on-paper shell grid gap-x-10 gap-y-5 pb-12 pt-32 lg:grid-cols-12 lg:pb-16 lg:pt-44">
          <h1 className="hero-words t-section lg:col-span-7">
            <Words>{title}</Words>
          </h1>
          <p className="arrive t-lead text-ash lg:col-span-4 lg:col-start-9 lg:self-end">{lead}</p>
        </div>
        <div data-surface className="on-paper shell pb-28">
          {children}
        </div>
      </main>
      <footer data-surface className="on-paper shell flex flex-wrap items-end justify-between gap-6 border-t border-seam py-14">
        <p className="t-name max-w-[14ch]">Always happy to talk about good work.</p>
        <a href={`mailto:${SITE.email}`} className="link text-lg">
          {SITE.email}
        </a>
      </footer>
    </Professional>
  );
}
