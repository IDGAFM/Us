// «Сюрприз»: сценарии из «актов». Тексты меняй как хочешь, всё остальное (фон, музыка, фото) подтягивается из приложения.
//
// Акты (из твоих старых страничек):
//   taps       — «Нажимай где угодно»: каждое касание показывает следующую фразу, из-под пальца вылетают сердечки
//   heart      — сердце из частиц и крупная надпись
//   envelopes  — конверты: открываешь, строки письма сменяются, вокруг всплывают фото из альбома
//   ask        — «признание» с убегающей кнопкой «нет»
// Сценарий = набор актов + тема + музыка + эффект на финале.
//   coupons    — купоны: «билетики» или стираемые карточки; использованный купон приходит партнёру уведомлением
//
// У каждого акта есть несколько вариантов подачи (variant). Не указал variant — выбирается случайный,
// причём не тот, что был в прошлый раз. Хочешь закрепить — пиши variant: 'chat' и т.п.

export type FxKind =
  | 'rain' | 'balloons' | 'petals' | 'fireflies' | 'aurora' | 'lanterns' | 'butterflies'
  | 'heartbeat' | 'constellation' | 'meteors' | 'bubbles' | 'stars' | 'confetti' | 'fireworks';
export type ThemeId = 'rose' | 'night' | 'sunrise' | 'neon' | 'gold';

export interface ThemeDef {
  id: ThemeId;
  label: string;
  bg: string; // CSS background
  accent: string;
  accent2: string;
  hearts: string[]; // цвета частиц сердца
  stars?: boolean; // мерцающие звёзды на фоне
  video?: boolean; // фоновое видео assets/vid.mp4
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  rose: {
    id: 'rose',
    label: 'Роза',
    bg: 'radial-gradient(120% 100% at 50% 0%, #4A285B 0%, #1d1330 70%)',
    accent: '#FF7A93',
    accent2: '#FFD58A',
    hearts: ['#FF7A93', '#FFB3C7', '#FFD58A'],
    video: true,
  },
  night: {
    id: 'night',
    label: 'Ночь',
    bg: 'linear-gradient(180deg, #070516 0%, #17103a 55%, #2a1a5e 100%)',
    accent: '#B8A4FF',
    accent2: '#8EC5FF',
    hearts: ['#B8A4FF', '#8EC5FF', '#EADCFF'],
    stars: true,
  },
  sunrise: {
    id: 'sunrise',
    label: 'Рассвет',
    bg: 'linear-gradient(180deg, #3a1f55 0%, #b2456e 55%, #ff9f7a 100%)',
    accent: '#FFD58A',
    accent2: '#FFB3C7',
    hearts: ['#FFD58A', '#FFB3C7', '#FFFFFF'],
  },
  neon: {
    id: 'neon',
    label: 'Неон',
    bg: 'radial-gradient(100% 80% at 50% 100%, #3a0a4a 0%, #0a0714 70%)',
    accent: '#FF4FD8',
    accent2: '#4FF3FF',
    hearts: ['#FF4FD8', '#4FF3FF', '#B8A4FF'],
    stars: true,
  },
  gold: {
    id: 'gold',
    label: 'Золото',
    bg: 'radial-gradient(120% 100% at 50% 0%, #5a3d12 0%, #170f05 75%)',
    accent: '#FFD58A',
    accent2: '#FF9F7A',
    hearts: ['#FFD58A', '#FFF1C9', '#FF9F7A'],
  },
};

export type TapsVariant = 'hearts' | 'chat' | 'ripple' | 'hold';
export type HeartVariant = 'particles' | 'draw' | 'words';
export type EnvelopesVariant = 'envelope' | 'gift' | 'flip';
export type CouponsVariant = 'tickets' | 'scratch';

export interface Coupon {
  id: string; // уникален: по нему помним, что купон уже использован
  emoji: string;
  title: string;
  desc: string;
}

export type Act =
  | { type: 'taps'; messages: string[]; button: string; variant?: TapsVariant }
  | { type: 'heart'; text: string; sub?: string; button?: string; variant?: HeartVariant }
  | { type: 'envelopes'; cards: { label: string; lines: string[] }[]; button?: string; variant?: EnvelopesVariant }
  | { type: 'coupons'; title: string; sub?: string; coupons: Coupon[]; button?: string; variant?: CouponsVariant }
  | { type: 'ask'; title: string; sub: string; yes: string; no: string; replyTitle: string; reply: string[] };

