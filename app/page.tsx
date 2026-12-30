import Professional from './_components/pro/Professional';
import SiteHeader from './_components/pro/SiteHeader';
import Hero from './_components/pro/Hero';
import Inside from './_components/pro/Inside';
import Work from './_components/pro/Work';
import Approach from './_components/pro/Approach';
import Experience from './_components/pro/Experience';
import Skills from './_components/pro/Skills';
import Proof from './_components/pro/Proof';
import Contact from './_components/pro/Contact';
import { CERTIFICATIONS } from '@/config/certification-data.config';
import { EXPERIENCES } from '@/config/experience-data.config';
import { SITE } from '@/config/site.config';

const PERSON = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: SITE.legalName,
  alternateName: SITE.name,
  jobTitle: SITE.role,
  url: SITE.url,
  email: `mailto:${SITE.email}`,
  address: { '@type': 'PostalAddress', addressLocality: 'Cebu City', addressCountry: 'PH' },
  worksFor: { '@type': 'Organization', name: EXPERIENCES[0].company },
  sameAs: [SITE.github, SITE.linkedin],
  knowsAbout: [...new Set(EXPERIENCES.flatMap(({ skills }) => skills))],
  award: CERTIFICATIONS.filter(({ category }) => category === 'Awards').map(({ title, issuer }) => `${title}, ${issuer} 2025`),
  hasCredential: CERTIFICATIONS.filter(({ issuer }) => issuer === 'Google Cloud').map(({ title, issuer }) => ({
    '@type': 'EducationalOccupationalCredential',
    name: title,
    recognizedBy: { '@type': 'Organization', name: issuer },
  })),
};

export default function Home() {
  return (
    <Professional>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(PERSON) }} />
      <SiteHeader />
      <main id="content">
        <Hero />
        <Experience />
        <div id="work">
          <Inside />
          <Work />
        </div>
        <Skills />
        <Approach />
        <Proof />
      </main>
      <Contact />
    </Professional>
  );
}
