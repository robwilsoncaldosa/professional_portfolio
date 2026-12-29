'use client';
import { useEffect, useState } from 'react';

export default function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  };

  return (
    <div>
      <a href={`mailto:${email}`} className="link break-all text-[clamp(1.2rem,2.4vw,2.2rem)] font-semibold tracking-tight">
        {email}
      </a>
      <button type="button" onClick={copy} className="mt-4 block min-h-11 font-semibold underline decoration-2 underline-offset-4">
        {copied ? 'Copied' : 'Copy address'}
      </button>
      <p role="status" className="sr-only">
        {copied && 'Email address copied'}
      </p>
    </div>
  );
}
