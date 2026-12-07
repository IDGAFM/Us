'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MapPin, Pencil, Search } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { describeWeather, fetchWeather, fmtTemp, haversineKm, parseCity, searchCities, type City, type Weather } from '../../lib/geo';
import { roomSocket, useNow } from '../shared/hooks';
import { card } from '../shared/ui';

interface Props {
  me: string;
  cfg: Record<string, string>;
  reload: () => Promise<unknown>;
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

function WeatherCol({ who, city, w }: { who: string; city: City | null; w: Weather | null }) {
  const d = w ? describeWeather(w.code, w.day) : null;
  return (
    <div className="grid content-start gap-0.5 rounded-2xl bg-ink/55 p-3 text-center ring-1 ring-white/10">
      <span className="text-[11px] text-lilac/60">{who}</span>
      {city ? (
        <>
          <span className="truncate text-xs font-semibold text-lilac">{city.name.split(',')[0]}</span>
          {w && d ? (
            <>
              <span className="text-3xl leading-tight">{d.icon}</span>
              <span className="tabular-nums text-2xl font-extrabold leading-none text-gold">{fmtTemp(w.temp)}</span>
              <span className="text-[11px] text-lilac/60">{d.text}</span>
            </>
          ) : (
            <Loader2 size={18} className="mx-auto my-3 animate-spin text-lilac/50" />
          )}
        </>
      ) : (
        <span className="py-4 text-xs text-lilac/45">город не выбран</span>
      )}
    </div>
  );
}

export function DistanceWeather({ me, cfg, reload }: Props) {
  const now = useNow();
  const myKey = `city:${me}`;
  const myCity = useMemo(() => parseCity(cfg[myKey]), [cfg, myKey]);
  const partnerCity = useMemo(() => {
    const e = Object.entries(cfg).find(([k]) => k.startsWith('city:') && k !== myKey);
    return e ? parseCity(e[1]) : null;
  }, [cfg, myKey]);

  const myW = useWeather(myCity);
  const partnerW = useWeather(partnerCity);

  const km = myCity && partnerCity ? haversineKm(myCity, partnerCity) : null;

  /* ───── «осталось до встречи» в км: расстояние линейно тает от дня, когда задана дата встречи, до самой встречи ───── */
  const meetTs = cfg.meet ? new Date(cfg.meet).getTime() : NaN;
  const meetFrom = useMemo(() => {
    try {
      const o = JSON.parse(cfg.meet_from || '');
      return o && typeof o.meet === 'string' && typeof o.from === 'string' ? (o as { meet: string; from: string }) : null;
    } catch {
      return null;
    }
  }, [cfg.meet_from]);
  const wroteFor = useRef('');
  useEffect(() => {
    if (!cfg.meet || Number.isNaN(meetTs)) return;
    if (meetFrom?.meet === cfg.meet) return;
    if (wroteFor.current === cfg.meet) return; // уже пишем, ждём обновления cfg
    wroteFor.current = cfg.meet;
    void (async () => {
      const { error } = await sb.from('settings').upsert({ key: 'meet_from', value: JSON.stringify({ meet: cfg.meet, from: new Date().toISOString() }) });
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

  return (
    <section className={card + ' grid gap-3'}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-hand text-3xl text-coral">🌍 Между нами</p>
        <button
          onClick={() => setEditing((v) => !v)}
          className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-lilac/70 ring-1 ring-white/15 active:scale-95"
        >
          <Pencil size={12} />
          {myCity ? 'Мой город' : 'Выбрать город'}
        </button>
      </div>

      {editing && (
        <div className="grid gap-2 rounded-2xl bg-ink/50 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-2 rounded-xl bg-black/30 px-3 ring-1 ring-white/15 focus-within:ring-gold/60">
            <Search size={15} className="text-lilac/50" />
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
              onClick={() => void pick(c)}
              className="flex items-center gap-2 rounded-xl bg-plum/60 px-3 py-2 text-left text-sm ring-1 ring-white/10 active:scale-[0.99]"
            >
              <MapPin size={14} className="shrink-0 text-gold" />
              <span className="min-w-0 truncate">
                {c.name}
                {c.country ? <span className="text-lilac/50">, {c.country}</span> : null}
              </span>
            </button>
          ))}
          <p className="text-[11px] text-lilac/45">Каждый выбирает свой город один раз. Точное местоположение телефона не используется.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <WeatherCol who="У тебя" city={myCity} w={myW} />
        <WeatherCol who="У второй половинки ♥" city={partnerCity} w={partnerW} />
      </div>

      {!partnerCity && myCity && <p className="text-center text-[11px] text-lilac/50">Вторая половинка тоже выбирает свой город здесь, и появится её погода.</p>}

      {km !== null && (
        <div className="grid gap-2 rounded-2xl bg-ink/55 p-3 text-center ring-1 ring-white/10">
          <p className="text-xs text-lilac/65">нас разделяют</p>
          <p className="tabular-nums text-3xl font-extrabold leading-none text-coral">{fmtKm(km)} км</p>
          {remainKm !== null && (
            <>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all duration-1000" style={{ width: `${(pct * 100).toFixed(2)}%` }} />
              </div>
              <p className="text-xs text-lilac/80">
                до встречи осталось <span className="font-bold text-gold">≈ {fmtKm(remainKm)} км</span>
              </p>
              <p className="text-[10px] text-lilac/40">символический отсчёт: километры тают каждый день до даты встречи</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
