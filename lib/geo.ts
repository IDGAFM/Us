// Гео-помощники: поиск города (Open-Meteo geocoding), погода (Open-Meteo forecast), расстояние (гаверсинус).
// Ключи не нужны, точная геолокация телефона не используется.

export interface City {
  name: string;
  lat: number;
  lon: number;
  country?: string;
}

export function parseCity(raw?: string): City | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (o && typeof o.name === 'string' && Number.isFinite(o.lat) && Number.isFinite(o.lon)) return o as City;
  } catch {
    /* битая запись */
  }
  return null;
}

export async function searchCities(q: string, signal?: AbortSignal): Promise<City[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=ru&format=json`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('geocoding ' + r.status);
  const j = (await r.json()) as {
    results?: { name: string; latitude: number; longitude: number; country?: string; admin1?: string }[];
  };
  return (j.results || []).map((x) => ({
    name: x.admin1 && x.admin1 !== x.name ? `${x.name}, ${x.admin1}` : x.name,
    lat: x.latitude,
    lon: x.longitude,
    country: x.country,
  }));
}

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Weather {
  temp: number;
  code: number;
  day: boolean;
}

const cache = new Map<string, { at: number; w: Weather }>();

export async function fetchWeather(c: City, force = false): Promise<Weather | null> {
  const key = `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.w;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`;
    const r = await fetch(url);
    if (!r.ok) return hit?.w ?? null;
    const j = (await r.json()) as { current?: { temperature_2m: number; weather_code: number; is_day: number } };
    if (!j.current) return hit?.w ?? null;
    const w: Weather = { temp: j.current.temperature_2m, code: j.current.weather_code, day: j.current.is_day === 1 };
    cache.set(key, { at: Date.now(), w });
    return w;
  } catch {
    return hit?.w ?? null;
  }
}

/** WMO weather code → эмодзи и подпись. */
export function describeWeather(code: number, day: boolean): { icon: string; text: string } {
  if (code === 0) return { icon: day ? '☀️' : '🌙', text: day ? 'ясно' : 'ясная ночь' };
  if (code === 1) return { icon: day ? '🌤️' : '🌙', text: 'почти ясно' };
  if (code === 2) return { icon: '⛅', text: 'облачно' };
  if (code === 3) return { icon: '☁️', text: 'пасмурно' };
  if (code === 45 || code === 48) return { icon: '🌫️', text: 'туман' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', text: 'морось' };
  if (code >= 61 && code <= 67) return { icon: '🌧️', text: 'дождь' };
  if (code >= 71 && code <= 77) return { icon: '❄️', text: 'снег' };
  if (code >= 80 && code <= 82) return { icon: '🌧️', text: 'ливень' };
  if (code === 85 || code === 86) return { icon: '❄️', text: 'снегопад' };
  if (code >= 95) return { icon: '⛈️', text: 'гроза' };
  return { icon: '🌡️', text: '' };
}

/** −5° с настоящим минусом. */
export const fmtTemp = (t: number) => {
  const r = Math.round(t);
  return `${r < 0 ? '−' : r > 0 ? '+' : ''}${Math.abs(r)}°`;
};
