import { useState } from 'react';
import { type Photo } from '../shared/types';

export function Media({ p, cls, preview }: { p: Photo; cls: string; preview?: boolean }) {
  const [bad, setBad] = useState(false);
  if (!p.url || bad) return <div className={cls + ' grid place-items-center bg-ink/10 p-2 text-center text-xs text-ink/50'}>файл не отображается</div>;
  return p.kind === 'video'
    ? <video src={preview ? p.url + '#t=0.1' : p.url} controls={!preview} muted={preview} preload={preview ? 'metadata' : undefined} playsInline className={cls} onError={() => setBad(true)} />
    : <img src={p.url} alt="" className={cls} draggable={false} loading={preview ? 'lazy' : undefined} onError={() => setBad(true)} />;
}
