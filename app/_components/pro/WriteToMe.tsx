'use client';
import { useEffect, useState } from 'react';
import { SITE } from '@/config/site.config';
import { LETTERS, writeInGmail, writeTo } from './letters';

/** Pick a subject and the email is half written already. */
export default function WriteToMe() {
  const [id, setId] = useState<string>(LETTERS[0].id);
  const [copied, setCopied] = useState(false);
  const letter = LETTERS.find((item) => item.id === id) ?? LETTERS[0];

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SITE.email);
      setCopied(true);
    } catch {
      window.location.assign(writeTo(letter));
    }
  };

  return (
    <div>
      <fieldset>
        <legend className="t-lead">What is it about?</legend>
        <div className="mt-4 flex flex-wrap gap-2">
          {LETTERS.map((item) => (
            <label key={item.id} className="cursor-pointer">
              <input type="radio" name="letter" value={item.id} checked={id === item.id} onChange={() => setId(item.id)} className="peer sr-only" />
              <span className="flex min-h-11 items-center rounded-lg bg-[var(--tint)] px-5 font-semibold transition-colors duration-150 peer-checked:bg-[var(--accent)] peer-checked:text-paper peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink">
                {item.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <a href={writeTo(letter)} className="button button-solid">
          Start the email
        </a>
        <a href={writeInGmail(letter)} target="_blank" rel="noopener noreferrer" className="button button-soft">
          Open in Gmail
        </a>
      </div>
      <p className="mt-8 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <span className="break-all text-lg font-semibold">{SITE.email}</span>
        <button type="button" onClick={copy} className="min-h-11 font-semibold underline decoration-2 underline-offset-4">
          {copied ? 'Copied' : 'Copy address'}
        </button>
      </p>
      <p role="status" className="sr-only">
        {copied && 'Email address copied'}
      </p>
    </div>
  );
}
