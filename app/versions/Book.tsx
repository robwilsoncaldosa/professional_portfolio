'use client';
import { useEffect, useState } from 'react';

/** Pictures of the book lying open. Each is cut in the middle, so its pages can turn. */
const SPREADS = [0, 1, 2, 3].map((n) => `/versions/book-${n}.webp`);
const CLOSED = -1;

function Half({ side, spread }: { side: 'left' | 'right'; spread: number }) {
  return <span className={`book-half book-${side}`} style={spread === CLOSED ? undefined : { backgroundImage: `url(${SPREADS[spread]})` }} />;
}

export default function Book() {
  const [open, setOpen] = useState(CLOSED);
  const [turning, setTurning] = useState(false);
  const next = (open + 1) % SPREADS.length;

  useEffect(() => {
    const pages = SPREADS.map((src) => Object.assign(new Image(), { src }));
    // It opens by itself once the first page is there.
    let gone = false;
    void pages[0].decode().catch(() => {}).then(() => !gone && setTurning(true));
    return () => {
      gone = true;
    };
  }, []);

  return (
    <button type="button" className="book" data-closed={open === CLOSED && !turning} onClick={() => setTurning(true)} aria-label={`The book, open at ${Math.max(0, open) + 1} of ${SPREADS.length}. Turn the page`}>
      {open !== CLOSED && <Half side="left" spread={open} />}
      {(turning || open !== CLOSED) && <Half side="right" spread={turning ? next : open} />}
      {(turning || open === CLOSED) && (
        <span
          className="book-leaf"
          data-turning={turning}
          onAnimationEnd={() => {
            setOpen(next);
            setTurning(false);
          }}
        >
          <Half side="right" spread={open} />
          <span className="book-back">
            <Half side="left" spread={next} />
          </span>
        </span>
      )}
    </button>
  );
}
