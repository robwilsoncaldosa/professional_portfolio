import type { CSSProperties } from 'react';

/** Text whose words rise out of their own line, one shortly after the other. For screen readers and search it is plain text. */
export default function Words({ children, from = 0 }: { children: string; from?: number }) {
  return children.split(' ').map((word, i, all) => (
    <span key={i}>
      <span className="word" style={{ '--w': from + i } as CSSProperties}>
        <span>{word}</span>
      </span>
      {i < all.length - 1 && ' '}
    </span>
  ));
}
