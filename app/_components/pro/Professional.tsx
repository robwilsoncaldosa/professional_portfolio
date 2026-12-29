import type { ReactNode } from 'react';
import { Mona_Sans } from 'next/font/google';
import Motion from './Motion';

// Not in the root layout: After Hours has typefaces of its own and should not download this one.
// (For the same reason app/not-found.tsx may not import this file.)
const mona = Mona_Sans({ variable: '--font-mona', subsets: ['latin'], axes: ['wdth'] });

/** Everything on the Professional side stands in here, for its typeface. */
export default function Professional({ children }: { children: ReactNode }) {
  return (
    <div className={`${mona.variable} professional`}>
      {children}
      <Motion />
    </div>
  );
}
