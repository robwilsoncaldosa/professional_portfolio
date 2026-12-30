import {
  CERTIFICATIONS,
  DEFAULT_PREVIEW_SIZE,
  FEATURED_CERTIFICATIONS,
  formatCertificationDate,
} from '@/config/certification-data.config';
import Link from 'next/link';
import CertificateList, { CertificateButton } from './Certificates';
import SectionHead from './SectionHead';

const LEADS = ['generative-ai-leader', 'best-use-of-blockchain'];
const leads = LEADS.map((id) => FEATURED_CERTIFICATIONS.find((item) => item.id === id)).filter((item) => item !== undefined);
/** The courses closest to the work on this page. The rest are on /certifications. */
const COURSES = ['github-copilot', 'devops-foundations', 'typescript-essential-training', 'nodejs-essential-training', 'scrum-for-developers'];
const courses = CERTIFICATIONS.filter((item) => COURSES.includes(item.id));

const EDUCATION = [
  { school: 'University of San Carlos', course: 'Software Engineering, Certificate of Computer Technology' },
  { school: 'Cebu Science High School', course: 'Senior High, STEM' },
];

export default function Proof() {
  return (
    <section id="certificates" data-surface className="on-paper shell relative pb-16 pt-20 lg:pb-32 lg:pt-32" aria-labelledby="certificates-title">
      <SectionHead id="certificates-title" title="Certified, awarded, still studying.">
        Next is the Google Cloud Associate Cloud Engineer exam. Open any certificate below to read it.
      </SectionHead>

      <div className="mt-10 grid gap-x-10 gap-y-12 md:grid-cols-2 lg:mt-16">
        {leads.map((item) => {
          const size = item.previewSize ?? DEFAULT_PREVIEW_SIZE;
          return (
            <CertificateButton key={item.id} certificate={item} size={size} arrives>
              <span className="mt-4 block text-2xl font-semibold leading-tight tracking-tight lg:text-3xl">
                {item.title}
              </span>
              <span className="mt-1 block text-ash">
                {item.issuer}, {formatCertificationDate(item.issuedAt)}
                {item.expiresAt && `, valid through ${formatCertificationDate(item.expiresAt)}`}
                {item.highlight && `. ${item.highlight.replace(' · ', ' for ')}`}
              </span>
            </CertificateButton>
          );
        })}
      </div>

      <h3 className="mt-14 text-xl font-semibold tracking-tight lg:mt-20">Recent courses, LinkedIn Learning</h3>
      <CertificateList certificates={courses} />
      <p className="mt-8">
        <Link href="/certifications" className="link text-accent">
          See all {CERTIFICATIONS.length} certificates
        </Link>
      </p>

      <h3 className="mt-14 text-xl font-semibold tracking-tight lg:mt-20">Education</h3>
      <dl className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2">
        {EDUCATION.map(({ school, course }) => (
          <div key={school} data-in="wipe" className="border-t border-seam pt-3">
            <dt className="font-semibold md:text-lg">{school}</dt>
            <dd className="text-ash">{course}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
