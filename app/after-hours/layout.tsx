import type { Metadata, Viewport } from 'next';
import { Anton, Anybody, Archivo, Baloo_2, Cinzel, Martian_Mono, Patrick_Hand, Special_Elite } from 'next/font/google';
import { SITE } from '@/config/site.config';
import './after-hours.css';

// Every episode has its own typeface, and so does each of the three games: the one it really uses.
const show = Archivo({ variable: '--font-show', subsets: ['latin'], axes: ['wdth'] });
const code = Martian_Mono({ variable: '--font-code', subsets: ['latin'], axes: ['wdth'], preload: false });
// The handwriting in the notebook. It is drawn into the scene, never set on the page.
const notes = Patrick_Hand({ variable: '--font-notes', subsets: ['latin'], weight: '400', preload: false });
const bagani = Cinzel({ variable: '--font-bagani', subsets: ['latin'], weight: '900', preload: false });
const trash = Baloo_2({ variable: '--font-trash', subsets: ['latin'], weight: '800', preload: false });
const balay = Special_Elite({ variable: '--font-balay', subsets: ['latin'], weight: '400', preload: false });
const ride = Anybody({ variable: '--font-ride', subsets: ['latin'], style: 'italic', axes: ['wdth'], preload: false });
const lift = Anton({ variable: '--font-lift', subsets: ['latin'], weight: '400', preload: false });

const description =
  'The other side of Rob Caldosa: coding for fun, three games of his own, the road home and a first pull-up, told as four episodes drawn live in four different art styles.';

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
    <div className={`after-hours ${show.variable} ${code.variable} ${notes.variable} ${bagani.variable} ${trash.variable} ${balay.variable} ${ride.variable} ${lift.variable}`}>
      <noscript>
        <style>{'.ah-intro { display: none }'}</style>
      </noscript>
      {children}
    </div>
  );
}
