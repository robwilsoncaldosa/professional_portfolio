'use client';
import Image from 'next/image';
import { useState, type CSSProperties, type PointerEvent } from 'react';

/** The same page after pointing at each job, with the colour version 2 gave it. */
const COMPANIES = [
  { id: 'mlhuillier', name: 'M\u00a0Lhuillier', tone: '#ff4d4d' },
  { id: 'accenture', name: 'Accenture', tone: '#b57bff' },
  { id: 'dna-micro', name: 'DNA Micro', tone: '#5b9dff' },
  { id: 'prince-retail', name: 'Prince Retail', tone: '#e3bd2b' },
];

export default function DarkRoom() {
  const [lit, setLit] = useState(0);

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const room = event.currentTarget;
    const box = room.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    room.style.setProperty('--x', `${(x * 100).toFixed(1)}%`);
    room.style.setProperty('--y', `${(((event.clientY - box.top) / box.height) * 100).toFixed(1)}%`);
    setLit(Math.min(COMPANIES.length - 1, Math.max(0, Math.floor(x * COMPANIES.length))));
  };

  return (
    <div className="room" style={{ '--tone': COMPANIES[lit].tone } as CSSProperties} onPointerMove={onPointer} onPointerDown={onPointer}>
      <span aria-hidden className="room-glow" />
      <div className="room-screen">
        {COMPANIES.map(({ id, name }, i) => (
          <Image
            key={id}
            src={`/versions/dark-${id}.webp`}
            alt={i === lit ? `Version 2 of the portfolio in the colours of ${name}` : ''}
            width={1440}
            height={900}
            loading="eager"
            sizes="(min-width: 1024px) 60vw, 100vw"
            data-lit={i === lit}
          />
        ))}
      </div>
    </div>
  );
}
