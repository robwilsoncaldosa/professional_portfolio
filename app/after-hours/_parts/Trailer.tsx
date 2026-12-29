'use client';
import { useEffect, useRef } from 'react';
import type { GameCopy } from '@/config/after-hours.config';

/** One game's trailer in a dialog. Nothing is downloaded until it opens. */
export default function Trailer({ game, onClose }: { game: GameCopy; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
    // A click opened this, so sound is allowed; if a browser still refuses, the controls are there.
    video.current?.play().catch(() => {});
  }, []);

  return (
    <dialog
      ref={dialog}
      className="ah-trailer"
      aria-label={`${game.name}, trailer`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <video ref={video} src={`/games/${game.id}.mp4`} poster={`/games/${game.id}.webp`} controls playsInline preload="auto" />
      <div className="flex items-center justify-between gap-6 pt-4">
        <p className="font-semibold">{game.name}, in development</p>
        <button type="button" className="button bg-white text-black" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
}
