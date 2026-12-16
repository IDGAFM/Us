'use client';
import { useEffect, useMemo, useState } from 'react';
import { Check, Disc3, Headphones, MapPin, Music, Plus, Search, Sparkles, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { coverSrc } from '../../../extras';
import { plural } from '../../../shared/ui';

export interface BoothTrack {
  id: string;
  title: string;
  note?: string;
  badge?: string;
  cover?: string;
}

const field =
  'w-full rounded-xl bg-black/30 px-3 py-2 text-base text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60';
const miniChip =
  'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ring-1 ring-white/15 transition active:scale-95';

const SKIP_KEYS = /^(booth:|doodle_|song_|playlists|wishlist|since|meet|vibe_check|now_playing|lay:|react:|hid:|vault_|album_|sign)/;

const norm = (s: string) => s.trim().toLowerCase().replace(/ё/g, 'е');

/** Вытаскивает сохранённые города из настроек HomeTab (виджет DistanceWeather). */
export function extractWeatherCities(cfg?: Record<string, string>): string[] {
  if (!cfg) return [];
  const found: string[] = [];
  const seen = new Set<string>();

  const pushCity = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    const s = raw.trim();
    if (s.length < 2 || s.length > 40) return;
    if (/^(me|her|him|partner|true|false|null|undefined)$/i.test(s)) return;
    if (/^[0-9a-f-]{16,}$/i.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s) || /^https?:\/\//i.test(s)) return;
    if (!/[а-яёa-z]/i.test(s)) return;
    const key = norm(s);
    if (!seen.has(key)) {
      seen.add(key);
      found.push(s);
    }
  };

  const walk = (val: unknown, depth = 0) => {
    if (depth > 3 || val == null) return;
    if (typeof val === 'string') {
      pushCity(val);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((x) => walk(x, depth + 1));
      return;
    }
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      for (const k of ['city', 'name', 'label', 'title', 'from', 'to', 'myCity', 'partnerCity']) {
        if (typeof obj[k] === 'string') pushCity(obj[k]);
      }
      for (const [k, v] of Object.entries(obj)) {
        if (/^(lat|lon|lng|temp|icon|code|updatedAt|id|uid|tz|timezone)$/i.test(k)) continue;
        if (typeof v === 'object' && v !== null) walk(v, depth + 1);
      }
    }
  };

  for (const [k, v] of Object.entries(cfg)) {
    if (SKIP_KEYS.test(k) || !v) continue;
    if (!/(weather|city|cities|dist|loc|place|geo)/i.test(k)) continue;
    try {
      walk(JSON.parse(v));
    } catch {
      pushCity(v);
    }
  }
  return found;
}

type ShotsMode = '3' | '4' | '8' | '4x2' | 'none';
type SongSubMode = 'count' | 'title' | 'none';
type CitySubMode = 'count' | 'names' | 'none';

function detectModes(sub: string, cities: string[], track: string): { shots: ShotsMode; song: SongSubMode; city: CitySubMode } {
  const s = sub.trim();
  if (!s) return { shots: '4', song: 'count', city: 'count' };

  const shots: ShotsMode = /3\s*кадр/i.test(s)
    ? '3'
    : /8\s*кадр/i.test(s)
    ? '8'
    : /4\s*[×xх]\s*2/i.test(s)
      ? '4x2'
      : /4\s*кадр/i.test(s)
        ? '4'
        : 'none';

  const song: SongSubMode = s.includes('♪')
    ? 'title'
    : /\d+\s*пес/i.test(s)
      ? 'count'
      : track.trim()
        ? 'none'
        : 'count';

  const city: CitySubMode = /\d+\s*город/i.test(s)
    ? 'count'
    : cities.some((c) => norm(s).includes(norm(c)))
      ? 'names'
      : 'none';

  return { shots, song, city };
}

interface Props {
  sb: SupabaseClient;
  cfg?: Record<string, string>;
  tracks?: BoothTrack[];
  title: string;
  sub: string;
  song: string;
  /** Сколько кадров в ленте: 3 или 4. */
  frames?: number;
  onChange: (patch: { title?: string; sub?: string; song?: string }) => void;
}

