import type { Metadata } from 'next';
import { pageMetadata } from '@/config/site.config';
import Professional from '../_components/pro/Professional';
import SiteHeader from '../_components/pro/SiteHeader';
import Versions from './Versions';
import './versions.css';

export const metadata: Metadata = pageMetadata({
  title: 'Every version of this site',
  description: 'The three portfolios of Rob Caldosa since 2024: a book with pages that turn, a dark room lit by the pointer, and a site made of pins.',
  path: '/versions',
});

export default function VersionsPage() {
  return (
    <Professional>
      <SiteHeader home={false} />
      <main id="content">
        <Versions />
      </main>
    </Professional>
  );
}
