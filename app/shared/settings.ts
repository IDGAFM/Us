import { sb } from '../../lib/supabase';

/**
 * Все настройки КРОМЕ тяжёлых данных пиксель-арта (pixel_art_board, pixel_art_progress, pixel_dd_*, pixel_dm_*).
 * Их читает только вкладка «Рисование» отдельными лёгкими запросами. Раньше Главная, Альбом и Музыка
 * тянули их при каждом событии базы, это и съедало egress.
 */
export async function fetchSettingsLight(): Promise<Record<string, string>> {
  const { data } = await sb.from('settings').select('key, value').not('key', 'like', 'pixel_*');
  return Object.fromEntries((data || []).map((r: { key: string; value: string }) => [r.key, r.value]));
}