export interface Scenario {
  id: string;
  emoji: string;
  label: string;
  desc: string; // подпись в выборе
  theme: ThemeId;
  song: string; // название трека из плейлиста ('' — музыку не трогаем)
  fx: FxKind; // что сыплется на финале
  ambient: FxKind; // тихая анимация на фоне всего сюрприза
  acts: Act[];
}

const ASK_LOVE: Act = {
  type: 'ask',
  title: 'У меня есть кое-что, что я хочу сказать.\nСолнышко Я тебя люблю',
  sub: 'I love you in every universe.)',
  yes: 'Love you tooo',
  no: 'nah',
  replyTitle: 'И я тебя очень сильно люблю, солнышко моё',
  reply: [
    "You're my little princess, I hope you enjoyed it",
    'I know that we are not nearby and it is quite difficult to cope with the distance, but I am sure that we will all pass',
    'We have each other and I think the rest is not important, we will handle everything',
    'I love you <3',
  ],
};

// Финал «Полного шоу». Отдельный от ASK_LOVE (он остаётся в «Признании»), чтобы тексты не повторялись.
const ASK_FINALE: Act = {
  type: 'ask',
  title: 'Это ещё не всё.\nГлавное слово — всего одно',
  sub: 'Угадаешь, какое?',
  yes: 'Люблю',
  no: 'не угадала',
  replyTitle: 'Верно. Одно слово, а внутри всё',
  reply: ['Я собирал это шоу по кусочкам, чтобы ты улыбнулась.', 'Если улыбнулась, значит, получилось ✨', 'Люблю тебя, солнышко 💗'],
};

const CP = {
  hug: { id: 'hug', emoji: '🤗', title: 'Обнимашки по запросу', desc: 'Действует 24/7. Лично — крепче' },
  ice: { id: 'ice', emoji: '🍦', title: 'Мороженое за мной', desc: 'Любой вкус, любой размер' },
  movie: { id: 'movie', emoji: '🎬', title: 'Вечер кино', desc: 'Фильм выбираешь ты. Без споров' },
  right: { id: 'right', emoji: '👑', title: 'Ты права', desc: 'Выигрыш в одном споре. Без доказательств' },
  call: { id: 'call', emoji: '📞', title: 'Брошу всё и отвечу', desc: 'Один звонок в любое время суток' },
  massage: { id: 'massage', emoji: '💆', title: 'Массаж плеч', desc: '15 минут. Можно просить добавки' },
  breakfast: { id: 'breakfast', emoji: '🍳', title: 'Завтрак в постель', desc: 'Кофе и что-нибудь вкусное' },
  wish: { id: 'wish', emoji: '🪄', title: 'Любое желание', desc: 'В рамках разумного. Ну, почти' },
} satisfies Record<string, Coupon>;

