'use client';
import { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { HelpCircle, X } from 'lucide-react';
import { Portal, useScrollLock } from '../Portal';

type Anim = 'tap' | 'double' | 'paint' | 'drag' | 'rotate' | 'pinch' | 'send' | 'rec' | 'spin' | 'slide';
type Step = { anim: Anim; icon: string; title: string; text: string };
export type GuidePage = 'home' | 'album' | 'mood' | 'music' | 'draw' | 'cycle' | 'cyclePartner' | 'petStart' | 'pets';

/* Тексты гида. Поменялась функция на вкладке — поправь шаг здесь. */
const GUIDES: Record<GuidePage, { title: string; steps: Step[] }> = {
  home: {
    title: 'Главная',
    steps: [
      { anim: 'double', icon: '💓', title: 'Тык сердечком', text: 'Двойной тап по карточке «мы вместе» или кнопка «Отправить тык ♥». У партнёра на экране вспыхнет неоновое сердце.' },
      { anim: 'tap', icon: '📅', title: 'Ваши даты', text: 'Кнопка «Даты» наверху: укажи, с какого дня вы вместе и когда встреча. Счётчики пойдут сами.' },
      { anim: 'tap', icon: '💌', title: 'Сердечки и сюрприз', text: '«Сердечки» запускают анимацию на твоём экране, ниже можно выбрать какую. «Сюрприз» открывает список историй.' },
      { anim: 'send', icon: '✈️', title: 'Между нами', text: 'Выбери свой город, и появятся расстояние и погода. Нажми на самолётик, чтобы отметить, кто к кому летит.' },
      { anim: 'send', icon: '💌', title: 'Письма', text: '«Написать»: текст, фото из альбома, стикер и песня. Партнёру придёт уведомление.' },
      { anim: 'spin', icon: '🎲', title: 'Пластинка и хотелки', text: 'Переключатель ниже открывает песню дня и список планов. «Рулетка» выберет игру или фильм на вечер.' },
    ],
  },
  album: {
    title: 'Альбом',
    steps: [
      { anim: 'tap', icon: '📸', title: 'Добавить фото', text: 'Кнопка «+ Фото» или пустое окошко на странице. Видео до 50 МБ. Стиль рамки для новых выбирается наверху.' },
      { anim: 'tap', icon: '💬', title: 'Открыть снимок', text: 'Нажми на фото: реакция, личная надпись, голосовая подпись до 15 секунд и общая подпись.' },
      { anim: 'drag', icon: '🖼️', title: 'Расставить', text: 'Нажми «Расставить» и перетаскивай карточки по странице. Потом «Готово».' },
      { anim: 'rotate', icon: '↻', title: 'Размер и поворот', text: 'В режиме расстановки выбери фото: ⤡ меняет размер, ↻ поворачивает.' },
      { anim: 'send', icon: '🎞️', title: 'Фотобудка', text: 'Сними свои 4 кадра, партнёр снимет вторую половину ленты. Готовую можно украсить.' },
    ],
  },
  mood: {
    title: 'Настроение',
    steps: [
      { anim: 'tap', icon: '🫂', title: 'Статус', text: 'Выбери, что у тебя сейчас. Партнёр получит уведомление.' },
      { anim: 'slide', icon: '🔋', title: 'Батарейка', text: 'Потяни ползунок или нажми 20, 50, 80, 100%, чтобы показать свой заряд.' },
      { anim: 'rec', icon: '🎙️', title: 'Голос и камера', text: '«ГС» пишет до 12 секунд. «Камера»: фото или кружок 8 секунд с фильтрами и масками.' },
      { anim: 'send', icon: '💓', title: 'Импульс', text: 'Одна кнопка «Импульс ♥», и партнёр знает, что ты о нём думаешь.' },
      { anim: 'double', icon: '❤️', title: 'Лента чувств', text: 'Отправь эмодзи и пару слов. Двойной тап по сообщению добавит его в твои «Любимые», стрелка отвечает.' },
    ],
  },
  music: {
    title: 'Музыка',
    steps: [
      { anim: 'tap', icon: '➕', title: 'Добавить трек', text: 'Кнопка «Добавить»: ссылка или MP3-файл до 35 МБ.' },
      { anim: 'spin', icon: '💿', title: 'Крутить пластинку', text: 'Нажми на пластинку или «Крутить». Рядом переключение треков и случайный выбор.' },
      { anim: 'tap', icon: '💗', title: 'Оценки и теги', text: 'Ставь от 1 до 5 сердечек и теги. Из оценок собирается ваш «Топ».' },
      { anim: 'send', icon: '🎧', title: 'Эфир и песня дня', text: '«В эфир» покажет партнёру, что ты слушаешь. «Песней дня» закрепит трек на главной.' },
      { anim: 'tap', icon: '🎶', title: 'Плейлисты', text: 'Вкладка «Плейлисты»: своё название, обложка и набор треков.' },
    ],
  },
  draw: {
    title: 'Холст',
    steps: [
      { anim: 'paint', icon: '🎨', title: 'Раскраска по номерам', text: 'Выбери номер цвета и веди пальцем: закрашиваются только его клетки. Рисуете вдвоём.' },
      { anim: 'pinch', icon: '🔍', title: 'Приблизить', text: 'Раздвинь два пальца, чтобы увидеть цифры. Двумя пальцами холст и двигается.' },
      { anim: 'double', icon: '🎯', title: 'Найти клетку', text: 'Нажми ещё раз на выбранный цвет, и холст покажет ближайшую незакрашенную клетку.' },
      { anim: 'tap', icon: '📱', title: 'Картина из фото', text: 'Внизу «Сделать из фото». Режим «Угадайка» прячет название от партнёра.' },
      { anim: 'paint', icon: '✏️', title: 'Каракуля', text: 'Общая синхронизируется сама. Личную отправь кнопкой «Отправить как мою», она появится на главной.' },
      { anim: 'spin', icon: '🏛️', title: 'Музей', text: 'Законченную картину положи в музей. Там таймлапс, сохранение и «Поделиться».' },
    ],
  },
  cycle: {
    title: 'Цикл',
    steps: [
      { anim: 'tap', icon: '🩸', title: 'Начало и конец', text: 'Кнопки «Месячные начались» и «Месячные закончились». По ним строится прогноз.' },
      { anim: 'tap', icon: '📝', title: 'Отметки дня', text: '«Отметить сегодня» или любой прошедший день в календаре: самочувствие, настроение, заметка.' },
      { anim: 'slide', icon: '📅', title: 'Прошлые даты', text: 'Добавь 4–6 прошлых месячных, и прогноз сразу станет точнее.' },
      { anim: 'send', icon: '🤍', title: 'Попросить заботу', text: 'Нажми на просьбу, и партнёр получит уведомление.' },
    ],
  },
  cyclePartner: {
    title: 'Цикл партнёра',
    steps: [
      { anim: 'spin', icon: '🌸', title: 'Фаза сегодня', text: 'Кольцо показывает день цикла, ниже подсказка, как поддержать.' },
      { anim: 'tap', icon: '👀', title: 'Её отметки', text: 'Нажми на день в календаре. Точка или сердечко значит, что там есть запись. Только просмотр.' },
      { anim: 'send', icon: '🍫', title: 'Отправить заботу', text: 'Один тап по кнопке, и ей придёт уведомление.' },
    ],
  },
  petStart: {
    title: 'Питомец',
    steps: [
      { anim: 'tap', icon: '🐾', title: 'Выберите малыша', text: 'Вид, окрас и имя. Питомец общий: один на двоих.' },
      { anim: 'double', icon: '🥚', title: 'Грейте яйцо', text: 'Яйцо созревает час. Каждое касание приближает рождение, вдвоём вдвое быстрее.' },
    ],
  },
  pets: {
    title: 'Питомец',
    steps: [
      { anim: 'tap', icon: '🫶', title: 'Забота', text: '«Погладить», «Покормить», «Спать». Следите за сытостью, счастьем и бодростью.' },
      { anim: 'send', icon: '💞', title: 'Обнимите вдвоём', text: 'Нажмите «Обнять» оба почти одновременно, и будет большой бонус.' },
      { anim: 'spin', icon: '🎮', title: 'Четыре игры', text: '«Поиграть»: поймай игрушку, стаканчики, мемори и ниндзя-вкусняшки.' },
      { anim: 'slide', icon: '🎁', title: 'Задания дня', text: 'Общие на двоих: погладить, покормить, поиграть. Если заботитесь оба, награда больше.' },
      { anim: 'tap', icon: '🎀', title: 'Уровни и внешность', text: 'Растёт привязанность и открываются аксессуары. Имя и внешний вид меняются кнопкой наверху.' },
    ],
  },
};

const loop = (duration: number) => ({ duration, repeat: Infinity, repeatDelay: 0.4 });
const mid = 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2';
const tile = 'grid place-items-center rounded-2xl bg-plum text-4xl shadow-lg ring-1 ring-white/20';

function Finger({ animate, duration, className }: { animate: Record<string, number[]>; duration: number; className: string }) {
  return (
    <motion.span className={'absolute z-10 text-4xl drop-shadow-lg ' + className} animate={animate} transition={loop(duration)}>
      👆
    </motion.span>
  );
}

function Scene({ anim, icon }: { anim: Anim; icon: string }) {
  switch (anim) {
    case 'tap':
    case 'double': {
      const twice = anim === 'double';
      return (
        <>
          <div className={mid}>
            <motion.div
              className={tile + ' h-20 w-28'}
              animate={{ scale: twice ? [1, 0.9, 1, 0.9, 1, 1] : [1, 1, 0.9, 1, 1] }}
              transition={loop(1.6)}
            >
              {icon}
            </motion.div>
          </div>
          {(twice ? [0.25, 0.65] : [0.7]).map((delay) => (
            <div key={delay} className={mid}>
              <motion.div
                className="h-20 w-20 rounded-full border-2 border-coral"
                initial={{ opacity: 0 }}
                animate={{ scale: [0.4, 1.9], opacity: [0.9, 0] }}
                transition={{ duration: 0.8, delay, repeat: Infinity, repeatDelay: 1.2 }}
              />
            </div>
          ))}
          <Finger className="left-[52%] top-[55%]" duration={1.6} animate={{ y: twice ? [14, 0, 14, 0, 14, 14] : [18, 18, 0, 18, 18] }} />
        </>
      );
    }
    case 'paint':
      return (
        <>
          <div className={mid + ' grid grid-cols-6 gap-1'}>
            {Array.from({ length: 18 }, (_, i) => (
              <div key={i} className="relative h-7 w-7 rounded-md bg-white/10">
                <motion.div
                  className="absolute inset-0 rounded-md bg-coral"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: i >= 6 && i < 12 ? [0, 0, 1, 1] : 0 }}
                  transition={{ duration: 2.2, times: [0, 0.1 + (i % 6) * 0.1, 0.15 + (i % 6) * 0.1, 1], repeat: Infinity, repeatDelay: 0.4 }}
                />
              </div>
            ))}
          </div>
          <Finger className="left-[calc(50%-100px)] top-1/2" duration={2.2} animate={{ x: [0, 190, 190] }} />
        </>
      );
    case 'drag':
      return (
        <div className={mid}>
          <motion.div className="relative" animate={{ x: [-70, 60, 60, -70], y: [-20, 15, 15, -20] }} transition={loop(3)}>
            <div className={tile + ' h-24 w-20'}>{icon}</div>
            <span className="absolute -bottom-6 -right-4 text-4xl">👆</span>
          </motion.div>
        </div>
      );
    case 'rotate':
      return (
        <div className={mid}>
          <motion.div className="relative" animate={{ rotate: [0, 18, -14, 0], scale: [1, 1.2, 0.9, 1] }} transition={loop(3)}>
            <div className={tile + ' h-24 w-24'}>🖼️</div>
            <span className="absolute -top-3 left-1/2 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full bg-gold text-ink">↻</span>
            <span className="absolute -bottom-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-coral text-ink">⤡</span>
          </motion.div>
        </div>
      );
    case 'pinch':
      return (
        <>
          <div className={mid}>
            <motion.div className={tile + ' h-20 w-20'} animate={{ scale: [0.8, 1.5, 1.5, 0.8] }} transition={loop(2.8)}>
              {icon}
            </motion.div>
          </div>
          {[-1, 1].map((dir) => (
            <div key={dir} className={mid}>
              <motion.div
                className="h-9 w-9 rounded-full bg-gold/60 ring-2 ring-white"
                animate={{ x: [dir * 15, dir * 75, dir * 75, dir * 15], y: [dir * 10, dir * 55, dir * 55, dir * 10] }}
                transition={loop(2.8)}
              />
            </div>
          ))}
        </>
      );
    case 'send':
      return (
        <>
          {['left-6', 'right-6'].map((side, i) => (
            <div key={side} className={`absolute top-1/2 grid h-28 w-16 -translate-y-1/2 content-center justify-items-center gap-1 rounded-2xl bg-ink ring-2 ring-white/20 ${side}`}>
              <span className="text-3xl">{i ? '🥰' : '🙂'}</span>
              <span className="text-[10px] text-lilac/60">{i ? 'партнёр' : 'ты'}</span>
            </div>
          ))}
          <motion.span
            className="absolute top-1/2 -mt-5 text-4xl"
            animate={{ left: ['18%', '46%', '72%'], y: [0, -40, 0], scale: [0.5, 1.2, 0.7], opacity: [0, 1, 0] }}
            transition={loop(2)}
          >
            {icon}
          </motion.span>
        </>
      );
    case 'rec':
      return (
        <>
          <div className="absolute left-1/2 top-8 -translate-x-1/2">
            <motion.div className={tile + ' h-20 w-20 !rounded-full'} animate={{ boxShadow: ['0 0 0 0 rgba(255,122,147,.7)', '0 0 0 22px rgba(255,122,147,0)'] }} transition={loop(1.2)}>
              {icon}
            </motion.div>
          </div>
          <div className="absolute inset-x-0 bottom-5 flex h-10 items-center justify-center gap-1">
            {Array.from({ length: 15 }, (_, i) => (
              <motion.span key={i} className="h-8 w-1 rounded-full bg-gold" animate={{ scaleY: [0.2, 1, 0.35, 0.8, 0.2] }} transition={{ duration: 1.1, delay: (i % 5) * 0.12, repeat: Infinity }} />
            ))}
          </div>
        </>
      );
    case 'spin':
      return (
        <div className={mid}>
          <motion.div
            className="grid h-32 w-32 place-items-center rounded-full ring-2 ring-white/20"
            style={{ background: 'conic-gradient(#14121b, #3a3350, #14121b, #3a3350, #14121b)' }}
            animate={{ rotate: 360 }}
            transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
          >
            <span className="grid h-16 w-16 place-items-center rounded-full bg-plum text-3xl">{icon}</span>
          </motion.div>
        </div>
      );
    case 'slide':
      return (
        <>
          <span className="absolute left-1/2 top-6 -translate-x-1/2 text-5xl">{icon}</span>
          <div className="absolute inset-x-10 top-[60%] h-3 overflow-hidden rounded-full bg-white/15">
            <motion.div className="h-full rounded-full bg-coral" animate={{ width: ['15%', '85%', '85%', '15%'] }} transition={loop(2.8)} />
          </div>
          <motion.span className="absolute top-[62%] -ml-3 text-4xl" animate={{ left: ['22%', '75%', '75%', '22%'] }} transition={loop(2.8)}>
            👆
          </motion.span>
        </>
      );
  }
}

