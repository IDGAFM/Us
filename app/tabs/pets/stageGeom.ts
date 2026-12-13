/** Геометрия сцены: SVG-комнаты рисуются в 360×380, пол — от FLOOR_TOP до FLOOR_BOT (по нему бегают питомцы). */
export const SCENE_W = 360;
export const SCENE_H = 420;
export const FLOOR_TOP = 208;
export const FLOOR_BOT = 392;
/** Масштаб питомца по глубине: у стены мельче, у «камеры» крупнее */
export const depthScale = (y: number) => 0.74 + 0.4 * Math.max(0, Math.min(1, (y - FLOOR_TOP) / (FLOOR_BOT - FLOOR_TOP)));

/** У каждого питомца своя миска и своя кроватка: сколько питомцев — столько мисок и кроваток */
const ROW: Record<number, number[]> = { 1: [180], 2: [112, 248], 3: [66, 180, 294] };
export const rowXs = (count: number) => ROW[Math.max(1, Math.min(3, count))];
/** кроватки: при троих чуть меньше, чтобы осталось место под шкаф и комод */
const BEDS: Record<number, number[]> = { 1: [180], 2: [112, 248], 3: [100, 180, 260] };
export const bedXs = (count: number) => BEDS[Math.max(1, Math.min(3, count))];
export const bedScale = (count: number) => (count >= 3 ? 0.74 : 1);
export const BED_Y = 250;
export const BOWL_Y = 366;
export const bedPos = (count: number, idx: number): [number, number] => [bedXs(count)[idx] ?? 180, BED_Y];
export const bowlPos = (count: number, idx: number): [number, number] => [rowXs(count)[idx] ?? 180, BOWL_Y];
/** спальня: кроватки стоят у стены, ходить можно только перед ними */
export const roomFloorTop = (room: string) => (room === 'bedroom' ? BED_Y + 46 : room === 'outdoor' ? 236 : FLOOR_TOP);
