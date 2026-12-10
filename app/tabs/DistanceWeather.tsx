'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Heart, Loader2, MapPin, Moon, Pencil, Plane, Search, Sparkles, Sun, X } from 'lucide-react';
import { sb } from '../../lib/supabase';
import {
  describeWeather,
  fetchWeather,
  fmtTemp,
  haversineKm,
  parseCity,
  searchCities,
  type City,
  type Weather,
} from '../../lib/geo';
import { roomSocket, useNow } from '../shared/hooks';
import { card } from '../shared/ui';

interface Props {
  me: string;
  cfg: Record<string, string>;
  reload: () => Promise<unknown>;
}

type SkyKind = 'clear-day' | 'clear-night' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

function getSkyTheme(code: number, isDay: boolean): {
  kind: SkyKind;
  bg: string;
  glow: string;
  ring: string;
} {
  if (code === 95 || code === 96 || code === 99) {
    return {
      kind: 'storm',
      bg: 'radial-gradient(120% 100% at 50% 0%, rgba(168, 85, 247, 0.34) 0%, rgba(30, 20, 56, 0.92) 60%, rgba(19, 13, 34, 0.96) 100%)',
      glow: 'rgba(192, 132, 252, 0.45)',
      ring: 'rgba(192, 132, 252, 0.28)',
    };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      kind: 'snow',
      bg: 'radial-gradient(120% 100% at 50% 0%, rgba(125, 211, 252, 0.28) 0%, rgba(28, 32, 62, 0.9) 62%, rgba(19, 14, 34, 0.96) 100%)',
      glow: 'rgba(186, 230, 253, 0.42)',
      ring: 'rgba(186, 230, 253, 0.25)',
    };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      kind: 'rain',
      bg: 'radial-gradient(120% 100% at 50% 0%, rgba(56, 189, 248, 0.26) 0%, rgba(23, 30, 58, 0.92) 62%, rgba(18, 13, 32, 0.96) 100%)',
      glow: 'rgba(96, 165, 250, 0.38)',
      ring: 'rgba(96, 165, 250, 0.24)',
    };
  }
  if (code === 45 || code === 48) {
    return {
      kind: 'fog',
      bg: 'radial-gradient(120% 100% at 50% 0%, rgba(203, 213, 225, 0.2) 0%, rgba(34, 27, 54, 0.92) 65%, rgba(19, 13, 34, 0.96) 100%)',
      glow: 'rgba(203, 213, 225, 0.28)',
      ring: 'rgba(255, 255, 255, 0.16)',
    };
  }
  if (code >= 1 && code <= 3) {
    return isDay
      ? {
          kind: 'cloudy',
          bg: 'radial-gradient(120% 100% at 50% 0%, rgba(251, 191, 36, 0.2) 0%, rgba(56, 44, 88, 0.88) 58%, rgba(20, 14, 36, 0.96) 100%)',
          glow: 'rgba(253, 224, 71, 0.3)',
          ring: 'rgba(255, 213, 138, 0.2)',
        }
      : {
          kind: 'cloudy',
          bg: 'radial-gradient(120% 100% at 50% 0%, rgba(129, 140, 248, 0.22) 0%, rgba(29, 22, 52, 0.92) 62%, rgba(18, 13, 32, 0.96) 100%)',
          glow: 'rgba(165, 180, 252, 0.28)',
          ring: 'rgba(165, 180, 252, 0.18)',
        };
  }
  return isDay
    ? {
        kind: 'clear-day',
        bg: 'radial-gradient(125% 105% at 50% -5%, rgba(255, 183, 77, 0.34) 0%, rgba(74, 42, 78, 0.86) 56%, rgba(22, 14, 38, 0.96) 100%)',
        glow: 'rgba(255, 213, 138, 0.5)',
        ring: 'rgba(255, 213, 138, 0.3)',
      }
    : {
        kind: 'clear-night',
        bg: 'radial-gradient(125% 105% at 50% -5%, rgba(99, 102, 241, 0.32) 0%, rgba(26, 20, 54, 0.94) 58%, rgba(16, 11, 28, 0.98) 100%)',
        glow: 'rgba(196, 181, 253, 0.42)',
        ring: 'rgba(196, 181, 253, 0.24)',
      };
}

