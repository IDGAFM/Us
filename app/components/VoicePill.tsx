import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatSec } from '../shared/recorder';

const BARS = [35, 70, 50, 95, 60, 85, 40, 75, 100, 55, 80, 45, 90, 65, 50, 75, 40, 60];

export function VoicePill({
  url,
  duration,
  accent = 'coral',
}: {
  url?: string;
  duration?: number;
  accent?: 'coral' | 'gold';
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dur, setDur] = useState(duration || 0);

  useEffect(() => {
    if (duration) setDur(duration);
  }, [duration]);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
  }, [url]);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !url) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  const activeColor = accent === 'gold' ? 'bg-gold' : 'bg-coral';
  const btnColor = accent === 'gold' ? 'bg-gold text-ink' : 'bg-coral text-ink';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex min-w-0 items-center gap-2 rounded-full bg-ink/80 px-2.5 py-1.5 ring-1 ring-white/15"
    >
      {url && (
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (isFinite(d) && d > 0) setDur(Math.round(d));
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration && isFinite(el.duration)) {
              setProgress(Math.min(1, el.currentTime / el.duration));
            }
          }}
        />
      )}

      <button
        type="button"
        disabled={!url}
        onClick={toggle}
        aria-label={playing ? 'Пауза' : 'Слушать голосовое'}
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition active:scale-90 disabled:opacity-40 ${btnColor}`}
      >
        {playing ? <Pause size={11} className="fill-ink" /> : <Play size={11} className="ml-0.5 fill-ink" />}
      </button>

      <div className="flex h-4 min-w-0 flex-1 items-center gap-[2px]">
        {BARS.map((h, i) => {
          const filled = i / BARS.length <= progress && progress > 0;
          return (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className={`min-w-[2px] flex-1 rounded-full transition-colors ${
                filled ? activeColor : 'bg-white/25'
              }`}
            />
          );
        })}
      </div>

      <span className="shrink-0 tabular-nums text-[10px] font-medium text-lilac/75">
        {formatSec(dur)}
      </span>
    </div>
  );
}