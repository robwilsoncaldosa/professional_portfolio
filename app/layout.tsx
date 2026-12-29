import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SITE } from '@/config/site.config';
import { INTRO_INIT_SCRIPT } from '@/config/after-hours.config';
import Door from './_components/Door';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: `%s | ${SITE.name}` },
  description: SITE.description,
  authors: [{ name: SITE.legalName, url: SITE.url }],
  creator: SITE.legalName,
  robots: { index: true, follow: true },
  alternates: { canonical: '/' },
  openGraph: { type: 'website', url: SITE.url, siteName: SITE.name, title: SITE.title, description: SITE.description },
  twitter: { card: 'summary_large_image', title: SITE.title, description: SITE.description },
};

export const viewport: Viewport = { themeColor: '#eff4e4' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: INTRO_INIT_SCRIPT }} />
        {children}
        <Door />
      </body>
    </html>
  );
}