export function StripMetaEditor({ sb, cfg, tracks, title, sub, song, frames = 4, onChange }: Props) {
  const [dbTracks, setDbTracks] = useState<BoothTrack[]>([]);
  const [query, setQuery] = useState('');
  const [songPickerOpen, setSongPickerOpen] = useState(false);

  // Резервная загрузка из songs, только если сверху не передали pl.tracks
  useEffect(() => {
    if (tracks && tracks.length > 0) return;
    let dead = false;
    void sb
      .from('songs')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (dead || !Array.isArray(data)) return;
        const list: BoothTrack[] = data
          .filter((r) => r && r.id != null)
          .map((r) => {
            const rawUrl = typeof r.url === 'string' ? r.url : '';
            const fallbackTitle = rawUrl
              ? decodeURIComponent(rawUrl.split('/').pop() || rawUrl).replace(/\.[^.]+$/, '')
              : 'Без названия';
            return {
              id: 'db:' + String(r.id),
              title: (typeof r.title === 'string' && r.title.trim()) || fallbackTitle,
              note: r.note ? String(r.note) : undefined,
            };
          });
        setDbTracks(list);
      });
    return () => {
      dead = true;
    };
  }, [sb, tracks]);

  const allTracks = useMemo(() => {
    const base = tracks && tracks.length > 0 ? tracks : dbTracks;
    const seen = new Set<string>();
    const out: BoothTrack[] = [];
    for (const t of base) {
      const k = norm(t.title);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(t);
    }
    return out;
  }, [tracks, dbTracks]);

  const sodId = useMemo(() => {
    try {
      return JSON.parse(cfg?.song_of_day || '')?.trackId as string | undefined;
    } catch {
      return undefined;
    }
  }, [cfg?.song_of_day]);

  const npId = useMemo(() => {
    try {
      return JSON.parse(cfg?.now_playing || '')?.trackId as string | undefined;
    } catch {
      return undefined;
    }
  }, [cfg?.now_playing]);

  const homeCities = useMemo(() => extractWeatherCities(cfg), [cfg]);
  const [selectedCities, setSelectedCities] = useState<string[]>(() => homeCities);
  const [customCity, setCustomCity] = useState('');
  const [addingCity, setAddingCity] = useState(false);

  useEffect(() => {
    if (homeCities.length > 0 && selectedCities.length === 0) {
      setSelectedCities(homeCities);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeCities.join('|')]);

  const initialModes = useMemo(() => detectModes(sub, homeCities, song), []);
  const [shotsMode, setShotsMode] = useState<ShotsMode>(initialModes.shots);
  const [songSubMode, setSongSubMode] = useState<SongSubMode>(initialModes.song);
  const [citySubMode, setCitySubMode] = useState<CitySubMode>(initialModes.city);

  const buildSub = (
    nextShots: ShotsMode,
    nextSongMode: SongSubMode,
    nextCityMode: CitySubMode,
    nextSongTitle: string,
    nextCities: string[],
  ) => {
    const parts: string[] = [];
    if (nextShots === '3') parts.push('3 кадра');
    else if (nextShots === '4') parts.push('4 кадра');
    else if (nextShots === '8') parts.push('8 кадров');
    else if (nextShots === '4x2') parts.push('4×2 кадра');

    if (nextSongMode === 'count') {
      const cnt = nextSongTitle.trim() ? 1 : 0;
      if (cnt) parts.push(`${cnt} ${plural(cnt, ['песня', 'песни', 'песен'])}`);
    } else if (nextSongMode === 'title' && nextSongTitle.trim()) {
      parts.push(`♪ ${nextSongTitle.trim()}`);
    }

    if (nextCityMode === 'count') {
      const cnt = nextCities.length;
      parts.push(`${cnt} ${plural(cnt, ['город', 'города', 'городов'])}`);
    } else if (nextCityMode === 'names' && nextCities.length > 0) {
      parts.push(nextCities.join(' · '));
    }

    return parts.join(' · ');
  };

  const applyParts = (
    nextShots = shotsMode,
    nextSongMode = songSubMode,
    nextCityMode = citySubMode,
    nextSongTitle = song,
    nextCities = selectedCities,
  ) => {
    const built = buildSub(nextShots, nextSongMode, nextCityMode, nextSongTitle, nextCities);
    onChange({ sub: built, song: nextSongTitle });
  };

  const toggleCity = (city: string) => {
    const exists = selectedCities.some((c) => norm(c) === norm(city));
    const next = exists
      ? selectedCities.filter((c) => norm(c) !== norm(city))
      : [...selectedCities, city];
    setSelectedCities(next);
    applyParts(shotsMode, songSubMode, citySubMode, song, next);
  };

  const addCustomCity = () => {
    const clean = customCity.trim();
    if (!clean) return;
    const next = selectedCities.some((c) => norm(c) === norm(clean))
      ? selectedCities
      : [...selectedCities, clean];
    setSelectedCities(next);
    setCustomCity('');
    setAddingCity(false);
    applyParts(shotsMode, songSubMode, citySubMode, song, next);
  };

  const allCityChoices = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of [...homeCities, ...selectedCities]) {
      const k = norm(c);
      if (!map.has(k)) map.set(k, c);
    }
    return Array.from(map.values());
  }, [homeCities, selectedCities]);

  const filteredTracks = useMemo(() => {
    const q = norm(query);
    const list = q
      ? allTracks.filter(
          (t) =>
            norm(t.title).includes(q) ||
            (t.note && norm(t.note).includes(q)) ||
            (t.badge && norm(t.badge).includes(q)),
        )
      : allTracks;
    return [...list].sort((a, b) => {
      const aPin = a.id === sodId || a.id === npId ? 1 : 0;
      const bPin = b.id === sodId || b.id === npId ? 1 : 0;
      return bPin - aPin;
    });
  }, [allTracks, query, sodId, npId]);

  return (
    <div className="grid gap-3">
      <input
        className={field}
        value={title}
        maxLength={28}
        placeholder="Заголовок (например: Мы)"
        onChange={(e) => onChange({ title: e.target.value })}
      />

      {/* Выбор песни из MusicTab */}
      <div className="grid gap-2 rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-lilac/80">
            <Music size={13} className="text-coral" />
            <span>Песня из музыки</span>
          </span>
          <button
            type="button"
            onClick={() => setSongPickerOpen((v) => !v)}
            className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-gold transition hover:bg-white/15"
          >
            {songPickerOpen ? 'Свернуть список' : `Выбрать (${allTracks.length})`}
          </button>
        </div>

        {song ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-coral/15 px-3 py-2 ring-1 ring-coral/40">
            <span className="truncate text-sm font-medium text-lilac">♪ {song}</span>
            <button
              type="button"
              onClick={() => applyParts(shotsMode, songSubMode, citySubMode, '', selectedCities)}
              aria-label="Убрать песню"
              className="shrink-0 rounded-full p-1 text-lilac/70 hover:text-coral"
            >
              <X size={14} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSongPickerOpen(true)}
            className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-left text-xs text-lilac/55 ring-1 ring-white/10 hover:ring-gold/40"
          >
            <span>Нажми, чтобы выбрать трек из MusicTab ({allTracks.length})…</span>
            <Disc3 size={15} className="text-gold/70" />
          </button>
        )}

        {songPickerOpen && (
          <div className="grid gap-2 pt-1">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lilac/50" />
              <input
                className="w-full rounded-xl bg-black/45 py-2 pl-9 pr-8 text-sm text-lilac outline-none ring-1 ring-white/15 focus:ring-coral"
                placeholder={`Поиск по трекам (${allTracks.length})…`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-lilac/60 hover:text-lilac"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="grid max-h-52 gap-1 overflow-y-auto pr-0.5">
              {filteredTracks.length === 0 ? (
                <p className="py-3 text-center text-xs text-lilac/50">Ничего не найдено по запросу «{query}»</p>
              ) : (
                filteredTracks.map((t) => {
                  const active = norm(song) === norm(t.title);
                  const src = coverSrc(t.cover);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        applyParts(shotsMode, songSubMode, citySubMode, t.title, selectedCities);
                        setSongPickerOpen(false);
                      }}
                      className={`flex items-center gap-2.5 rounded-xl p-1.5 text-left transition ${
                        active ? 'bg-coral/25 ring-1 ring-coral' : 'bg-black/25 hover:bg-black/45'
                      }`}
                    >
                      <div className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-plum">
                        {src ? (
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Disc3 size={14} className="text-gold" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-lilac">{t.title}</p>
                        <div className="flex items-center gap-1.5 text-[10px] text-lilac/55">
                          {t.id === sodId && (
                            <span className="inline-flex items-center gap-0.5 text-gold">
                              <Sparkles size={10} /> Песня дня
                            </span>
                          )}
                          {t.id === npId && (
                            <span className="inline-flex items-center gap-0.5 text-coral">
                              <Headphones size={10} /> Сейчас играет
                            </span>
                          )}
                          {t.id !== sodId && t.id !== npId && (
                            <span className="truncate">{t.note || t.badge || 'В списке'}</span>
                          )}
                        </div>
                      </div>
                      {active && <Check size={14} className="shrink-0 text-coral" />}
                    </button>
                  );
                })
              )}
            </div>

            <div className="grid gap-1 border-t border-white/10 pt-2">
              <span className="text-[11px] text-lilac/50">Или своя подпись песни вручную:</span>
              <input
                className="w-full rounded-xl bg-black/30 px-3 py-1.5 text-xs text-lilac outline-none ring-1 ring-white/10 focus:ring-gold/50"
                value={song}
                maxLength={44}
                placeholder="Впиши своё название песни…"
                onChange={(e) => applyParts(shotsMode, songSubMode, citySubMode, e.target.value, selectedCities)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Конструктор подписи: кадры · песня · города из HomeTab */}
      <div className="grid gap-2.5 rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/10">
        <span className="text-xs font-medium text-lilac/80">Подпись: кадры, песня и города</span>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[11px] text-lilac/55">Кадры:</span>
          {(
            [
              ...(frames === 3
                ? [{ id: '3', label: '3 кадра' }]
                : [
                    { id: '4', label: '4 кадра' },
                    { id: '8', label: '8 кадров' },
                    { id: '4x2', label: '4×2 кадра' },
                  ]),
              { id: 'none', label: 'Скрыть' },
            ] as { id: ShotsMode; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setShotsMode(item.id);
                applyParts(item.id, songSubMode, citySubMode, song, selectedCities);
              }}
              className={`${miniChip} ${shotsMode === item.id ? 'bg-lilac font-semibold text-ink' : 'text-lilac/75'}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[11px] text-lilac/55">Песня:</span>
          {(
            [
              { id: 'count', label: song.trim() ? '1 песня' : '0 песен' },
              { id: 'title', label: '♪ Название' },
              { id: 'none', label: 'Скрыть' },
            ] as { id: SongSubMode; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSongSubMode(item.id);
                applyParts(shotsMode, item.id, citySubMode, song, selectedCities);
              }}
              className={`${miniChip} ${songSubMode === item.id ? 'bg-lilac font-semibold text-ink' : 'text-lilac/75'}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11px] text-lilac/55">Города:</span>
            {allCityChoices.map((city) => {
              const on = selectedCities.some((c) => norm(c) === norm(city));
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => toggleCity(city)}
                  className={`${miniChip} ${on ? 'bg-gold font-semibold text-ink' : 'text-lilac/70'}`}
                >
                  <MapPin size={11} />
                  <span>{city}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setAddingCity((v) => !v)}
              className={`${miniChip} text-lilac/70 hover:text-lilac`}
              title="Добавить город вручную"
            >
              <Plus size={11} />
              <span>Город</span>
            </button>
          </div>

          {addingCity && (
            <div className="flex gap-1.5">
              <input
                className="min-w-0 flex-1 rounded-xl bg-black/35 px-2.5 py-1 text-xs text-lilac outline-none ring-1 ring-white/15 focus:ring-gold"
                placeholder="Название города…"
                value={customCity}
                onChange={(e) => setCustomCity(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCustomCity()}
              />
              <button
                type="button"
                onClick={addCustomCity}
                className="rounded-xl bg-gold px-3 py-1 text-xs font-semibold text-ink"
              >
                Ок
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11px] text-lilac/55">Вид:</span>
            {(
              [
                {
                  id: 'count',
                  label: `${selectedCities.length} ${plural(selectedCities.length, ['город', 'города', 'городов'])}`,
                },
                { id: 'names', label: 'Названиями' },
                { id: 'none', label: 'Скрыть' },
              ] as { id: CitySubMode; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCitySubMode(item.id);
                  applyParts(shotsMode, songSubMode, item.id, song, selectedCities);
                }}
                className={`${miniChip} ${citySubMode === item.id ? 'bg-coral font-semibold text-ink' : 'text-lilac/75'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <input
          className={field + ' !py-1.5 text-sm'}
          value={sub}
          maxLength={48}
          placeholder="Подзаголовок ленты"
          onChange={(e) => onChange({ sub: e.target.value })}
        />
      </div>
    </div>
  );
}