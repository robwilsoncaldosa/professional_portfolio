import type { Metadata } from 'next';
import Link from 'next/link';
import SiteHeader from './_components/pro/SiteHeader';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <SiteHeader home={false} />
      <main id="content" data-surface className="on-field shell flex min-h-svh flex-col justify-end gap-8 pb-16 pt-32">
        <h1 className="t-loud max-w-[10ch] text-[clamp(3rem,11vw,12rem)]">Nothing shipped here.</h1>
        <p className="t-lead max-w-xl">This address does not match a page. It may be an old link from the previous version of the site.</p>
        <p>
          <Link href="/" className="button button-solid">
            Go to the home page
          </Link>
        </p>
      </main>
    </>
  );
}
