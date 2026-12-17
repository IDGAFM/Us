import { Flower2, Gamepad2, Home, Image as Img, Music, Paintbrush, PawPrint, Smile, type LucideIcon } from 'lucide-react';
import type { Tab } from './types';

/** Всё, что нужно знать о разделе: иконка, подписи и цвет плитки в меню «Ещё». */
export const TAB_META: Record<Tab, { Icon: LucideIcon; nav: string; title: string; desc: string; accent: string }> = {
  home: { Icon: Home, nav: 'Мы', title: 'Главная', desc: 'Счётчик, письма и настроение', accent: 'text-coral bg-coral/15' },
  album: { Icon: Img, nav: 'Альбом', title: 'Альбом', desc: 'Фото, видео и ленты', accent: 'text-sky-300 bg-sky-400/15' },
  music: { Icon: Music, nav: 'Музыка', title: 'Музыка', desc: 'Наш плейлист и трек дня', accent: 'text-violet-300 bg-violet-400/15' },
  mood: { Icon: Smile, nav: 'Чувства', title: 'Чувства', desc: 'Настроение и заметки', accent: 'text-amber-300 bg-amber-400/15' },
  cycle: { Icon: Flower2, nav: 'Цикл', title: 'Цикл', desc: 'Календарь, фазы и забота', accent: 'text-coral bg-coral/15' },
  draw: { Icon: Paintbrush, nav: 'Холст', title: 'Холст', desc: 'Рисуем вдвоём и пиксель-арт', accent: 'text-gold bg-gold/15' },
  pet: { Icon: PawPrint, nav: 'Питомец', title: 'Питомец', desc: 'Наш общий малыш', accent: 'text-emerald-300 bg-emerald-400/15' },
  game: { Icon: Gamepad2, nav: 'История', title: 'История', desc: 'Наша игра в пикселях', accent: 'text-sky-300 bg-sky-400/15' },
};
