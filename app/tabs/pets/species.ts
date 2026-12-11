import { type CoatId, type CoatPalette, type Species } from './types';

export const SPECIES_META: Record<
  Species,
  {
    label: string;
    emoji: string;
    defaultName: string;
    toy: string;
    treats: { emoji: string; label: string; bonus: number }[];
  }
> = {
  cat: {
    label: 'Котёнок',
    emoji: '🐱',
    defaultName: 'Моти',
    toy: '🧶',
    treats: [
      { emoji: '🐟', label: 'Рыбка', bonus: 28 },
      { emoji: '🍤', label: 'Креветка', bonus: 34 },
      { emoji: '🥛', label: 'Молочко', bonus: 22 },
    ],
  },
  dog: {
    label: 'Корги',
    emoji: '🐶',
    defaultName: 'Коржик',
    toy: '🎾',
    treats: [
      { emoji: '🦴', label: 'Косточка', bonus: 28 },
      { emoji: '🥩', label: 'Мяско', bonus: 35 },
      { emoji: '🧀', label: 'Сырок', bonus: 22 },
    ],
  },
  bunny: {
    label: 'Кролик',
    emoji: '🐰',
    defaultName: 'Пушок',
    toy: '🦋',
    treats: [
      { emoji: '🥕', label: 'Морковка', bonus: 28 },
      { emoji: '🍓', label: 'Клубничка', bonus: 34 },
      { emoji: '🥬', label: 'Листик', bonus: 22 },
    ],
  },
  fox: {
    label: 'Лисёнок',
    emoji: '🦊',
    defaultName: 'Рыжик',
    toy: '🍃',
    treats: [
      { emoji: '🫐', label: 'Черника', bonus: 26 },
      { emoji: '🍗', label: 'Курочка', bonus: 35 },
      { emoji: '🍯', label: 'Медок', bonus: 24 },
    ],
  },
  penguin: {
    label: 'Пингвин',
    emoji: '🐧',
    defaultName: 'Пингви',
    toy: '❄️',
    treats: [
      { emoji: '🐟', label: 'Рыбка', bonus: 28 },
      { emoji: '🦐', label: 'Креветка', bonus: 34 },
      { emoji: '🦑', label: 'Кальмарчик', bonus: 24 },
    ],
  },
  bear: {
    label: 'Мишка',
    emoji: '🐻',
    defaultName: 'Бублик',
    toy: '🎈',
    treats: [
      { emoji: '🍯', label: 'Медок', bonus: 30 },
      { emoji: '🫐', label: 'Ягодки', bonus: 26 },
      { emoji: '🐟', label: 'Рыбка', bonus: 34 },
    ],
  },
  panda: {
    label: 'Панда',
    emoji: '🐼',
    defaultName: 'Бао',
    toy: '🎋',
    treats: [
      { emoji: '🎋', label: 'Бамбук', bonus: 28 },
      { emoji: '🥟', label: 'Пельмешек', bonus: 35 },
      { emoji: '🍎', label: 'Яблочко', bonus: 22 },
    ],
  },
  hamster: {
    label: 'Хомяк',
    emoji: '🐹',
    defaultName: 'Пончик',
    toy: '🌻',
    treats: [
      { emoji: '🌻', label: 'Семечки', bonus: 26 },
      { emoji: '🥜', label: 'Орешек', bonus: 32 },
      { emoji: '🌽', label: 'Кукурузка', bonus: 24 },
    ],
  },
};

export const COATS: Record<CoatId, CoatPalette> = {
  cream: {
    id: 'cream',
    label: 'Пломбир',
    swatch: '#F6E6D0',
    mainTop: '#FFF7EB',
    mainBottom: '#E6CEB0',
    earOuter: '#DEC19F',
    earInner: '#F9A8B8',
    belly: '#FFFDF9',
    accent: '#C9A782',
  },
  ginger: {
    id: 'ginger',
    label: 'Персик',
    swatch: '#F4A261',
    mainTop: '#FFB978',
    mainBottom: '#D97B38',
    earOuter: '#C96A28',
    earInner: '#F7A1B2',
    belly: '#FFF1DF',
    accent: '#9E4716',
  },
  choco: {
    id: 'choco',
    label: 'Какао',
    swatch: '#8D6346',
    mainTop: '#A67958',
    mainBottom: '#6B472E',
    earOuter: '#593923',
    earInner: '#E895A7',
    belly: '#EFE0D1',
    accent: '#422817',
  },
  gray: {
    id: 'gray',
    label: 'Дымка',
    swatch: '#9BA3B5',
    mainTop: '#BCC3D4',
    mainBottom: '#7E879C',
    earOuter: '#6B748A',
    earInner: '#F59EB2',
    belly: '#F2F5FA',
    accent: '#535B70',
  },
};
