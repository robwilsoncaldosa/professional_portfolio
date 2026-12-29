'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';

export const DOOR_EVENT = 'portfolio:door';
export type DoorTarget = 'after-hours' | 'work';
export interface DoorDetail {
  to: DoorTarget;
  x: number;
  y: number;
}

const HREF: Record<DoorTarget, string> = { 'after-hours': '/after-hours', work: '/' };

/**
 * A normal link between the two sides of the site. On a plain click it asks
 * `Door` to cover the screen from the pointer first; modified clicks, no-JS
 * and keyboard use still behave like any link.
 */
export default function DoorLink({ to, className, children }: { to: DoorTarget; className?: string; children: ReactNode }) {
  const router = useRouter();
  // The other side is only downloaded once someone reaches for the door.
  const fetchAhead = () => router.prefetch(HREF[to]);
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    const detail: DoorDetail = {
      to,
      x: fromKeyboard ? box.left + box.width / 2 : event.clientX,
      y: fromKeyboard ? box.top + box.height / 2 : event.clientY,
    };
    // Cancelled means Door is mounted and will do the navigation itself.
    if (!window.dispatchEvent(new CustomEvent(DOOR_EVENT, { detail, cancelable: true }))) event.preventDefault();
  };
  return (
    <Link href={HREF[to]} prefetch={false} className={className} onClick={onClick} onPointerEnter={fetchAhead} onTouchStart={fetchAhead} onFocus={fetchAhead}>
      {children}
    </Link>
  );
}
