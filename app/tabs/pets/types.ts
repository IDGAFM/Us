export type Species = 'cat' | 'dog' | 'bunny' | 'fox' | 'penguin' | 'bear' | 'panda' | 'hamster';
export type CoatId = 'cream' | 'ginger' | 'choco' | 'gray';
export type AccessoryId =
  | 'none' | 'bell' | 'bow' | 'scarf' | 'glasses' | 'crown' | 'shades' | 'flower'
  | 'cap' | 'chef' | 'beanie' | 'straw' | 'wizard' | 'party';
export type OutfitId =
  | 'none' | 'tee' | 'pajamas' | 'hoodie' | 'dress' | 'sweater' | 'overalls'
  | 'cape' | 'raincoat' | 'sailor' | 'ring' | 'puffer' | 'tux';
export type WalkId = 'park' | 'beach' | 'forest' | 'city' | 'winter' | 'fair';
export type RoomId = 'living' | 'kitchen' | 'bath' | 'bedroom' | 'outdoor';

export interface PetLog {
  id: string;
  by: string;
  text: string;
  at: number;
}

export interface PetState {
  name: string;
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  hunger: number; // 0..100
  happiness: number; // 0..100
  energy: number; // 0..100
  hygiene: number; // чистота шёрстки 0..100
  potty: number; // 100 = в туалет не хочет, 0 = срочно
  teeth: number; // здоровье зубов 0..100
  mess: number; // сколько «сюрпризов» ждёт уборки
  outfit: OutfitId;
  found: string[]; // найденные на прогулках вещи
  visited: WalkId[]; // где уже гуляли
  xp: number;
  sleeping: boolean;
  updatedAt: number;
  createdAt: number;
  /** когда вылупится из яйца; нет поля — старый питомец, уже взрослый */
  hatchAt?: number;
  logs: PetLog[];
  counts: PetCounts; // сколько раз что делали (для наград)
  dq: DailyQuests; // задания дня, общие на двоих
  streak: number; // дней подряд, когда задания закрыты
  lastFullDay: string;
  best: number; // рекорд пары в мини-игре
  ach: string[]; // открытые награды
  /** утренние/вечерние дела: mb/mt/eb/et → дата, когда сделано (умывание/зубки) */
  rt?: Record<string, string>;
}

export interface PetCounts {
  pet: number;
  feed: number;
  play: number;
  sleep: number;
  duo: number; // сколько раз заботились вместе
  bath: number;
  teeth: number;
  potty: number;
  clean: number;
  walk: number;
}

export interface DailyQuests {
  day: string;
  pet: number;
  feed: number;
  play: number;
  care: number; // купание / зубки / туалет
  walk: number;
  by: string[]; // кто сегодня заботился
  done: boolean;
}

export type Act = (p: PetState) => PetState;
export type CareKind = 'pet' | 'feed' | 'play' | 'sleep' | 'hug' | 'bath' | 'teeth' | 'potty' | 'clean' | 'walk';
export interface Treat {
  emoji: string;
  label: string;
  bonus: number;
  joy?: number;
  teeth?: number;
  potty?: number;
  fav?: boolean;
}
export interface CareOpts {
  treat?: Treat;
  score?: number;
  duo?: boolean;
  sleep?: boolean;
  walk?: WalkId;
  found?: string;
  pottied?: boolean;
  puddle?: boolean;
}

/** Живой сигнал партнёру (broadcast, в БД не пишется) */
export interface Signal {
  by: string;
  kind: 'pet' | 'feed' | 'hug' | 'play' | 'walk';
  emoji?: string;
  loc?: WalkId;
  x?: number;
}

export interface CoatPalette {
  id: CoatId;
  label: string;
  swatch: string;
  mainTop: string;
  mainBottom: string;
  earOuter: string;
  earInner: string;
  belly: string;
  accent: string;
}
