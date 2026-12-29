import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: '/personal', destination: '/after-hours', permanent: true },
      { source: '/theme-lab', destination: '/', permanent: true },
    ];
  },
};

export default nextConfig;
