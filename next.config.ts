import type { NextConfig } from 'next';

/** Pictures, sounds and trailers: kept for a day, and shown from the visitor's own disk while a newer one is looked for. */
const KEEP = [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' }];

const nextConfig: NextConfig = {
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    return ['/after-hours/audio/:file*', '/after-hours/play/:file*', '/after-hours/ending/:file*', '/after-hours/code/:file*', '/games/:file*', '/logos/:file*', '/pins/:file*', '/personal/:file+', '/fonts/:file*'].map((source) => ({ source, headers: KEEP }));
  },
  async redirects() {
    return [
      { source: '/personal', destination: '/after-hours', permanent: true },
      { source: '/theme-lab', destination: '/', permanent: true },
    ];
  },
};

export default nextConfig;