const COUPONS_SHOW: Act = {
  type: 'coupons',
  title: 'Тебе подарок',
  sub: 'Купоны, которые можно использовать',
  button: 'К главному',
  coupons: [CP.hug, CP.ice, CP.wish],
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'show',
    emoji: '✨',
    label: 'Полное шоу',
    desc: 'Нажималка → сердце → конверты → купоны → признание',
    theme: 'rose',
    song: 'Men Seni Suyemin',
    fx: 'fireworks',
    ambient: 'petals',
    acts: [
      {
        type: 'taps',
        button: 'Да, готова 💝',
        messages: [
          'Нажимай где угодно',
          'Эй, ты ❤️',
          'Я хочу тебе кое-что показать',
          'Не останавливайся',
          'Ещё чуть-чуть',
          'Обещаю, оно того стоит',
          'Почти готово…',
          'Смотри внимательно',
          'Дальше будет самое главное',
          'Готова?',
        ],
      },
      { type: 'heart', text: 'Я тебя люблю', sub: 'в каждой вселенной', button: 'Дальше' },
      {
        type: 'envelopes',
        button: 'К главному',
        cards: [
          { label: 'Первое', lines: ['Ты — моё всё ❤️', 'Мы вместе, пусть даже на расстоянии 💕'] },
          { label: 'Второе', lines: ['Моё сердце принадлежит только тебе 💖', 'Ты — самое лучшее, что у меня есть'] },
          { label: 'Третье', lines: ['Я так сильно тебя люблю ❤️', 'Ты моё солнышко ☀️', 'Всегда в моём сердце 💗'] },
          { label: 'Последнее', lines: ['Спасибо, что ты есть', 'Я тебя люблю, солнышко 💗'] },
        ],
      },
      COUPONS_SHOW,
      ASK_FINALE,
    ],
  },
  {
    id: 'love',
    emoji: '💗',
    label: 'Признание',
    desc: 'Классика: убегающая кнопка «нет»',
    theme: 'rose',
    song: 'Men Seni Suyemin',
    fx: 'balloons',
    ambient: 'butterflies',
    acts: [ASK_LOVE],
  },
  {
    id: 'tap',
    emoji: '👆',
    label: 'Нажималка',
    desc: 'Жми по экрану, пока не дойдёшь до конца',
    theme: 'neon',
    song: '',
    fx: 'confetti',
    ambient: 'meteors',
    acts: [
      {
        type: 'taps',
        button: 'Что там?',
        messages: [
          'Нажимай где угодно',
          'Попробуй нажать',
          'Нажми ещё раз',
          'Давай, не сдавайся',
          'Обещаю, это последний раз',
          'Серьёзно',
          'Это…',
          'Последний',
          'Хмм',
          'А ведь…',
          'Я просто хотел сказать',
          'Я люблю тебя ❤️',
        ],
      },
      {
        type: 'ask',
        title: 'Ты молодец, что дошла.\nЯ тебя люблю',
        sub: 'Это был самый долгий способ сказать это)',
        yes: 'И я тебя',
        no: 'не дошла',
        replyTitle: 'Ты лучшая, знаешь?',
        reply: ['Спасибо, что ты такая терпеливая.', 'Теперь иди сюда, обниму через экран.', 'Люблю тебя ❤️'],
      },
    ],
  },
  {
    id: 'heart',
    emoji: '🫶',
    label: 'Сердце',
    desc: 'Большое сердце из частиц и тёплая надпись',
    theme: 'rose',
    song: '',
    fx: 'constellation',
    ambient: 'fireflies',
    acts: [{ type: 'heart', text: 'Ты моё сердце', sub: 'просто чтобы ты знала', button: 'Закрыть' }],
  },
  {
    id: 'diagnosis',
    emoji: '🩺',
    label: 'Диагноз',
    desc: 'Срочное медицинское заключение. Без паники',
    theme: 'neon',
    song: '',
    fx: 'bubbles',
    ambient: 'bubbles',
    acts: [
      {
        type: 'taps',
        button: 'Узнать диагноз',
        variant: 'chat',
        messages: [
          'Нажимай: идёт обследование',
          'Измеряем температуру…',
          'Пульс учащённый. Подозрительно',
          'Давление: при мысли о тебе зашкаливает',
          'Улыбка не проходит уже сто лет',
          'Симптомы: скучаю, думаю, улыбаюсь в телефон',
          'Результаты анализов готовы',
          'Врач в шоке',
        ],
      },
      {
        type: 'ask',
        title: 'Диагноз: хроническая влюблённость.\nПациент — я',
        sub: 'Лечению не подлежит. Назначены объятия 3 раза в день',
        yes: 'Согласна лечить',
        no: 'не буду лечить',
        replyTitle: 'Рецепт выписан',
        reply: ['Принимать: поцелуи, объятия, мороженое.', 'Побочные эффекты: бабочки в животе и вечная улыбка.', 'Курс лечения: всю жизнь 💗'],
      },
    ],
  },
  {
    id: 'miss',
    emoji: '🥺',
    label: 'Скучаю',
    desc: 'Тихо и честно: расстояние, фото и конверт',
    theme: 'night',
    song: '',
    fx: 'meteors',
    ambient: 'constellation',
    acts: [
      { type: 'heart', text: 'Я скучаю', sub: 'расстояние — это просто цифры', button: 'Дальше' },
      {
        type: 'envelopes',
        button: 'Дальше',
        cards: [
          { label: 'Правда', lines: ['Каждый раз, когда грустно, я считаю дни до встречи', 'Скоро я тебя крепко обниму'] },
          { label: 'Обещание', lines: ['Мы всё наверстаем', 'А пока ты со мной в каждой мысли 💗'] },
        ],
      },
      {
        type: 'ask',
        title: 'Просто хочу, чтобы ты знала:\nя рядом',
        sub: 'Даже когда на экране',
        yes: 'И я скучаю',
        no: 'не очень',
        replyTitle: 'Иди сюда, обниму через экран',
        reply: ['Мы справимся с любым расстоянием.', 'Люблю тебя, солнышко 💗'],
      },
    ],
  },
  {
    id: 'night',
    emoji: '🌙',
    label: 'Спокойной ночи',
    desc: 'Звёздное небо и колыбельная из фраз',
    theme: 'night',
    song: '',
    fx: 'stars',
    ambient: 'aurora',
    acts: [
      {
        type: 'taps',
        button: 'Спокойной ночи',
        messages: [
          'Нажми, чтобы выключить свет',
          'Сегодня ты большая молодец',
          'Что бы ни случилось',
          'Закрывай глазки',
          'Я рядом, даже если на экране',
          'Пусть приснится что-нибудь тёплое',
          'Желательно я 🙈',
        ],
      },
      {
        type: 'ask',
        title: 'Спокойной ночи,\nсолнышко',
        sub: 'Завтра я снова напишу тебе первым',
        yes: 'Сладких снов',
        no: 'ещё не сплю',
        replyTitle: 'Сладких снов, моя хорошая',
        reply: ['Спасибо тебе за этот день.', 'Люблю тебя ❤️'],
      },
    ],
  },
  {
    id: 'morning',
    emoji: '☕',
    label: 'Доброе утро',
    desc: 'Рассвет, пара фраз и улыбка на весь день',
    theme: 'sunrise',
    song: '',
    fx: 'confetti',
    ambient: 'balloons',
    acts: [
      {
        type: 'taps',
        button: 'Доброе утро!',
        variant: 'ripple',
        messages: ['Просыпайся, соня', 'Потянись', 'Выпей кофе ☕', 'Сегодня будет хороший день', 'Я это точно знаю', 'Улыбнись, это приказ 😌'],
      },
      {
        type: 'ask',
        title: 'Доброе утро,\nпринцесса',
        sub: 'Хорошего тебе дня',
        yes: 'Доброе утро!',
        no: 'ещё пять минуточек',
        replyTitle: 'Хорошего дня, любимая',
        reply: ['Если станет тяжело, вспомни, что я тобой горжусь.', 'Вечером расскажешь, как всё прошло 💗'],
      },
    ],
  },
  {
    id: 'envelopes',
    emoji: '💌',
    label: 'Конверты',
    desc: 'Четыре причины, по которым ты — ты',
    theme: 'rose',
    song: '',
    fx: 'petals',
    ambient: 'lanterns',
    acts: [
      {
        type: 'envelopes',
        button: 'Закрыть',
        cards: [
          { label: 'Причина 1', lines: ['Ты умеешь смеяться так, что мне тоже весело'] },
          { label: 'Причина 2', lines: ['Рядом с тобой даже обычный день становится особенным ✨'] },
          { label: 'Причина 3', lines: ['Ты красивая, и дело не только во внешности'] },
          { label: 'Причина 4', lines: ['Я выбираю тебя каждый день, солнышко ❤️'] },
        ],
      },
    ],
  },
  {
    id: 'coupons',
    emoji: '🎟️',
    label: 'Купоны',
    desc: 'Билетики или стираемые карточки: «использовать» → мне придёт уведомление',
    theme: 'gold',
    song: '',
    fx: 'confetti',
    ambient: 'fireflies',
    acts: [
      {
        type: 'coupons',
        title: 'Купоны для тебя',
        sub: 'Каждый можно использовать один раз',
        button: 'Закрыть',
        coupons: [CP.hug, CP.ice, CP.movie, CP.massage, CP.breakfast, CP.call, CP.right, CP.wish],
      },
    ],
  },
  {
    id: 'hug',
    emoji: '🫂',
    label: 'Обнимашки',
    desc: 'Закрой глаза: обнимаю тебя через экран',
    theme: 'gold',
    song: '',
    fx: 'heartbeat',
    ambient: 'heartbeat',
    acts: [
      {
        type: 'taps',
        button: 'Обнять в ответ',
        variant: 'hold',
        messages: [
          'Закрой глаза',
          'Сделай вдох',
          'Представь, что я рядом',
          'Вот я подхожу',
          'Обнимаю крепко-крепко',
          'Слышишь, как стучит сердце?',
          'Это оно для тебя',
          'Не отпущу ещё минутку',
        ],
      },
      {
        type: 'ask',
        title: 'Обнимашки доставлены',
        sub: 'Срок хранения: до нашей встречи',
        yes: 'Принято',
        no: 'мало',
        replyTitle: 'Тогда держи ещё',
        reply: ['Крепкие объятия, сто штук.', 'Остальные отдам лично 🤍'],
      },
    ],
  },
  {
    id: 'meet',
    emoji: '🚉',
    label: 'До встречи',
    desc: 'Планы на первый день, когда мы наконец рядом',
    theme: 'neon',
    song: '',
    fx: 'fireworks',
    ambient: 'aurora',
    acts: [
      { type: 'heart', text: 'Скоро увидимся', sub: 'я уже считаю часы', button: 'Дальше' },
      {
        type: 'envelopes',
        button: 'Дальше',
        cards: [
          { label: 'Сначала', lines: ['Я тебя обниму так, что забудешь про все километры'] },
          { label: 'Потом', lines: ['Кофе, прогулка и тысяча историй, которые не влезли в переписку'] },
          { label: 'Вечером', lines: ['Фильм, плед и ты рядом. Больше мне ничего не надо 🌙'] },
        ],
      },
      {
        type: 'coupons',
        title: 'Купоны на первый день',
        sub: 'Действуют с момента встречи',
        button: 'Дальше',
        variant: 'scratch',
        coupons: [CP.hug, CP.ice, CP.movie],
      },
      {
        type: 'ask',
        title: 'Ты же поедешь со мной\nза мороженым?',
        sub: 'Это не вопрос, а план',
        yes: 'Поеду',
        no: 'подумаю',
        replyTitle: 'Я так и знал',
        reply: ['Тогда я уже встречаю тебя.', 'Люблю, жду, скоро 💗'],
      },
    ],
  },
];