function useWeather(city: City | null): Weather | null {
  const [w, setW] = useState<Weather | null>(null);
  const key = city ? `${city.lat},${city.lon}` : '';
  useEffect(() => {
    if (!city) {
      setW(null);
      return;
    }
    let dead = false;
    const load = (force = false) =>
      void fetchWeather(city, force).then((x) => {
        if (!dead && x) setW(x);
      });
    load();
    const t = setInterval(() => load(true), 15 * 60 * 1000);
    return () => {
      dead = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return w;
}

const fmtKm = (km: number) => Math.round(km).toLocaleString('ru-RU').replace(/\u00a0/g, ' ');

function WeatherBackdrop({ kind }: { kind: SkyKind }) {
  if (kind === 'clear-night') {
    const stars = [
      { left: '16%', top: '18%', delay: '0s', size: 2 },
      { left: '82%', top: '22%', delay: '0.8s', size: 2.5 },
      { left: '26%', top: '42%', delay: '1.4s', size: 1.5 },
      { left: '74%', top: '46%', delay: '0.4s', size: 2 },
      { left: '50%', top: '14%', delay: '1.9s', size: 1.5 },
    ];
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {stars.map((s, i) => (
          <span
            key={i}
            style={{
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              animation: `dw-twinkle 2.6s ease-in-out ${s.delay} infinite`,
            }}
            className="absolute rounded-full bg-white/80"
          />
        ))}
      </div>
    );
  }

  if (kind === 'snow') {
    const flakes = [
      { left: '18%', delay: '0s', dur: '3.6s' },
      { left: '38%', delay: '1.1s', dur: '4.2s' },
      { left: '62%', delay: '0.5s', dur: '3.8s' },
      { left: '80%', delay: '1.7s', dur: '4.4s' },
    ];
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {flakes.map((f, i) => (
          <span
            key={i}
            style={{
              left: f.left,
              animation: `dw-snow ${f.dur} linear ${f.delay} infinite`,
            }}
            className="absolute -top-2 text-[10px] text-sky-100/45 select-none"
          >
            ❄
          </span>
        ))}
      </div>
    );
  }

  if (kind === 'rain' || kind === 'storm') {
    const drops = [
      { left: '20%', delay: '0s' },
      { left: '42%', delay: '0.45s' },
      { left: '64%', delay: '0.2s' },
      { left: '82%', delay: '0.7s' },
    ];
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {drops.map((r, i) => (
          <span
            key={i}
            style={{
              left: r.left,
              animation: `dw-rain 1.35s linear ${r.delay} infinite`,
            }}
            className="absolute -top-4 h-4 w-[1.5px] rotate-[16deg] rounded-full bg-sky-300/35"
          />
        ))}
      </div>
    );
  }

  return null;
}

