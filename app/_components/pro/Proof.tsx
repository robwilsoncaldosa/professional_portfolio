import {
  CERTIFICATIONS,
  DEFAULT_PREVIEW_SIZE,
  FEATURED_CERTIFICATIONS,
  formatCertificationDate,
} from '@/config/certification-data.config';
import Link from 'next/link';
import CertificateList, { CertificateButton } from './Certificates';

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
    <section id="certificates" data-surface className="on-ink shell relative border-t border-seam pb-24 pt-24 lg:pb-36 lg:pt-36" aria-labelledby="certificates-title">
      <div className="grid gap-8 lg:grid-cols-12">
        <h2 id="certificates-title" className="t-section lg:col-span-8">
          Certified, awarded, still studying.
        </h2>
        <p className="t-lead text-ash lg:col-span-4 lg:self-end">
          Next is the Google Cloud Associate Cloud Engineer exam. Open any certificate below to read it.
        </p>
      </div>

      <div className="mt-14 grid gap-10 md:grid-cols-2 lg:mt-20">
        {leads.map((item) => {
          const size = item.previewSize ?? DEFAULT_PREVIEW_SIZE;
          return (
            <CertificateButton key={item.id} certificate={item} size={size}>
              <span className="mt-5 block text-2xl font-extrabold leading-tight tracking-tight [font-stretch:114%] lg:text-3xl">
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

      <h3 className="mt-20 text-xl font-bold text-field [font-stretch:112%]">Recent courses, LinkedIn Learning</h3>
      <CertificateList certificates={courses} />
      <p className="mt-10">
        <Link href="/certifications" className="link text-field">
          See all {CERTIFICATIONS.length} certificates
        </Link>
      </p>

      <h3 className="mt-20 text-xl font-bold text-field [font-stretch:112%]">Education</h3>
      <dl className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2">
        {EDUCATION.map(({ school, course }) => (
          <div key={school} className="border-t border-seam pt-3">
            <dt className="font-semibold md:text-lg">{school}</dt>
            <dd className="text-ash">{course}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
