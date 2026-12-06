import { useState } from 'react';
import { Play } from 'lucide-react';
import { type Photo } from '../shared/types';

export function Media({ p, cls, preview }: { p: Photo; cls: string; preview?: boolean }) {
  const [bad, setBad] = useState(false);

  if (!p.url || bad) {
    return (
      <div className={cls + ' grid place-items-center bg-ink/10 p-2 text-center text-xs text-ink/50'}>
        файл не отображается
      </div>
    );
  }

  if (p.kind === 'video') {
    if (preview) {
      return (
        <div className={cls + ' relative overflow-hidden bg-black/80'}>
          <video
            src={p.url}
            muted
            preload="none"
            playsInline
            className="h-full w-full object-cover"
            onError={() => setBad(true)}
          />
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/25">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-black/65 text-white ring-1 ring-white/25 backdrop-blur-xs">
              <Play size={16} className="ml-0.5 fill-white" />
            </span>
          </div>
        </div>
      );
    }

    return (
      <video
        src={p.url}
        controls
        preload="metadata"
        playsInline
        className={cls}
        onError={() => setBad(true)}
      />
    );
  }

  return (
    <img
      src={p.url}
      alt=""
      className={cls}
      draggable={false}
      loading="lazy"
      decoding="async"
      onError={() => setBad(true)}
    />
  );
}