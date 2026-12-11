import { SPECIES_META } from './species';
import { type AccessoryId, type OutfitId, type Species, type WalkId } from './types';

export const ACCESSORIES: { id: AccessoryId; label: string; emoji: string; minLevel: number; find?: WalkId }[] = [
  { id: 'none', label: 'Без всего', emoji: '✨', minLevel: 1 },
  { id: 'bell', label: 'Бубенчик', emoji: '🔔', minLevel: 1 },
  { id: 'bow', label: 'Бантик', emoji: '🎀', minLevel: 2 },
  { id: 'scarf', label: 'Шарфик', emoji: '🧣', minLevel: 3 },
  { id: 'glasses', label: 'Очки', emoji: '👓', minLevel: 4 },
  { id: 'crown', label: 'Корона', emoji: '👑', minLevel: 5 },
  { id: 'shades', label: 'Очки-звёзды', emoji: '😎', minLevel: 6 },
  { id: 'flower', label: 'Цветочек', emoji: '🌸', minLevel: 7 },
  { id: 'cap', label: 'Кепка', emoji: '🧢', minLevel: 8 },
  { id: 'chef', label: 'Колпак повара', emoji: '👨‍🍳', minLevel: 9 },
  { id: 'beanie', label: 'Шапка-бини', emoji: '⛄', minLevel: 99, find: 'winter' },
  { id: 'straw', label: 'Соломенная шляпа', emoji: '👒', minLevel: 99, find: 'beach' },
  { id: 'wizard', label: 'Колпак мага', emoji: '🧙', minLevel: 99, find: 'forest' },
  { id: 'party', label: 'Праздничный колпак', emoji: '🥳', minLevel: 99, find: 'fair' },
];
export const HATS: AccessoryId[] = ['crown', 'cap', 'chef', 'beanie', 'straw', 'wizard', 'party'];

/** Одежда: открывается уровнем или находкой на прогулке */
export const OUTFITS: { id: OutfitId; label: string; emoji: string; minLevel: number; find?: WalkId }[] = [
  { id: 'none', label: 'Без одежды', emoji: '✨', minLevel: 1 },
  { id: 'tee', label: 'Футболка', emoji: '👕', minLevel: 1 },
  { id: 'pajamas', label: 'Пижама', emoji: '🌙', minLevel: 2 },
  { id: 'hoodie', label: 'Худи', emoji: '🧥', minLevel: 3 },
  { id: 'dress', label: 'Платьице', emoji: '👗', minLevel: 4 },
  { id: 'sweater', label: 'Свитер', emoji: '🧶', minLevel: 5 },
  { id: 'overalls', label: 'Комбинезон', emoji: '👖', minLevel: 6 },
  { id: 'cape', label: 'Плащ героя', emoji: '🦸', minLevel: 9 },
  { id: 'raincoat', label: 'Дождевик', emoji: '☔', minLevel: 99, find: 'park' },
  { id: 'sailor', label: 'Матроска', emoji: '⚓', minLevel: 99, find: 'beach' },
  { id: 'ring', label: 'Круг для плавания', emoji: '🛟', minLevel: 99, find: 'beach' },
  { id: 'puffer', label: 'Пуховик', emoji: '❄️', minLevel: 99, find: 'winter' },
  { id: 'tux', label: 'Смокинг', emoji: '🤵', minLevel: 99, find: 'city' },
];
export const isOwned = (it: { id: string; minLevel: number }, level: number, found: string[]) =>
  level >= it.minLevel || found.includes(it.id);

