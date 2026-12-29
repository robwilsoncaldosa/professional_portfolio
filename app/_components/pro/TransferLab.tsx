'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { FEE_CENTAVOS, peso, toCentavos } from '@/lib/transfer';

// The same small form in five states. It really behaves the way each pass
// says: the first two can send twice, the raw total really is JavaScript
// floating point, and the last three guard against both.

interface Pass {
  name: string;
  note: string;
  diff: { gone: string[]; added: string[] };
}

const PASSES: Pass[] = [
  {
    name: 'The first answer',
    note: 'One prompt. It runs, it demos well and it looks finished. Now press Send twice, quickly.',
    diff: { gone: [], added: ['> build me a send money form, make it modern'] },
  },
  {
    name: 'Make it correct',
    note: 'Decimals drift, so every amount becomes whole centavos. The fee is shown before the total, not hidden in it.',
    diff: {
      gone: ['const total = amount + fee', '// 1515.1999999999998'],
      added: ['const total = toCentavos(amount) + FEE_CENTAVOS', '// 151520'],
    },
  },
  {
    name: 'Make it safe',
    note: 'People double-tap and networks retry. One transfer gets one key, so it can only ever happen once.',
    diff: {
      gone: ['onClick={() => send(transfer)}'],
      added: ['if (sending) return', 'await send(transfer, { idempotencyKey })'],
    },
  },
  {
    name: 'Make it usable',
    note: 'Labels that stay put, contrast that survives sunlight, and errors that say how to fix them. Try typing a word as the amount.',
    diff: {
      gone: ['<input placeholder="Amount" />'],
      added: ['<label htmlFor="amount">Amount</label>', '<input id="amount" inputMode="decimal"', '  aria-describedby="amount-help" />'],
    },
  },
  {
    name: 'Make it human',
    note: 'The last pass is the words. Say who gets the money, how much leaves your pocket and what happens next.',
    diff: { gone: ['Submit 🚀'], added: ['Send ₱1,515.20 to Maria'] },
  },
];

const RAW_FEE = 15.1;

