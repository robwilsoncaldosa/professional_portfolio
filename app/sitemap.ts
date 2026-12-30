import type { MetadataRoute } from 'next';
import { SITE } from '@/config/site.config';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/projects', '/certifications', '/versions', '/after-hours'].map((path) => ({
    url: `${SITE.url}${path}`,
    priority: path === '' ? 1 : 0.6,
  }));
}