function WeatherCol({
  who,
  city,
  w,
  onPickCity,
}: {
  who: string;
  city: City | null;
  w: Weather | null;
  onPickCity?: () => void;
}) {
  const isDay = w ? Boolean(w.day) : true;
  const d = w ? describeWeather(w.code, w.day) : null;
  const theme = w ? getSkyTheme(w.code, isDay) : null;
  const isCold = w ? w.temp <= 0 : false;

  return (
    <div
      style={
        theme
          ? {
              background: theme.bg,
              boxShadow: `inset 0 0 0 1px ${theme.ring}`,
            }
          : undefined
      }
      className={`relative grid content-between overflow-hidden rounded-3xl p-3.5 text-center transition-all duration-500 ${
        theme ? '' : 'bg-ink/55 ring-1 ring-white/10'
      }`}
    >
      {theme && <WeatherBackdrop kind={theme.kind} />}

      <div className="relative z-10 flex items-center justify-between gap-1">
        <span className="text-[11px] font-medium text-lilac/70">{who}</span>
        {w && (
          <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] text-lilac/70 ring-1 ring-white/10">
            {isDay ? <Sun size={10} className="text-gold" /> : <Moon size={10} className="text-indigo-300" />}
            <span>{isDay ? 'День' : 'Ночь'}</span>
          </span>
        )}
      </div>

      {city ? (
        <div className="relative z-10 mt-1.5 grid justify-items-center gap-1">
          <span className="max-w-full truncate text-xs font-semibold tracking-wide text-lilac">
            {city.name.split(',')[0]}
          </span>

          {w && d && theme ? (
            <>
              <div className="relative my-1 grid h-12 w-12 place-items-center">
                <span
                  aria-hidden
                  style={{ background: theme.glow }}
                  className="pointer-events-none absolute inset-1 rounded-full blur-md"
                />
                <span
                  style={{ animation: 'dw-float 3.8s ease-in-out infinite' }}
                  className="relative text-4xl leading-none drop-shadow-sm select-none"
                >
                  {d.icon}
                </span>
              </div>

              <span
                className={`tabular-nums text-[28px] font-extrabold leading-none tracking-tight ${
                  isCold
                    ? 'bg-gradient-to-b from-white via-sky-100 to-sky-300 bg-clip-text text-transparent'
                    : 'bg-gradient-to-b from-white via-[#FFE6B3] to-gold bg-clip-text text-transparent'
                }`}
              >
                {fmtTemp(w.temp)}
              </span>

              <span className="mt-0.5 line-clamp-1 text-[11px] text-lilac/75">{d.text}</span>
            </>
          ) : (
            <div className="grid h-24 place-items-center">
              <Loader2 size={18} className="animate-spin text-lilac/50" />
            </div>
          )}
        </div>
      ) : (
        <div className="relative z-10 my-4 grid justify-items-center gap-1.5">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-white/5 ring-1 ring-dashed ring-white/20">
            <MapPin size={15} className="text-lilac/45" />
          </div>
          {onPickCity ? (
            <button
              type="button"
              onClick={onPickCity}
              className="rounded-full bg-coral/20 px-2.5 py-1 text-[11px] font-medium text-coral ring-1 ring-coral/40 transition active:scale-95"
            >
              Указать город
            </button>
          ) : (
            <span className="text-[11px] text-lilac/45">город не выбран</span>
          )}
        </div>
      )}
    </div>
  );
}