export default function TransferLab() {
  const [pass, setPass] = useState(0);
  const [amount, setAmount] = useState('1500.10');
  const [inFlight, setInFlight] = useState(0);
  const [sent, setSent] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const correct = pass >= 1;
  const safe = pass >= 2;
  const usable = pass >= 3;
  const human = pass >= 4;

  const centavos = toCentavos(amount);
  const valid = centavos !== null && centavos > 0;
  const rawTotal = Number(amount.replace(/,/g, '')) + RAW_FEE;
  const total = valid ? peso(centavos + FEE_CENTAVOS) : null;

  const reset = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setInFlight(0);
    setSent(0);
  };
  const choose = (next: number) => {
    setPass(next);
    reset();
  };
  const send = () => {
    if (safe && sent > 0) {
      reset();
      return;
    }
    if (safe && inFlight > 0) return;
    if (correct && !valid) return;
    setInFlight((n) => n + 1);
    timers.current.push(
      setTimeout(() => {
        setInFlight((n) => n - 1);
        setSent((n) => n + 1);
      }, 900)
    );
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (pass + step + PASSES.length) % PASSES.length;
    choose(next);
    tabs.current[next]?.focus();
  };

  const status =
    sent === 0
      ? inFlight > 0
        ? 'Sending…'
        : ''
      : !safe && sent > 1
        ? `${sent} transfers created. Maria was paid ${sent === 2 ? 'twice' : `${sent} times`}.`
        : human
          ? 'Done. Maria can claim it today with a valid ID.'
          : '1 transfer created.';

  const buttonText = !safe
    ? 'Submit 🚀'
    : inFlight > 0
      ? 'Sending…'
      : sent > 0
        ? 'Start another'
      : human
        ? total
          ? `Send ${total} to Maria`
          : 'Send to Maria'
        : usable
          ? 'Send money'
          : 'Submit 🚀';

  const showError = usable && !valid;
  const problem = /^[₱\s]*[\d,]{8,}/.test(amount)
    ? 'This sample stops at ₱9,999,999.99. Enter a smaller amount.'
    : 'Enter an amount in pesos, like 1500.10';
  const { diff, note } = PASSES[pass];

  return (
    <div className="mt-14 grid gap-px bg-ink lg:mt-20 lg:grid-cols-12">
      <div
        role="tablist"
        aria-label="Passes over the form"
        aria-orientation="vertical"
        onKeyDown={onKey}
        className="bg-field lg:col-span-4"
      >
        {PASSES.map(({ name }, index) => (
          <button
            key={name}
            ref={(node) => { tabs.current[index] = node; }}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={pass === index}
            aria-controls={`${id}-panel`}
            tabIndex={pass === index ? 0 : -1}
            onClick={() => choose(index)}
            className="block w-full border-t-2 border-ink px-1 py-3 focus-visible:[outline-offset:-7px] aria-selected:[--ring:var(--field)] text-left text-[clamp(1.4rem,2vw,1.9rem)] tracking-tight transition-[background-color,color,padding,font-stretch] duration-200 ease-out [font-stretch:78%] aria-selected:bg-ink aria-selected:px-5 aria-selected:font-extrabold aria-selected:text-field aria-selected:[font-stretch:116%] lg:py-4 [@media(hover:hover)]:hover:px-5"
          >
            {name}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${pass}`}
        className="grid bg-ink text-bone md:grid-cols-2 lg:col-span-8"
      >
        <div className="flex flex-col justify-between gap-8 p-6 lg:p-9">
          <p className="t-lead">{note}</p>
          <pre className="whitespace-pre-wrap break-words font-mono text-[0.875rem] leading-relaxed">
            {diff.gone.map((line) => (
              <span key={line} className="block text-ash line-through decoration-1">
                {line}
              </span>
            ))}
            {diff.added.map((line) => (
              <span key={line} className="block whitespace-pre-wrap text-field">
                {line}
              </span>
            ))}
          </pre>
          <p className="text-sm text-ash">Sample form made for this page. No money moves.</p>
        </div>

        <div
          className={`flex min-h-[27rem] flex-col justify-center p-6 sm:p-9 ${
            usable ? 'bg-[#f4f4f1] text-[#16130f] [--ring:#16130f]' : '[--ring:#fff] bg-[linear-gradient(135deg,#5b5bf0,#a44cf0_60%,#ec4899)] text-white'
          }`}
        >
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className={usable ? '' : 'rounded-3xl bg-white/15 p-6 text-center'}
          >
            <p className={usable ? 'text-2xl font-extrabold tracking-tight' : 'text-2xl font-bold'}>
              {human ? 'Send money to Maria' : usable ? 'Send money' : 'Unlock Seamless Transfers ✨'}
            </p>
            {!usable && <p className="mt-1 text-sm text-white/70">Experience the future of payments</p>}

            <div className={usable ? 'mt-5' : 'mt-6'}>
              {usable && (
                <label htmlFor={`${id}-amount`} className="block font-bold">
                  {human ? 'How much should Maria get?' : 'Amount in pesos'}
                </label>
              )}
              <input
                id={`${id}-amount`}
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  reset();
                }}
                placeholder="Amount"
                aria-label={usable ? undefined : 'Amount'}
                inputMode={usable ? 'decimal' : 'text'}
                aria-invalid={showError || undefined}
                aria-describedby={`${id}-help`}
                autoComplete="off"
                className={
                  usable
                    ? 'mt-1.5 h-12 w-full rounded-md border-2 border-[#16130f] bg-white px-3 text-lg font-semibold tabular-nums'
                    : 'h-11 w-full rounded-full border border-white/40 bg-white/20 px-5 text-center text-white placeholder:text-white/50'
                }
              />
              <p id={`${id}-help`} className={`min-h-[1.5rem] text-sm ${usable ? 'mt-1.5 font-medium' : 'sr-only'}`}>
                {showError ? (
                  <span className="text-[#b00020]">{problem}</span>
                ) : (
                  usable && `Fee ${peso(FEE_CENTAVOS)}`
                )}
              </p>
            </div>

            <p className={`tabular-nums ${usable ? 'mt-3 text-lg font-bold' : 'mt-4 break-all text-sm'}`}>
              {!correct && `Total: ₱${rawTotal}`}
              {correct && !usable && `Fee ${peso(FEE_CENTAVOS)}, total ${total ?? '₱0.00'}`}
              {usable && (total ? `${human ? 'You pay' : 'Total'} ${total}` : `${human ? 'You pay' : 'Total'} nothing yet`)}
            </p>

            <button
              type="submit"
              aria-disabled={safe && inFlight > 0}
              className={
                usable
                  ? 'mt-5 min-h-12 w-full rounded-md bg-[#16130f] px-5 font-bold text-white transition-transform duration-150 ease-out active:scale-[0.98] aria-disabled:bg-[#5d5851]'
                  : 'mt-5 h-11 w-full rounded-full bg-white px-5 font-semibold text-[#6d4df0] aria-disabled:opacity-60'
              }
            >
              {buttonText}
            </button>
            <p role="status" className={`mt-3 min-h-[1.5rem] ${usable ? 'font-semibold' : 'text-sm font-semibold'}`}>
              {status}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