export const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));
export const randomScenario = () => SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];

/* ───── «чтобы не повторялось»: помним последние запуски ───── */

const HISTORY_KEY = 'us_surprise_history';

export function surpriseHistory(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberSurprise(id: string) {
  try {
    const next = [id, ...surpriseHistory().filter((x) => x !== id)].slice(0, 6);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* приватный режим: просто не запоминаем */
  }
}

/** Случайный сценарий, которого не было в последних запусках (пока есть из чего выбирать). */
export function randomFreshScenario(): Scenario {
  const seen = surpriseHistory();
  for (let keep = Math.min(seen.length, SCENARIOS.length - 1); keep >= 0; keep--) {
    const banned = new Set(seen.slice(0, keep));
    const pool = SCENARIOS.filter((s) => !banned.has(s.id));
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return randomScenario();
}

/* ───── передача выбора с главной в Surprise без правок родителя ───── */

export interface SurpriseOptions {
  id: string;
  /** кто запускает: нужен, чтобы партнёру приходило «купон использован» */
  me?: string;
  /** undefined — музыка по сценарию, 'none' — без музыки, иначе id трека из приложения */
  trackId?: string;
  /** показывать фото из альбома */
  photos: boolean;
}

/* ───── варианты актов: случайно, но не тот же, что в прошлый раз ───── */

const VARIANTS: Record<string, string[]> = {
  taps: ['hearts', 'chat', 'ripple', 'hold'],
  heart: ['particles', 'draw', 'words'],
  envelopes: ['envelope', 'gift', 'flip'],
  coupons: ['tickets', 'scratch'],
};
const VAR_KEY = 'us_variant_history';

function readVarHist(): Record<string, string> {
  try {
    const o = JSON.parse(localStorage.getItem(VAR_KEY) || '{}');
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
}

function resolveActs(acts: Act[]): Act[] {
  const hist = readVarHist();
  const used = new Set<string>(); // внутри одного сценария тоже не повторяем
  const out = acts.map((a) => {
    const list = VARIANTS[a.type];
    if (!list) return a;
    let v = (a as { variant?: string }).variant;
    if (!v) {
      let pool = list.filter((x) => x !== hist[a.type] && !used.has(a.type + x));
      if (!pool.length) pool = list;
      v = pool[Math.floor(Math.random() * pool.length)];
    }
    used.add(a.type + v);
    hist[a.type] = v;
    return { ...a, variant: v } as Act;
  });
  try {
    localStorage.setItem(VAR_KEY, JSON.stringify(hist));
  } catch {
    /* ок */
  }
  return out;
}

/* ───── купоны: помним, что использовано ───── */

const COUPON_KEY = 'us_coupons_used';
export function couponUsed(id: string): boolean {
  try {
    const a = JSON.parse(localStorage.getItem(COUPON_KEY) || '[]');
    return Array.isArray(a) && a.includes(id);
  } catch {
    return false;
  }
}
export function markCoupon(id: string) {
  try {
    const a = JSON.parse(localStorage.getItem(COUPON_KEY) || '[]');
    const list: string[] = Array.isArray(a) ? a : [];
    if (!list.includes(id)) localStorage.setItem(COUPON_KEY, JSON.stringify([...list, id]));
  } catch {
    /* ок */
  }
}

let pending: (SurpriseOptions & { acts: Act[] }) | null = null;
export const setPendingSurprise = (o: SurpriseOptions) => {
  const sc = SCENARIO_BY_ID.get(o.id) || SCENARIOS[0];
  pending = { ...o, acts: resolveActs(sc.acts) }; // варианты выбираем один раз на запуск
};
/** Не сбрасывается при чтении (чтобы работал StrictMode); каждый запуск идёт через setPendingSurprise. */
export function currentSurprise(): { scenario: Scenario; trackId?: string; photos: boolean; me?: string } {
  const s = (pending && SCENARIO_BY_ID.get(pending.id)) || SCENARIOS[0];
  const scenario = pending && pending.id === s.id ? { ...s, acts: pending.acts } : s;
  return { scenario, trackId: pending?.trackId, photos: pending?.photos ?? true, me: pending?.me };
}

/* ───── подкаты (кнопка «💘 Подкат» в акте признания) ───── */

export const PICKUPS: string[] = [
  'Ты случайно не Wi-Fi? Потому что рядом с тобой я чувствую сильную связь.',
  'Я бы предложил тебе кофе, но ты и так моя любимая бодрость.',
  'Если бы ты была песней, я бы поставил тебя на повтор.',
  'У тебя есть карта? А то я потерялся в твоих глазах.',
  'Ты не устала? Ты весь день у меня в голове бегала.',
  'Я не фокусник, но когда я с тобой, все остальные исчезают.',
  'Ты точно не из пекарни? Ты слишком сладкая.',
  'Есть два варианта: ты моя, или я твой. Выбирай любой, оба мне подходят.',
  'Скажи, а у тебя в телефоне есть место для ещё одного «люблю»?',
  'Я бы позвонил тебе, но боюсь, не смогу положить трубку.',
  'Ты как мой пароль: сложно угадать, но я никогда тебя не забуду.',
  'Если бы любовь была лагом, я бы с радостью лагал с тобой вечно.',
  'Ты случайно не звезда? Потому что от тебя светло даже на расстоянии.',
  'Давай поссоримся? Просто чтобы потом помириться и обняться.',
  'Я не тороплюсь. Я просто хочу провести с тобой всю жизнь.',
  'В моей жизни был баг, пока не появилась ты. Теперь всё работает.',
  'Ты моё любимое уведомление, которое я никогда не отключу.',
  'Моё сердце как телефон: батарея садится, если тебя нет рядом.',
  'Мне кажется, ты украла моё сердце. Верни… нет, оставь себе.',
  'Если ты скажешь, что я тебе нравлюсь, я вылечу к тебе первым же рейсом.',
];

export const randomPickup = () => PICKUPS[Math.floor(Math.random() * PICKUPS.length)];