export function DistanceWeather({ me, cfg, reload }: Props) {
  const now = useNow();
  const myKey = `city:${me}`;
  const myCity = useMemo(() => parseCity(cfg[myKey]), [cfg, myKey]);
  const partnerEntry = useMemo(
    () => Object.entries(cfg).find(([k]) => k.startsWith('city:') && k !== myKey) ?? null,
    [cfg, myKey]
  );
  const partnerId = partnerEntry ? partnerEntry[0].slice(5) : null;
  const partnerCity = useMemo(() => (partnerEntry ? parseCity(partnerEntry[1]) : null), [partnerEntry]);

  const myW = useWeather(myCity);
  const partnerW = useWeather(partnerCity);

  const km = myCity && partnerCity ? haversineKm(myCity, partnerCity) : null;

  /* ───── направление полёта: meet_to хранит user_id принимающей стороны ───── */
  const flyDir: 'to_me' | 'from_me' | 'neutral' =
    cfg.meet_to === me ? 'to_me' : partnerId && cfg.meet_to === partnerId ? 'from_me' : 'neutral';

  const cycleFlyDir = async () => {
    const next = flyDir === 'to_me' ? (partnerId ?? '') : flyDir === 'from_me' ? '' : me;
    const { error } = await sb.from('settings').upsert({ key: 'meet_to', value: next });
    if (!error) {
      await reload();
      roomSocket.broadcastSync('settings');
    }
  };

  /* ───── «осталось до встречи» в км: расстояние линейно тает от дня, когда задана дата встречи, до самой встречи ───── */
  const meetTs = cfg.meet ? new Date(cfg.meet).getTime() : NaN;
  const meetFrom = useMemo(() => {
    try {
      const o = JSON.parse(cfg.meet_from || '');
      return o && typeof o.meet === 'string' && typeof o.from === 'string'
        ? (o as { meet: string; from: string })
        : null;
    } catch {
      return null;
    }
  }, [cfg.meet_from]);
  const wroteFor = useRef('');
  useEffect(() => {
    if (!cfg.meet || Number.isNaN(meetTs)) return;
    if (meetFrom?.meet === cfg.meet) return;
    if (wroteFor.current === cfg.meet) return;
    wroteFor.current = cfg.meet;
    void (async () => {
      const { error } = await sb
        .from('settings')
        .upsert({ key: 'meet_from', value: JSON.stringify({ meet: cfg.meet, from: new Date().toISOString() }) });
      if (!error) {
        await reload();
        roomSocket.broadcastSync('settings');
      } else wroteFor.current = '';
    })();
  }, [cfg.meet, meetFrom, meetTs, reload]);

  let remainKm: number | null = null;
  let pct = 0;
  if (km !== null && meetFrom?.meet === cfg.meet && !Number.isNaN(meetTs)) {
    const from = Date.parse(meetFrom.from);
    if (meetTs > now && meetTs > from) {
      pct = Math.min(1, Math.max(0, (now - from) / (meetTs - from)));
      remainKm = km * (1 - pct);
    }
  }

  /* ───── сравнение погоды между двумя городами ───── */
  const weatherCompare = useMemo(() => {
    if (!myW || !partnerW) return null;
    const d1 = describeWeather(myW.code, myW.day);
    const d2 = describeWeather(partnerW.code, partnerW.day);
    const diff = Math.round(myW.temp - partnerW.temp);
    const absDiff = Math.abs(diff);

    if (absDiff === 0) {
      return d1.icon === d2.icon
        ? `${d1.icon} Одинаковая погода и температура`
        : '🌡️ Температура сейчас точь-в-точь совпадает';
    }
    if (diff > 0) {
      return `☀️ У тебя теплее на ${absDiff}°`;
    }
    return `✨ У половинки теплее на ${absDiff}°`;
  }, [myW, partnerW]);

  /* ───── выбор города ───── */
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<City[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!editing) return;
    const s = q.trim();
    if (s.length < 2) {
      setRes([]);
      setErr('');
      return;
    }
    const ac = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      setErr('');
      try {
        const r = await searchCities(s, ac.signal);
        setRes(r);
        if (!r.length) setErr('Ничего не нашлось, попробуй написать по-другому');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setErr('Не получилось найти город, проверь интернет');
      }
      setBusy(false);
    }, 400);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q, editing]);

  const pick = async (c: City) => {
    setBusy(true);
    const { error } = await sb.from('settings').upsert({ key: myKey, value: JSON.stringify(c) });
    setBusy(false);
    if (error) {
      setErr('Не сохранилось: ' + error.message);
      return;
    }
    setEditing(false);
    setQ('');
    setRes([]);
    await reload();
    roomSocket.broadcastSync('settings');
  };

  /* координаты на квадратичной дуге Безье с учётом направления полёта */
  const leftPt = { x: 24, y: 34 };
  const ctrlPt = { x: 150, y: 4 };
  const rightPt = { x: 276, y: 34 };

  const startPt = flyDir === 'to_me' ? rightPt : leftPt;
  const endPt = flyDir === 'to_me' ? leftPt : rightPt;
  const tArc = remainKm !== null ? pct : 0.5;

  const heartX = (1 - tArc) ** 2 * startPt.x + 2 * (1 - tArc) * tArc * ctrlPt.x + tArc ** 2 * endPt.x;
  const heartY = (1 - tArc) ** 2 * startPt.y + 2 * (1 - tArc) * tArc * ctrlPt.y + tArc ** 2 * endPt.y;
  const subCtrlX = (1 - tArc) * startPt.x + tArc * ctrlPt.x;
  const subCtrlY = (1 - tArc) * startPt.y + tArc * ctrlPt.y;

  const flyLabel =
    flyDir === 'to_me'
      ? 'Половинка летит к тебе'
      : flyDir === 'from_me'
        ? 'Ты летишь к половинке'
        : 'Кто к кому летит?';

  return (
    <section className={card + ' grid gap-3'}>
      <style>{`
        @keyframes dw-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3px); }
        }
        @keyframes dw-twinkle {
          0%, 100% { opacity: 0.25; transform: scale(0.85); }
          50% { opacity: 1; transform: scale(1.25); }
        }
        @keyframes dw-snow {
          0% { transform: translateY(-6px) translateX(0px); opacity: 0; }
          20% { opacity: 0.85; }
          100% { transform: translateY(135px) translateX(8px); opacity: 0; }
        }
        @keyframes dw-rain {
          0% { transform: translateY(-10px) rotate(16deg); opacity: 0; }
          25% { opacity: 0.7; }
          100% { transform: translateY(140px) translateX(-18px) rotate(16deg); opacity: 0; }
        }
        @keyframes dw-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.16); }
        }
      `}</style>

      <div className="flex items-center justify-between gap-2">
        <p className="font-hand text-3xl text-coral">🌍 Между нами</p>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs text-lilac/80 ring-1 ring-white/15 transition hover:bg-white/10 active:scale-95"
        >
          {editing ? <X size={12} /> : <Pencil size={12} />}
          <span>{editing ? 'Закрыть' : myCity ? 'Мой город' : 'Выбрать город'}</span>
        </button>
      </div>

      {editing && (
        <div className="grid gap-2 rounded-2xl bg-ink/60 p-3 ring-1 ring-white/15">
          <div className="flex items-center gap-2 rounded-xl bg-black/35 px-3 ring-1 ring-white/15 focus-within:ring-gold/60">
            <Search size={15} className="shrink-0 text-lilac/50" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={myCity ? `Сейчас: ${myCity.name}` : 'Твой город, например Астана'}
              className="w-full bg-transparent py-2 text-base text-lilac outline-none"
            />
            {busy && <Loader2 size={15} className="animate-spin text-lilac/50" />}
          </div>
          {err && <p className="text-xs text-coral/90">{err}</p>}
          {res.map((c) => (
            <button
              key={`${c.lat},${c.lon}`}
              type="button"
              onClick={() => void pick(c)}
              className="flex items-center gap-2 rounded-xl bg-plum/65 px-3 py-2 text-left text-sm ring-1 ring-white/10 transition hover:ring-gold/40 active:scale-[0.99]"
            >
              <MapPin size={14} className="shrink-0 text-gold" />
              <span className="min-w-0 truncate">
                {c.name}
                {c.country ? <span className="text-lilac/50">, {c.country}</span> : null}
              </span>
            </button>
          ))}
          <p className="text-[11px] text-lilac/45">
            Каждый выбирает свой город один раз. Точное местоположение телефона не используется.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <WeatherCol who="У тебя" city={myCity} w={myW} onPickCity={() => setEditing(true)} />
        <WeatherCol who="У половинки ♥" city={partnerCity} w={partnerW} />
      </div>

      {weatherCompare && (
        <div className="flex items-center justify-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-center text-[11px] text-lilac/80 ring-1 ring-white/10">
          <Sparkles size={12} className="shrink-0 text-gold" />
          <span>{weatherCompare}</span>
        </div>
      )}

      {!partnerCity && myCity && (
        <p className="text-center text-[11px] text-lilac/50">
          Вторая половинка тоже выбирает свой город здесь, и появится её погода.
        </p>
      )}

      {km !== null && myCity && partnerCity && (
        <div
          style={{
            background:
              'radial-gradient(115% 120% at 50% 0%, rgba(255, 122, 147, 0.14) 0%, rgba(20, 13, 32, 0.72) 70%)',
          }}
          className="grid gap-1.5 rounded-3xl p-3.5 text-center ring-1 ring-white/10"
        >
          <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-medium text-lilac/65">
            <span className="max-w-[30%] truncate text-left">{myCity.name.split(',')[0]}</span>

            <button
              type="button"
              onClick={() => void cycleFlyDir()}
              title="Нажми, чтобы выбрать направление полёта"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] ring-1 transition active:scale-95 ${
                flyDir !== 'neutral'
                  ? 'bg-coral/15 font-medium text-coral ring-coral/35'
                  : 'bg-white/5 text-lilac/65 ring-white/15 hover:text-lilac'
              }`}
            >
              <Plane size={10} className={flyDir === 'to_me' ? '-scale-x-100' : ''} />
              <span>{flyLabel}</span>
              <ArrowLeftRight size={9} className="opacity-70" />
            </button>

            <span className="max-w-[30%] truncate text-right">{partnerCity.name.split(',')[0]}</span>
          </div>

          <svg viewBox="0 0 300 44" className="mx-auto h-11 w-full max-w-[290px] overflow-visible">
            <defs>
              <linearGradient
                id="dwArcGrad"
                gradientUnits="userSpaceOnUse"
                x1={startPt.x}
                y1={startPt.y}
                x2={endPt.x}
                y2={endPt.y}
              >
                <stop offset="0%" stopColor="#FF7A93" />
                <stop offset="100%" stopColor="#FFD58A" />
              </linearGradient>
            </defs>

            {/* полная пунктирная дуга */}
            <path
              d={`M ${startPt.x} ${startPt.y} Q ${ctrlPt.x} ${ctrlPt.y} ${endPt.x} ${endPt.y}`}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="2"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />

            {/* пройденный участок дуги */}
            {remainKm !== null && (
              <path
                d={`M ${startPt.x} ${startPt.y} Q ${subCtrlX} ${subCtrlY} ${heartX} ${heartY}`}
                fill="none"
                stroke="url(#dwArcGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            {/* точки городов (золотая — пункт назначения, если направление выбрано) */}
            <circle cx={leftPt.x} cy={leftPt.y} r="4" fill={flyDir === 'to_me' ? '#FFD58A' : '#FF7A93'} />
            <circle cx={rightPt.x} cy={rightPt.y} r="4" fill={flyDir === 'from_me' ? '#FFD58A' : '#FF7A93'} />

            {/* сердечко на дуге */}
            <g transform={`translate(${heartX}, ${heartY})`}>
              <circle r="11" fill="rgba(255, 122, 147, 0.22)" />
              <g style={{ animation: 'dw-pulse 2.2s ease-in-out infinite' }}>
                <Heart x={-6} y={-6} size={12} className="fill-coral text-coral" />
              </g>
            </g>
          </svg>

          <p className="tabular-nums text-3xl font-extrabold leading-none text-coral">{fmtKm(km)} км</p>

          {remainKm !== null && (
            <div className="mt-1 grid gap-1">
              <p className="text-xs text-lilac/85">
                до встречи осталось <span className="font-bold text-gold">≈ {fmtKm(remainKm)} км</span>
                <span className="ml-1.5 text-[11px] text-lilac/50">({Math.round(pct * 100)}%)</span>
              </p>
              <p className="text-[10px] text-lilac/40">
                символический отсчёт: километры тают каждый день до даты встречи
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
