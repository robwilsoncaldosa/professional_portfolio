import type { Metadata, Viewport } from 'next';
import { Mona_Sans } from 'next/font/google';
import './globals.css';
import { SITE } from '@/config/site.config';
import { INTRO_INIT_SCRIPT } from '@/config/after-hours.config';
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from '@/config/themes.config';
import Door from './_components/Door';

const mona = Mona_Sans({ variable: '--font-mona', subsets: ['latin'], axes: ['wdth'] });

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

export const viewport: Viewport = { themeColor: DEFAULT_THEME.field };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={mona.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + INTRO_INIT_SCRIPT }} />
        {children}
        <Door />
      </body>
    </html>
  );
}
