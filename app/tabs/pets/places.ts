import { ACCESSORIES, OUTFITS } from './items';
import { type RoomId, type Species, type WalkId } from './types';

/* ── Дом и прогулки ── */
export const ROOMS: { id: RoomId; emoji: string; label: string }[] = [
  { id: 'living', emoji: '🛋️', label: 'Гостиная' },
  { id: 'kitchen', emoji: '🍳', label: 'Кухня' },
  { id: 'bath', emoji: '🛁', label: 'Ванная' },
  { id: 'bedroom', emoji: '🛏️', label: 'Спальня' },
  { id: 'outdoor', emoji: '🛝', label: 'Улица' },
];

/** Новогодний сезон: с 1 декабря по 14 января — ёлки, гирлянды и каток вместо бассейна */
export const isNewYear = (d: Date = new Date()) => (d.getMonth() === 11) || (d.getMonth() === 0 && d.getDate() <= 14);

export type Tod = 'day' | 'dusk' | 'night';
export const todOf = (h: number): Tod => (h >= 22 || h < 6 ? 'night' : h >= 19 || h < 8 ? 'dusk' : 'day');

export interface Critter {
  emoji: string;
  label: string;
  line: string;
  air?: boolean;
}
export interface Walk {
  id: WalkId;
  emoji: string;
  title: string;
  hint: string;
  cost: { energy: number; hunger: number; hygiene: number };
  joy: number;
  xp: number;
  teethHit?: number;
  cozy: string[]; // одежда/аксессуары «в тему»
  cozyText: string;
  critters: Critter[];
}
export const WALKS: Walk[] = [
  {
    id: 'park',
    emoji: '🌳',
    title: 'Парк',
    hint: 'Фонтан, утки и скамейки',
    cost: { energy: 14, hunger: 8, hygiene: 12 },
    joy: 18,
    xp: 40,
    cozy: ['raincoat', 'hoodie', 'tee', 'cap'],
    cozyText: 'Удобно гулять в парке — «в тему»!',
    critters: [
      { emoji: '🦆', label: 'Утка', line: 'Кря-кря! Утка поплыла к хлебушку' },
      { emoji: '🐿️', label: 'Белка', line: 'Белка спряталась за деревом' },
      { emoji: '🦋', label: 'Бабочка', line: 'Бабочка села на носик!', air: true },
      { emoji: '🐦', label: 'Воробей', line: 'Воробей чирикнул в ответ', air: true },
      { emoji: '🧺', label: 'Пикник', line: 'Кто-то оставил корзинку для пикника' },
      { emoji: '🎈', label: 'Шарик', line: 'Шарик улетает ввысь!', air: true },
    ],
  },
  {
    id: 'beach',
    emoji: '🏖️',
    title: 'Пляж',
    hint: 'Море, ракушки и крабики',
    cost: { energy: 18, hunger: 10, hygiene: 22 },
    joy: 24,
    xp: 50,
    cozy: ['sailor', 'ring', 'straw', 'shades'],
    cozyText: 'Пляжный наряд — просто класс!',
    critters: [
      { emoji: '🦀', label: 'Крабик', line: 'Крабик боком убежал в нору' },
      { emoji: '🐚', label: 'Ракушка', line: 'В ракушке слышно море 🌊' },
      { emoji: '🐬', label: 'Дельфин', line: 'Дельфин выпрыгнул из воды!', air: true },
      { emoji: '🏐', label: 'Мячик', line: 'Поймали пляжный мячик' },
      { emoji: '⭐', label: 'Морская звезда', line: 'Морская звезда на песке' },
      { emoji: '🕊️', label: 'Чайка', line: 'Чайка кричит над волнами', air: true },
    ],
  },
  {
    id: 'forest',
    emoji: '🌲',
    title: 'Лес',
    hint: 'Грибы, ёжики и светлячки',
    cost: { energy: 16, hunger: 10, hygiene: 26 },
    joy: 20,
    xp: 46,
    cozy: ['overalls', 'wizard', 'hoodie'],
    cozyText: 'В лесу самое то!',
    critters: [
      { emoji: '🍄', label: 'Грибок', line: 'Красивый гриб — но не для еды!' },
      { emoji: '🐿️', label: 'Белка', line: 'Белка запасает орешки' },
      { emoji: '🦔', label: 'Ёжик', line: 'Ёжик фыркнул и свернулся' },
      { emoji: '🦉', label: 'Сова', line: 'Сова ухнула с ветки', air: true },
      { emoji: '🐛', label: 'Гусеница', line: 'Гусеница ползёт по листику' },
      { emoji: '🌰', label: 'Жёлудь', line: 'Нашли большой жёлудь' },
    ],
  },
  {
    id: 'city',
    emoji: '🏙️',
    title: 'Город',
    hint: 'Улицы, кафе и огни',
    cost: { energy: 12, hunger: 6, hygiene: 8 },
    joy: 16,
    xp: 36,
    cozy: ['tux', 'dress', 'glasses', 'cap'],
    cozyText: 'Модный выход в город!',
    critters: [
      { emoji: '🐦', label: 'Голубь', line: 'Голубь важно прошёлся рядом', air: true },
      { emoji: '🐈', label: 'Уличный кот', line: 'Уличный кот поздоровался' },
      { emoji: '🍦', label: 'Мороженое', line: 'Мороженщик помахал рукой' },
      { emoji: '🥐', label: 'Круассан', line: 'Из кафе пахнет круассанами' },
      { emoji: '📮', label: 'Почта', line: 'Красный почтовый ящик' },
      { emoji: '🎈', label: 'Шарик', line: 'Кто-то выпустил шарик', air: true },
    ],
  },
  {
    id: 'winter',
    emoji: '❄️',
    title: 'Зимний холм',
    hint: 'Снег, снеговик и санки',
    cost: { energy: 22, hunger: 12, hygiene: 10 },
    joy: 22,
    xp: 48,
    cozy: ['puffer', 'sweater', 'scarf', 'beanie', 'hoodie'],
    cozyText: 'Тепло одет — не замёрзнет!',
    critters: [
      { emoji: '⛄', label: 'Снеговик', line: 'Снеговик подмигнул морковным носом' },
      { emoji: '❄️', label: 'Снежинка', line: 'Поймали снежинку на язык', air: true },
      { emoji: '🦌', label: 'Олень', line: 'Олень вышел из-за ёлок' },
      { emoji: '🛷', label: 'Санки', line: 'Санки сами едут с горки!' },
      { emoji: '🧤', label: 'Варежка', line: 'Кто-то потерял варежку' },
      { emoji: '🕊️', label: 'Снегирь', line: 'Снегирь сел на ветку', air: true },
    ],
  },
  {
    id: 'fair',
    emoji: '🎡',
    title: 'Ярмарка',
    hint: 'Карусели, шарики и сладости',
    cost: { energy: 18, hunger: 12, hygiene: 14 },
    joy: 28,
    xp: 54,
    teethHit: 8,
    cozy: ['party', 'cape', 'crown', 'tee'],
    cozyText: 'Праздничный вид!',
    critters: [
      { emoji: '🎈', label: 'Шарик', line: 'Достался воздушный шарик!', air: true },
      { emoji: '🍭', label: 'Леденец', line: 'Сладкий леденец (зубки, держитесь!)' },
      { emoji: '🍿', label: 'Попкорн', line: 'Целое ведро попкорна' },
      { emoji: '🎠', label: 'Карусель', line: 'Покатались на карусели' },
      { emoji: '🧸', label: 'Приз', line: 'Выиграли плюшевый приз' },
      { emoji: '🎟️', label: 'Билетик', line: 'Счастливый билетик!' },
    ],
  },
];
export const WALK_BY = Object.fromEntries(WALKS.map((w) => [w.id, w])) as Record<WalkId, Walk>;
export const WALK_SECONDS = 36;
export const findsOf = (loc: WalkId): { id: string; label: string; emoji: string }[] =>
  [...OUTFITS, ...ACCESSORIES].filter((x) => x.find === loc);
export const itemLabel = (id: string) => {
  const it = [...OUTFITS, ...ACCESSORIES].find((x) => x.id === id);
  return it ? `${it.emoji} ${it.label}` : id;
};
/** Любит ли питомец воду (купание) */
export const WATER: Record<Species, 'love' | 'ok' | 'hate'> = {
  cat: 'hate',
  dog: 'ok',
  bunny: 'hate',
  fox: 'ok',
  penguin: 'love',
  bear: 'ok',
  panda: 'ok',
  hamster: 'hate',
};
/** Что у питомца за «туалет» */
export const LOO: Record<Species, 'tray' | 'pad' | 'toilet'> = {
  cat: 'tray',
  dog: 'pad',
  bunny: 'tray',
  fox: 'pad',
  penguin: 'toilet',
  bear: 'toilet',
  panda: 'toilet',
  hamster: 'tray',
};
