import type { Metadata } from 'next';
import Link from 'next/link';
import SiteHeader from './_components/pro/SiteHeader';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

/** Next puts this page into every route, so it takes its typeface from globals.css: there it loads only when this page shows. */
export default function NotFound() {
  return (
    <div className="professional missing">
      <SiteHeader home={false} />
      <main id="content" data-surface className="on-paper shell flex min-h-svh flex-col justify-end gap-8 pb-16 pt-32">
        <h1 className="t-display max-w-[11ch] text-[clamp(2.8rem,9vw,8.5rem)]">Nothing shipped here.</h1>
        <p className="t-lead max-w-xl">This address does not match a page. It may be an old link from the previous version of the site.</p>
        <p>
          <Link href="/" className="button button-solid">
            Go to the home page
          </Link>
        </p>
      </main>
    </div>
  );
}
