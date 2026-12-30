'use client';
import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import {
  DEFAULT_PREVIEW_SIZE,
  formatCertificationDate,
  type CertificationConfig,
} from '@/config/certification-data.config';

interface Size {
  width: number;
  height: number;
}

function CertificateDialog({ certificate, open, onClose }: { certificate: CertificationConfig; open: boolean; onClose: () => void }) {
  const size = certificate.previewSize ?? DEFAULT_PREVIEW_SIZE;
  if (!open) return null;
  return (
    <dialog
      ref={(node) => {
        if (!node || node.open) return;
        node.showModal();
        // Otherwise focus lands on the buttons and scrolls the certificate away.
        node.focus();
      }}
      tabIndex={-1}
      aria-label={certificate.title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto max-h-[92dvh] w-[min(64rem,94vw)] overflow-auto on-paper rounded-xl p-0 text-left outline-none backdrop:bg-black/80"
    >
      <Image
        src={certificate.previewSrc}
        alt={`Certificate: ${certificate.title}, ${certificate.issuer}`}
        {...size}
        sizes="(min-width: 1080px) 64rem, 94vw"
        className="max-h-[66dvh] w-full bg-white object-contain"
      />
      <div className="flex flex-wrap items-end justify-between gap-6 p-6">
        <div>
          <p className="text-xl font-semibold tracking-tight">{certificate.title}</p>
          <p>
            {[certificate.issuer, certificate.partner && `with ${certificate.partner}`, formatCertificationDate(certificate.issuedAt)]
              .filter(Boolean)
              .join(', ')}
          </p>
          {certificate.credentialId && (
            <p className="mt-1 break-all font-mono text-sm">Credential {certificate.credentialId}</p>
          )}
        </div>
        <div className="flex gap-3">
          <a href={encodeURI(certificate.file)} target="_blank" rel="noopener" className="button button-solid">
            Open the PDF
          </a>
          <form method="dialog">
            <button className="button button-soft">Close</button>
          </form>
        </div>
      </div>
    </dialog>
  );
}

export function CertificateButton({ certificate, size, first, arrives, children }: { certificate: CertificationConfig; size: Size; first?: boolean; arrives?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)} className="group block w-full text-left" aria-haspopup="dialog">
        <span data-in={arrives ? 'shot' : undefined} className={`block overflow-hidden rounded-xl bg-white ${arrives ? 'max-w-[18.5rem] md:max-w-[27rem]' : ''}`}>
          <Image
            src={certificate.previewSrc}
            alt=""
            loading={first ? 'eager' : 'lazy'}
            {...size}
            sizes={arrives ? '(min-width: 768px) 27rem, 18.5rem' : '(min-width: 768px) 45vw, 92vw'}
            className="aspect-[1400/1040] w-full object-cover object-top transition-transform duration-700 ease-out [@media(hover:hover)]:group-hover:scale-[1.03]"
          />
        </span>
        {children}
      </button>
      <CertificateDialog certificate={certificate} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Course list on the left; on wide screens the certificate under the pointer shows on the right. */
export default function CertificateList({ certificates }: { certificates: CertificationConfig[] }) {
  const [shown, setShown] = useState(certificates[0]);
  const [open, setOpen] = useState<CertificationConfig | null>(null);
  return (
    <div className="mt-4 grid gap-x-10 lg:grid-cols-12">
      <ul className="lg:col-span-7">
        {certificates.map((item) => (
          <li key={item.id} data-in="wipe">
            <button
              type="button"
              aria-haspopup="dialog"
              data-shown={shown.id === item.id}
              onPointerEnter={() => setShown(item)}
              onFocus={() => setShown(item)}
              onClick={() => setOpen(item)}
              className="flex w-full items-baseline justify-between gap-6 border-t border-seam py-3 text-left transition-[padding,color] duration-200 ease-out lg:data-[shown=true]:pl-4 lg:data-[shown=true]:text-accent"
            >
              <span className="font-semibold leading-snug md:text-lg">{item.title}</span>
              <span className="shrink-0 text-ash">{item.category}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="hidden lg:col-span-5 lg:block" aria-hidden>
        <div className="sticky top-[calc(var(--header)+1.5rem)] overflow-hidden rounded-xl bg-white">
          <Image src={shown.previewSrc} alt="" {...(shown.previewSize ?? DEFAULT_PREVIEW_SIZE)} sizes="38vw" className="h-auto w-full" />
        </div>
      </div>
      {open && <CertificateDialog certificate={open} open onClose={() => setOpen(null)} />}
    </div>
  );
}
