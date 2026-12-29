import type { Metadata } from 'next';
import { pageMetadata } from '@/config/site.config';
import PageShell from '../_components/pro/PageShell';
import { CertificateButton } from '../_components/pro/Certificates';
import {
  CERTIFICATIONS,
  CERTIFICATION_CATEGORIES,
  DEFAULT_PREVIEW_SIZE,
  formatCertificationDate,
} from '@/config/certification-data.config';

export const metadata: Metadata = pageMetadata({
  title: 'Certifications',
  description:
    'Certificates held by Rob Caldosa: Google Cloud Generative AI Leader, Best Use of Blockchain at Hacktoberfest Cebu, GitHub Copilot, DevOps, React, TypeScript, Node.js and more.',
  path: '/certifications',
});

const groups = CERTIFICATION_CATEGORIES.map((category) => ({
  category,
  items: CERTIFICATIONS.filter((item) => item.category === category),
}));

export default function CertificationsPage() {
  return (
    <PageShell title="Every certificate." lead={`${CERTIFICATIONS.length} in total. Open one to read it, check the credential number or get the original PDF.`}>
      <div className="space-y-20">
        {groups.map(({ category, items }) => (
          <section key={category} aria-labelledby={`group-${category}`}>
            <h2 id={`group-${category}`} className="text-2xl font-semibold tracking-tight text-accent">
              {category}
            </h2>
            <div className="mt-6 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <CertificateButton key={item.id} certificate={item} size={item.previewSize ?? DEFAULT_PREVIEW_SIZE} first={item === groups[0].items[0]}>
                  <span className="mt-4 block text-lg font-semibold leading-snug">{item.title}</span>
                  <span className="mt-0.5 block text-ash">
                    {item.issuer}, {formatCertificationDate(item.issuedAt)}
                  </span>
                </CertificateButton>
              ))}
            </div>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