function Sheet({ page, onClose }: { page: GuidePage; onClose: () => void }) {
  const { title, steps } = GUIDES[page];
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;
  const go = (d: number) => setI((v) => Math.max(0, Math.min(steps.length - 1, v + d)));
  useScrollLock(true);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className="fixed inset-0 z-[95] flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onClick={onClose}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Как это работает: ${title}`}
          className="w-full max-w-md rounded-t-[2rem] bg-[#1d1330] px-4 pt-4 text-lilac ring-1 ring-white/15 sm:rounded-[2rem]"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}
          initial={{ y: 60 }}
          animate={{ y: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <p className="font-hand text-3xl text-coral">{title}</p>
            <button type="button" onClick={onClose} aria-label="Закрыть" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/15">
              <X size={18} />
            </button>
          </div>

          <motion.div
            key={i}
            onTouchStart={(e) => {
              touchX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (dx < -50) go(1);
              else if (dx > 50) go(-1);
            }}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            className="mt-3 touch-pan-y select-none"
          >
            <div aria-hidden className="relative h-48 overflow-hidden rounded-3xl bg-black/30 ring-1 ring-white/10">
              <Scene anim={step.anim} icon={step.icon} />
            </div>
            <div className="min-h-[7.5rem] px-1 pt-3 text-center">
              <p className="text-lg font-bold text-gold">{step.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-lilac/80">{step.text}</p>
            </div>
          </motion.div>

          <div className="mb-3 flex justify-center gap-1.5">
            {steps.map((s, n) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setI(n)}
                aria-label={`Шаг ${n + 1}`}
                className={`h-2 rounded-full transition-all ${n === i ? 'w-6 bg-coral' : 'w-2 bg-white/20'}`}
              />
            ))}
          </div>

          <div className="flex gap-2">
            <button type="button" disabled={i === 0} onClick={() => go(-1)} className="rounded-full px-5 py-3 text-sm ring-1 ring-white/20 disabled:opacity-35">
              Назад
            </button>
            <button type="button" onClick={() => (last ? onClose() : go(1))} className="flex-1 rounded-full bg-coral px-5 py-3 font-semibold text-ink active:scale-95">
              {last ? 'Понятно ♥' : 'Дальше'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </MotionConfig>
  );
}

/** Кнопка «Как это работает». При первом заходе на вкладку гид открывается сам. */
export function PageGuide({ page, inline }: { page: GuidePage; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const seenKey = `us_guide_seen:${page}`;

  useEffect(() => {
    try {
      setOpen(!localStorage.getItem(seenKey));
    } catch {}
  }, [seenKey]);

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(seenKey, '1');
    } catch {}
  };

  const button = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-lilac/60 ring-1 ring-white/10 transition hover:text-gold active:scale-95"
    >
      <HelpCircle size={12} className="text-gold" />
      <span>Как это работает</span>
    </button>
  );

  return (
    <>
      {inline ? button : <div className="-mb-2 flex justify-end">{button}</div>}
      <Portal>
        {/* без анимации закрытия: окно удаляется сразу и не может остаться невидимым слоем поверх страницы */}
        {open && <Sheet key={page} page={page} onClose={close} />}
      </Portal>
    </>
  );
}