import type { Metadata, Viewport } from 'next';
import { Anton, Anybody, Archivo, Jersey_10, Martian_Mono } from 'next/font/google';
import { SITE } from '@/config/site.config';
import './after-hours.css';

// Four episodes, four typefaces, plus one for the show itself.
const show = Archivo({ variable: '--font-show', subsets: ['latin'], axes: ['wdth'] });
const code = Martian_Mono({ variable: '--font-code', subsets: ['latin'], axes: ['wdth'], preload: false });
const play = Jersey_10({ variable: '--font-play', subsets: ['latin'], weight: '400', preload: false });
const ride = Anybody({ variable: '--font-ride', subsets: ['latin'], style: 'italic', axes: ['wdth'], preload: false });
const lift = Anton({ variable: '--font-lift', subsets: ['latin'], weight: '400', preload: false });

const description =
  'The other side of Rob Caldosa: code, games, long rides and heavy bars, told as four episodes drawn live in four different art styles.';

export const metadata: Metadata = {
  title: 'After Hours',
  description,
  alternates: { canonical: '/after-hours' },
  openGraph: { type: 'website', siteName: SITE.name, title: 'After Hours | Rob Caldosa', description, url: '/after-hours' },
  twitter: { card: 'summary_large_image', title: 'After Hours | Rob Caldosa', description },
};

export const viewport: Viewport = { themeColor: '#000000' };

export default function AfterHoursLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`after-hours ${show.variable} ${code.variable} ${play.variable} ${ride.variable} ${lift.variable}`}>
      <noscript>
        <style>{'.ah-intro { display: none }'}</style>
      </noscript>
      {children}
    </div>
  );
}