/* ── Еда ── */
export type FoodCat = 'fav' | 'meal' | 'healthy' | 'snack' | 'sweet' | 'drink';
export interface Food {
  id: string;
  emoji: string;
  label: string;
  cat: FoodCat;
  hunger: number; // +сытость
  joy: number; // +счастье
  teeth: number; // влияние на зубки (сладкое портит, хрустящее чистит)
  potty: number; // насколько быстрее захочется в туалет (отрицательное)
  minLevel: number;
}
export const FOOD_CATS: { id: FoodCat; emoji: string; label: string }[] = [
  { id: 'fav', emoji: '⭐', label: 'Любимое' },
  { id: 'meal', emoji: '🍽️', label: 'Обед' },
  { id: 'healthy', emoji: '🥗', label: 'Полезное' },
  { id: 'snack', emoji: '🍖', label: 'Вкусняшки' },
  { id: 'sweet', emoji: '🍰', label: 'Сладкое' },
  { id: 'drink', emoji: '🥤', label: 'Напитки' },
];
export const FOODS: Food[] = [
  { id: 'kibble', emoji: '🥣', label: 'Сухой корм', cat: 'meal', hunger: 30, joy: 2, teeth: 4, potty: -8, minLevel: 1 },
  { id: 'wet', emoji: '🥫', label: 'Консервы', cat: 'meal', hunger: 36, joy: 6, teeth: -2, potty: -10, minLevel: 1 },
  { id: 'porridge', emoji: '🍚', label: 'Каша', cat: 'meal', hunger: 34, joy: 3, teeth: 0, potty: -9, minLevel: 1 },
  { id: 'soup', emoji: '🍲', label: 'Супчик', cat: 'meal', hunger: 40, joy: 6, teeth: 0, potty: -12, minLevel: 2 },
  { id: 'pasta', emoji: '🍝', label: 'Паста', cat: 'meal', hunger: 42, joy: 10, teeth: -3, potty: -12, minLevel: 3 },
  { id: 'stew', emoji: '🍛', label: 'Рагу', cat: 'meal', hunger: 46, joy: 10, teeth: -2, potty: -14, minLevel: 4 },
  { id: 'pizza', emoji: '🍕', label: 'Пицца', cat: 'meal', hunger: 44, joy: 15, teeth: -5, potty: -14, minLevel: 5 },
  { id: 'sushi', emoji: '🍣', label: 'Суши', cat: 'meal', hunger: 42, joy: 13, teeth: -1, potty: -10, minLevel: 6 },

  { id: 'apple', emoji: '🍎', label: 'Яблочко', cat: 'healthy', hunger: 18, joy: 6, teeth: 3, potty: -4, minLevel: 1 },
  { id: 'carrot', emoji: '🥕', label: 'Морковка', cat: 'healthy', hunger: 18, joy: 6, teeth: 6, potty: -4, minLevel: 1 },
  { id: 'banana', emoji: '🍌', label: 'Банан', cat: 'healthy', hunger: 22, joy: 8, teeth: -1, potty: -6, minLevel: 2 },
  { id: 'broccoli', emoji: '🥦', label: 'Брокколи', cat: 'healthy', hunger: 15, joy: 2, teeth: 2, potty: -5, minLevel: 2 },
  { id: 'cucumber', emoji: '🥒', label: 'Огурчик', cat: 'healthy', hunger: 12, joy: 4, teeth: 3, potty: -7, minLevel: 3 },
  { id: 'strawberry', emoji: '🍓', label: 'Клубничка', cat: 'healthy', hunger: 14, joy: 10, teeth: -1, potty: -3, minLevel: 3 },
  { id: 'blueberry', emoji: '🫐', label: 'Черничка', cat: 'healthy', hunger: 12, joy: 9, teeth: 0, potty: -3, minLevel: 4 },
  { id: 'corn', emoji: '🌽', label: 'Кукуруза', cat: 'healthy', hunger: 20, joy: 6, teeth: -1, potty: -6, minLevel: 4 },
  { id: 'nuts', emoji: '🥜', label: 'Орешки', cat: 'healthy', hunger: 20, joy: 8, teeth: 1, potty: -4, minLevel: 5 },

  { id: 'fish', emoji: '🐟', label: 'Рыбка', cat: 'snack', hunger: 28, joy: 8, teeth: 0, potty: -8, minLevel: 1 },
  { id: 'shrimp', emoji: '🍤', label: 'Креветки', cat: 'snack', hunger: 30, joy: 10, teeth: 0, potty: -8, minLevel: 2 },
  { id: 'chicken', emoji: '🍗', label: 'Курочка', cat: 'snack', hunger: 34, joy: 10, teeth: -1, potty: -9, minLevel: 2 },
  { id: 'meat', emoji: '🥩', label: 'Мясо', cat: 'snack', hunger: 36, joy: 10, teeth: -1, potty: -10, minLevel: 3 },
  { id: 'cheese', emoji: '🧀', label: 'Сырок', cat: 'snack', hunger: 22, joy: 8, teeth: -2, potty: -6, minLevel: 1 },
  { id: 'bone', emoji: '🦴', label: 'Косточка', cat: 'snack', hunger: 22, joy: 12, teeth: 8, potty: -4, minLevel: 1 },
  { id: 'dental', emoji: '🦷', label: 'Зубная палочка', cat: 'snack', hunger: 10, joy: 4, teeth: 16, potty: -2, minLevel: 2 },

  { id: 'cookie', emoji: '🍪', label: 'Печенье', cat: 'sweet', hunger: 12, joy: 16, teeth: -8, potty: -4, minLevel: 1 },
  { id: 'candy', emoji: '🍭', label: 'Леденец', cat: 'sweet', hunger: 6, joy: 18, teeth: -12, potty: -2, minLevel: 4 },
  { id: 'cupcake', emoji: '🧁', label: 'Капкейк', cat: 'sweet', hunger: 15, joy: 18, teeth: -10, potty: -5, minLevel: 3 },
  { id: 'donut', emoji: '🍩', label: 'Пончик', cat: 'sweet', hunger: 16, joy: 19, teeth: -10, potty: -5, minLevel: 5 },
  { id: 'icecream', emoji: '🍦', label: 'Мороженое', cat: 'sweet', hunger: 10, joy: 20, teeth: -10, potty: -5, minLevel: 6 },
  { id: 'honey', emoji: '🍯', label: 'Мёд', cat: 'sweet', hunger: 14, joy: 14, teeth: -8, potty: -3, minLevel: 2 },
  { id: 'cake', emoji: '🍰', label: 'Тортик', cat: 'sweet', hunger: 18, joy: 24, teeth: -14, potty: -6, minLevel: 7 },

  { id: 'water', emoji: '💧', label: 'Водичка', cat: 'drink', hunger: 6, joy: 1, teeth: 1, potty: -16, minLevel: 1 },
  { id: 'milk', emoji: '🥛', label: 'Молочко', cat: 'drink', hunger: 14, joy: 6, teeth: -1, potty: -12, minLevel: 1 },
  { id: 'tea', emoji: '🍵', label: 'Травяной чай', cat: 'drink', hunger: 6, joy: 6, teeth: 0, potty: -14, minLevel: 3 },
  { id: 'juice', emoji: '🧃', label: 'Сок', cat: 'drink', hunger: 10, joy: 8, teeth: -5, potty: -10, minLevel: 4 },
];
/** Чего питомец не ест с радостью (id из FOODS) */
export const DISLIKES: Record<Species, string[]> = {
  cat: ['broccoli', 'cucumber', 'porridge'],
  dog: ['tea', 'blueberry', 'cucumber'],
  bunny: ['meat', 'chicken', 'fish', 'shrimp', 'sushi', 'bone', 'wet'],
  fox: ['broccoli', 'porridge', 'tea'],
  penguin: ['soup', 'porridge', 'cheese'],
  bear: ['cucumber', 'tea'],
  panda: ['meat', 'chicken', 'fish', 'shrimp', 'sushi', 'cheese', 'wet', 'bone'],
  hamster: ['meat', 'fish', 'shrimp', 'sushi', 'soup', 'tea', 'wet'],
};
/** Меню питомца: его любимое (из SPECIES_META) + общий каталог */
export function foodMenu(sp: Species): Food[] {
  const favs: Food[] = SPECIES_META[sp].treats.map((t, i) => {
    const base = FOODS.find((f) => f.emoji === t.emoji);
    return {
      id: `fav${i}`,
      emoji: t.emoji,
      label: t.label,
      cat: 'fav' as const,
      hunger: t.bonus,
      joy: 14,
      teeth: base?.teeth ?? 0,
      potty: base?.potty ?? -8,
      minLevel: 1,
    };
  });
  const taken = new Set(favs.map((f) => f.emoji));
  return [...favs, ...FOODS.filter((f) => !taken.has(f.emoji))];
}
