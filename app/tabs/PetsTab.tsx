'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  HeartHandshake,
  Moon,
  PawPrint,
  Settings2,
  Sparkles,
  Sun,
  Trophy,
  Utensils,
  X,
} from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from '../../lib/supabase';
import { esc, notifyPartner } from '../../lib/notify';
import { roomSocket, useNow } from '../shared/hooks';
import { card } from '../shared/ui';
import { Portal, useScrollLock } from '../Portal';
import { PageGuide } from './PageGuide';

interface Props {
  me: string;
  cfg: Record<string, string>;
  reload: () => Promise<unknown>;
  /** Играет плеер/радио (pl.playing из usePlayer) — питомец надевает наушники и пританцовывает. */
  music?: boolean;
  /** Есть непрочитанное письмо от половинки — питомец встречает с конвертом. */
  unreadLetter?: boolean;
  /** Открыть письма (по тапу на конверт). */
  onOpenLetters?: () => void;
}

import { CutePetAvatar, PetEgg } from './pets/Avatar';
import { BathGame, TeethGame, WalkGame } from './pets/CareGames';
import { CupsGame, type GameKind, GAMES, MemoryGame, RainGame } from './pets/MiniGames';
import { FoodPanel, StatPill, WalkPicker, WardrobePanel } from './pets/Panels';
import { CardsAlbum, FridgePanel, Headphones, MusicNotes, PostcardView, PostmanLetter } from './pets/ExtrasUI';
import {
  addCard,
  addNote,
  liveNotes,
  parseCards,
  parseNotes,
  type PetCard,
  readSeen,
  removeNote,
  rollCard,
  useDreamItems,
  useExtraCfg,
  useLivingFrame,
  usePetWeather,
  WX_EMOJI,
  writeSeen,
} from './pets/petExtras';
import { RoomScene } from './pets/RoomScenes';
import { PET_KEYS, parseSlots } from './pets/slots';
import { Playroom, type Mood, type SpotCall, type StageHandle, type StageMate } from './pets/Playroom';
import { SCENE_H, SCENE_W } from './pets/stageGeom';
import { PetSwitcher } from './pets/PetSwitcher';
import { hasUnreadLetter, usePlayingNow } from './pets/bridge';
import { ACCESSORIES, type FoodCat, FOODS, OUTFITS } from './pets/items';
import { ACHIEVEMENTS, addLog, applyCare, computeLiveStats, DAY_MS, dayKey, EGG_MS, emptyCounts, fmtAgo, fmtLeft, freshQuests, isEggAt, levelOf, markRoutine, parsePet, routineMissing, routinePhase, PLAY_SECONDS, QUEST_GOALS, QUEST_ROWS, ROOM_ITEMS, SOUND, stageInfo, STAGES, WARM_MS } from './pets/logic';
import { findsOf, isNewYear, itemLabel, LOO, ROOMS, todOf, WALK_BY } from './pets/places';
import { COATS, SPECIES_META } from './pets/species';
import { type Act, type CoatId, type PetState, type RoomId, type Signal, type Species, type Treat, type WalkId } from './pets/types';

/* ───────────────────── ОСНОВНОЙ ТАБ ───────────────────── */
export function PetsTab({ me, cfg: cfgIn, reload, music: musicProp, unreadLetter: unreadProp, onOpenLetters }: Props) {
  const cfg = useExtraCfg(cfgIn);
  const playingNow = usePlayingNow();
  const music = musicProp ?? playingNow;
  const unreadLetter = unreadProp ?? hasUnreadLetter(cfg, me);
  const now = useNow();
  /* До трёх общих питомцев: слоты pet_state, pet_state_2, pet_state_3 */
  const [slot, setSlot] = useState(0);
  const [adding, setAdding] = useState(false);
  const slots = useMemo(() => parseSlots(cfg), [cfg.pet_state, cfg.pet_state_2, cfg.pet_state_3]);
  const activeSlot = slots[slot] ? slot : Math.max(0, slots.findIndex(Boolean));
  const activeKey: string = PET_KEYS[activeSlot];
  const activeKeyRef = useRef<string>(activeKey);
  activeKeyRef.current = activeKey;
  const savedPet = slots[activeSlot];

  /* Локальный оптимистичный стейт для мгновенного отклика */
  const [draft, setDraft] = useState<PetState | null>(null);
  const savedRef = useRef<PetState | null>(savedPet);
  const draftRef = useRef<PetState | null>(null);
  savedRef.current = savedPet;
  const pet = draft ?? savedPet;

  const pending = useRef<{ key: string; fn: Act }[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (pending.current.length) return;
    draftRef.current = null;
    setDraft(null);
  }, [cfg[activeKey]]);

  /**
   * Сохраняем не «снимок, который у меня на экране», а САМИ ДЕЙСТВИЯ:
   * перед записью тянем свежее состояние из БД и переигрываем действия поверх него.
   * Так, если вы вдвоём кормите/гладите одновременно, ничего не затирается.
   */
  const flush = () => {
    chain.current = chain.current.then(async () => {
      const batch = pending.current;
      if (!batch.length) return;
      pending.current = [];
      try {
        // действия разных питомцев переигрываем каждое поверх своего свежего состояния
        for (const key of batch.map((b) => b.key).filter((k, i, arr) => arr.indexOf(k) === i)) {
          const fns = batch.filter((b) => b.key === key).map((b) => b.fn);
          const { data, error } = await sb.from('settings').select('value').eq('key', key).maybeSingle();
          let base = parsePet((data as { value?: string } | null)?.value);
          if (!base && error) base = key === activeKeyRef.current ? savedRef.current : null; // нет сети — от того, что видим
          if (base) {
            const next = fns.reduce((acc, fn) => fn(acc), base);
            const { error: werr } = await sb.from('settings').upsert({ key, value: JSON.stringify(next) });
            if (werr) throw werr;
          }
        }
        await reload();
        roomSocket.broadcastSync('settings');
      } catch {
        flash('Не получилось сохранить — проверь сеть');
      } finally {
        if (!pending.current.length) {
          draftRef.current = null;
          setDraft(null);
        }
      }
    });
    return chain.current;
  };

  /** Применить действие: мгновенно на экране + отложенно/сразу в БД */
  const act = (fn: Act, debounceMs = 0) => {
    const base = draftRef.current ?? savedRef.current;
    if (!base) return;
    const next = fn(base);
    draftRef.current = next;
    setDraft(next);
    pending.current.push({ key: activeKeyRef.current, fn });

    if (levelOf(next.xp) > levelOf(base.xp)) tell('level', `Я подрос! Теперь у меня уровень ${levelOf(next.xp)} 🎉`);
    else if (next.dq.done && !base.dq.done) tell('quests', 'Задания дня выполнены! 🎁');

    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (debounceMs > 0) saveTimer.current = setTimeout(() => void flush(), debounceMs);
    else void flush();
  };

  /** Прямая запись (только для создания питомца) */
  const persist = async (next: PetState, key: string = activeKeyRef.current) => {
    draftRef.current = next;
    setDraft(next);
    const { error } = await sb.from('settings').upsert({ key, value: JSON.stringify(next) });
    if (!error) {
      await reload();
      roomSocket.broadcastSync('settings');
    }
  };

  /* ───── Экран создания питомца (если ещё не завели) ───── */
  const [newSpecies, setNewSpecies] = useState<Species>('cat');
  const [newCoat, setNewCoat] = useState<CoatId>('ginger');
  const [newName, setNewName] = useState('Моти');
  const [creating, setCreating] = useState(false);

  const handleSelectSpecies = (sp: Species) => {
    setNewSpecies(sp);
    setNewName(SPECIES_META[sp].defaultName);
  };

  const handleAdopt = async () => {
    const cleanName = newName.trim() || SPECIES_META[newSpecies].defaultName;
    setCreating(true);
    // Берём первый свободный слот; вторая половинка могла успеть раньше — не затираем её питомца
    let freeIdx = -1;
    for (let i = 0; i < PET_KEYS.length; i++) {
      const { data: existing } = await sb.from('settings').select('value').eq('key', PET_KEYS[i]).maybeSingle();
      if (!parsePet((existing as { value?: string } | null)?.value)) {
        freeIdx = i;
        break;
      }
    }
    if (freeIdx < 0) {
      await reload();
      flash('Уже живёт три питомца — это максимум 🏠');
      setCreating(false);
      setAdding(false);
      return;
    }
    const created: PetState = {
      name: cleanName,
      species: newSpecies,
      coat: newCoat,
      accessory: 'bell',
      hunger: 88,
      happiness: 92,
      energy: 95,
      hygiene: 100,
      potty: 90,
      teeth: 100,
      mess: 0,
      outfit: 'none',
      found: [],
      visited: [],
      xp: 20,
      sleeping: false,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      hatchAt: Date.now() + EGG_MS,
      logs: addLog([], me, `принёс(ла) яичко 🥚 — скоро вылупится ${cleanName}`),
      counts: emptyCounts(),
      dq: freshQuests(),
      streak: 0,
      lastFullDay: '',
      best: 0,
      ach: [],
    };
    await persist(created, PET_KEYS[freeIdx]);
    pending.current = [];
    draftRef.current = null;
    setDraft(null);
    setSlot(freeIdx);
    setAdding(false);
    setCreating(false);
  };

  /* ───── Реакции, частицы, панели ───── */
  const [squish, setSquish] = useState(false);
  const [hop, setHop] = useState(false);
  const [reaction, setReaction] = useState<'none' | 'love' | 'eat'>('none');
  const [particles, setParticles] = useState<{ id: number; x: number; emoji: string }[]>([]);
  const [showTreats, setShowTreats] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [showAch, setShowAch] = useState(false);
  const [showGames, setShowGames] = useState(false);
  const [release, setRelease] = useState<'ask' | 'bye' | null>(null);
  const [other, setOther] = useState<Exclude<GameKind, 'toy'> | null>(null);
  const [editName, setEditName] = useState('');
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [invite, setInvite] = useState<{ kind: 'hug' | 'play' | 'walk'; at: number; loc?: WalkId } | null>(null);
  const [celebrate, setCelebrate] = useState<{ title: string; sub: string } | null>(null);
  const [bubbles, setBubbles] = useState<(string | null)[]>([null, null, null]);
  const [partnerHere, setPartnerHere] = useState(false);
  const [room, setRoom] = useState<RoomId>('living');
  const [fridgeOpen, setFridgeOpen] = useState(false);
  const [fridgeBusy, setFridgeBusy] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [lastCard, setLastCard] = useState<PetCard | null>(null);
  const [cityIdx, setCityIdx] = useState(0);
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [showWalks, setShowWalks] = useState(false);
  const [foodTab, setFoodTab] = useState<FoodCat>('fav');
  const [care, setCare] = useState<'bath' | 'teeth' | null>(null);
  /** цепочка «перед сном»: умыть и почистить зубки каждому питомцу, потом уложить */
  const routineRef = useRef(false);
  const routineDone = useRef<Set<string>>(new Set());
  const sleepRef = useRef<() => void>(() => {});
  const runRoutineStepRef = useRef<() => void>(() => {});
  const [careQueue, setCareQueue] = useState<{ slot: number; kind: 'bath' | 'teeth' } | null>(null);
  const [walk, setWalk] = useState<{ id: WalkId; duo: boolean } | null>(null);
  const [walkRes, setWalkRes] = useState<{
    loc: WalkId;
    score: number;
    stars: number;
    found?: string;
    duo: boolean;
    cozy: boolean;
  } | null>(null);
  const [potting, setPotting] = useState(false);
  /** 0 — не ест, 1 — идёт к миске, 2 — жуёт */
  const [eatStage, setEatStage] = useState<0 | 1 | 2>(0);
  const [bowlFood, setBowlFood] = useState<string | null>(null);
  const stageRef = useRef<StageHandle>(null);
  const eatTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const flash = (text: string) => {
    const id = Date.now() + Math.random();
    setToast({ id, text });
    setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 3200);
  };

  const buzz = (ms = 12) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* iOS не умеет — и ладно */
    }
  };

  const spawnBurst = (emoji: string, count = 3, x?: number) => {
    if (stageRef.current) {
      stageRef.current.burst(emoji, count);
      return;
    }
    const batch = Array.from({ length: count }, (_, i) => ({
      id: Date.now() + Math.random() + i,
      x: x != null ? Math.max(8, Math.min(92, x + (Math.random() - 0.5) * 12)) : 28 + Math.random() * 44,
      emoji,
    }));
    setParticles((prev) => [...prev.slice(-10), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 1100);
  };

  const triggerReaction = (kind: 'love' | 'eat') => {
    setReaction(kind);
    setSquish(true);
    setHop(true);
    setTimeout(() => setSquish(false), 210);
    setTimeout(() => setHop(false), 480);
    setTimeout(() => setReaction('none'), 1300);
  };

  /* ───── Комната на двоих: присутствие + живые сигналы ───── */
  const chanRef = useRef<RealtimeChannel | null>(null);
  const partnerAt = useRef({ play: 0, hug: 0, walk: 0 });
  const onSignalRef = useRef<(s: Signal) => void>(() => {});
  const lastTap = useRef(0);
  const lastHug = useRef(0);
  const lastNote = useRef<Record<string, number>>({});

  const signal = (s: Omit<Signal, 'by'>) => {
    chanRef.current?.send({ type: 'broadcast', event: 'sig', payload: { ...s, by: me } }).catch(() => {});
  };

  /** Пуш второй половинке — только если её нет рядом, и не чаще раза в 25 с на вид события */
  const tell = (kind: string, text: string) => {
    if (partnerHere) return;
    const t = Date.now();
    if (t - (lastNote.current[kind] ?? 0) < 25_000) return;
    lastNote.current[kind] = t;
    const p = draftRef.current ?? savedRef.current;
    notifyPartner(esc(p?.name ?? 'Питомец'), text);
  };

  useEffect(() => {
    const ch = sb.channel('pet-room', { config: { presence: { key: me }, broadcast: { self: false } } });
    ch.on('presence', { event: 'sync' }, () => {
      setPartnerHere(Object.keys(ch.presenceState()).some((k) => k !== me));
    })
      .on('broadcast', { event: 'sig' }, (msg) => onSignalRef.current(msg.payload as Signal))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void ch.track({ at: Date.now() });
      });
    chanRef.current = ch;
    return () => {
      chanRef.current = null;
      setPartnerHere(false);
      void sb.removeChannel(ch);
    };
  }, [me]);

  const openInvite = (kind: 'hug' | 'play' | 'walk', loc?: WalkId) => {
    const at = Date.now();
    setInvite({ kind, at, loc });
    setTimeout(() => setInvite((i) => (i && i.at === at ? null : i)), 20_000);
  };

  const handleSignal = (s: Signal) => {
    if (!s || s.by === me) return;
    const nm = (draftRef.current ?? savedRef.current)?.name ?? 'малыша';
    if (s.kind === 'pet') {
      triggerReaction('love');
      spawnBurst('♥', 2, s.x);
    } else if (s.kind === 'feed') {
      triggerReaction('eat');
      startEat(s.emoji ?? '🍖');
      flash(`Половинка угощает ${nm} ${s.emoji ?? ''}`);
    } else if (s.kind === 'hug') {
      triggerReaction('love');
      spawnBurst('💞', 4);
      partnerAt.current.hug = Date.now();
      openInvite('hug');
    } else if (s.kind === 'play') {
      partnerAt.current.play = Date.now();
      if (!playing) openInvite('play');
    } else if (s.kind === 'walk') {
      partnerAt.current.walk = Date.now();
      if (!walk) openInvite('walk', s.loc);
    }
  };
  onSignalRef.current = handleSignal;

  /* ───── Действия ───── */
  const handlePet = (x?: number) => {
    if (!pet) return;
    triggerReaction('love');
    spawnBurst('♥', 3, x);
    buzz();
    const t = Date.now();
    if (t - lastTap.current > 450) {
      lastTap.current = t;
      signal({ kind: 'pet', x });
    }
    act((p) => applyCare(p, me, 'pet'), 650);
  };

  const closePanels = () => {
    setShowTreats(false);
    setShowCustom(false);
    setShowGames(false);
    setShowWardrobe(false);
    setShowWalks(false);
  };

  /** Кухонная сценка: бежит к миске, еда падает, жуёт, крошки и сердечки */
  const startEat = (emoji: string) => {
    eatTimers.current.forEach(clearTimeout);
    setRoom('kitchen');
    setEatStage(1);
    setBowlFood(emoji);
    const at = (ms: number, fn: () => void) => eatTimers.current.push(setTimeout(fn, ms));
    at(1100, () => setEatStage(2));
    at(1500, () => spawnBurst('✨', 2, 18));
    at(2100, () => spawnBurst('💛', 2, 20));
    at(2700, () => spawnBurst('✨', 2, 16));
    at(3500, () => {
      setBowlFood(null);
      setEatStage(0);
    });
  };
  useEffect(() => () => eatTimers.current.forEach(clearTimeout), []);

  /* уложили спать (мы или половинка, или зашли — а он уже спит) → идём в спальню */
  useEffect(() => {
    if (pet?.sleeping) setRoom('bedroom');
  }, [pet?.sleeping]); // eslint-disable-line

  const handleFeed = (treat: Treat) => {
    if (!pet) return;
    if (computeLiveStats(pet, Date.now()).hunger >= 96) {
      flash(`${pet.name} сыт — больше не лезет 🙈`);
      return;
    }
    triggerReaction('eat');
    startEat(treat.emoji);
    if ((treat.joy ?? 0) < 0) flash(`${pet.name} морщится — это не его любимое 😖`);
    else if (treat.fav) flash(`${pet.name} в восторге — любимое! ❤️`);
    buzz(18);
    signal({ kind: 'feed', emoji: treat.emoji });
    tell('feed', `Меня покормили: ${treat.emoji} ${treat.label}. Ням-ням!`);
    act((p) => applyCare(p, me, 'feed', { treat }));
  };

  /** следующий пропущенный вечерний шаг среди всех питомцев пары */
  const nextEveStep = (): { slot: number; kind: 'bath' | 'teeth' } | null => {
    const t = Date.now();
    const order = [activeSlot, ...[0, 1, 2].filter((i) => i !== activeSlot)];
    for (const i of order) {
      const sp = i === activeSlot ? pet : slots[i];
      if (!sp || isEggAt(sp, t) || sp.sleeping) continue;
      for (const kind of routineMissing(sp, 'e', t)) {
        if (!routineDone.current.has(`${i}:${kind}`)) return { slot: i, kind };
      }
    }
    return null;
  };

  const runRoutineStep = () => {
    const step = nextEveStep();
    if (!step) {
      routineRef.current = false;
      routineDone.current.clear();
      setTimeout(() => sleepRef.current(), 500);
      return;
    }
    if (step.slot !== activeSlot) selectSlot(step.slot);
    setCareQueue(step);
  };

  const handleToggleSleep = () => {
    if (!pet) return;
    const want = !pet.sleeping;
    if (want && !routineRef.current && routinePhase() === 'e') {
      const step = nextEveStep();
      if (step) {
        routineRef.current = true;
        routineDone.current.clear();
        flash('Перед сном — умыться и почистить зубки 🪥');
        runRoutineStep();
        return;
      }
    }
    if (want) setRoom('bedroom');
    spawnBurst(want ? '💤' : '☀️', 2);
    act((p) => applyCare(p, me, 'sleep', { sleep: want }));
    // укладываем / будим всех питомцев пары разом
    const t = Date.now();
    slots.forEach((sp, i) => {
      if (!sp || i === activeSlot || isEggAt(sp, t) || sp.sleeping === want) return;
      pending.current.push({ key: PET_KEYS[i], fn: (p) => applyCare(p, me, 'sleep', { sleep: want }) });
    });
    void flush();
  };

  const handleHug = () => {
    if (!pet) return;
    const t = Date.now();
    if (t - lastHug.current < 8000) {
      flash('Дай малышу передохнуть 😌');
      return;
    }
    lastHug.current = t;
    const duo = t - partnerAt.current.hug < 20_000;
    triggerReaction('love');
    spawnBurst(duo ? '💞' : '🫶', duo ? 6 : 3);
    buzz(duo ? 30 : 14);
    setInvite(null);
    signal({ kind: 'hug' });
    if (duo) {
      partnerAt.current.hug = 0;
      flash('Обнялись вдвоём — большой бонус! 💞');
    } else {
      tell('hug', 'Меня обнимают… приходи обниматься вместе 🫶');
    }
    act((p) => applyCare(p, me, 'hug', { duo }));
  };

  /* ───── Уход: купание, зубки, туалет, уборка ───── */
  const startCare = (kind: 'bath' | 'teeth', force = false) => {
    if (!pet) return;
    const l = computeLiveStats(pet, Date.now());
    if (pet.sleeping) return flash('Сначала разбуди малыша ☀️');
    const due = routinePhase() !== null && routineMissing(pet, routinePhase()!).includes(kind);
    if (!force && !due) {
      if (kind === 'bath' && l.hygiene >= 92) return flash('Он и так чистенький ✨');
      if (kind === 'teeth' && l.teeth >= 95) return flash('Зубки и так блестят 😁');
    }
    closePanels();
    setRoom('bath');
    setCare(kind);
  };

  const finishCare = () => {
    const k = care;
    setCare(null);
    if (!k) return;
    triggerReaction('love');
    spawnBurst(k === 'bath' ? '🫧' : '✨', 5);
    buzz(25);
    const t = Date.now();
    const ph = routinePhase(t);
    act((p) => markRoutine(applyCare(p, me, k), k, t));
    if (ph && pet) {
      const left = routineMissing(markRoutine(pet, k, t), ph, t);
      if (left.length === 0) {
        flash(ph === 'm' ? 'Утренние дела сделаны — день удался! ☀️' : 'Вечерние дела готовы — можно спать 🌙');
        spawnBurst('🌟', 4);
      }
    }
    if (routineRef.current) {
      routineDone.current.add(`${activeSlot}:${k}`);
      setTimeout(() => runRoutineStepRef.current(), 700);
    }
  };

  const handlePotty = () => {
    if (!pet || potting) return;
    const l = computeLiveStats(pet, Date.now());
    if (pet.sleeping) return flash('Сначала разбуди малыша ☀️');
    if (l.potty > 85) return flash('Пока не хочет в туалет 🙅');
    closePanels();
    setRoom('bath');
    setPotting(true);
    setTimeout(() => {
      setPotting(false);
      spawnBurst('✨', 3);
      act((p) => applyCare(p, me, 'potty'));
      flash('Всё сделал — молодец! Не забудь убрать за ним 🧹');
    }, 3300);
  };

  const handleCleanMess = () => {
    spawnBurst('✨', 2);
    buzz(10);
    act((p) => applyCare(p, me, 'clean'));
  };
  const handlePuddle = () => {
    spawnBurst('🧽', 2);
    act((p) => applyCare(p, me, 'clean', { puddle: true }));
    flash('Лужицу убрали 🧽');
  };

  /* ───── Прогулки ───── */
  const startWalk = (id: WalkId) => {
    if (!pet) return;
    const l = computeLiveStats(pet, Date.now());
    if (pet.sleeping) return flash('Сначала разбуди малыша ☀️');
    if (l.energy < 15) return flash('Слишком устал для прогулки — пусть поспит 🌙');
    if (l.hunger < 10) return flash('Голодный — сначала покорми 🍽️');
    const duo = Date.now() - partnerAt.current.walk < 90_000;
    closePanels();
    setInvite(null);
    setResult(null);
    setWalkRes(null);
    setWalk({ id, duo });
    signal({ kind: 'walk', loc: id });
    tell('walk', `Мы идём гулять: ${WALK_BY[id].emoji} ${WALK_BY[id].title}! Присоединяйся 🐾`);
  };

  const finishWalk = (r: { score: number; found?: string; pottied: boolean }) => {
    if (!walk || !pet) return;
    const w = WALK_BY[walk.id];
    const cozy = w.cozy.includes(pet.outfit) || w.cozy.includes(pet.accessory);
    const stars = r.score >= 10 ? 3 : r.score >= 6 ? 2 : r.score >= 3 ? 1 : 0;
    const id = walk.id;
    const duo = walk.duo;
    setWalkRes({
      loc: id,
      score: r.score,
      stars,
      found: r.found && !pet.found.includes(r.found) ? r.found : undefined,
      duo,
      cozy,
    });
    if (duo) partnerAt.current.walk = 0;
    setWalk(null);
    triggerReaction('love');
    spawnBurst('🐾', 4);
    act((p) => applyCare(p, me, 'walk', { walk: id, score: r.score, found: r.found, pottied: r.pottied, duo }));

    // открытка с прогулки: место, время суток и наряд — как были в момент прогулки
    const firstVisit = !pet.visited.includes(id);
    if (rollCard(firstVisit, stars, duo)) {
      const tod = todOf(new Date().getHours());
      const card: PetCard = {
        id: crypto.randomUUID(),
        loc: id,
        tod,
        species: pet.species,
        coat: pet.coat,
        accessory: pet.accessory,
        outfit: pet.outfit,
        name: pet.name,
        stars,
        rare: firstVisit || tod === 'night' || stars === 3,
        duo,
        by: me,
        at: Date.now(),
      };
      setLastCard(card);
      void addCard(card)
        .then(() => reload())
        .then(() => roomSocket.broadcastSync('settings'))
        .catch(() => {});
    } else {
      setLastCard(null);
    }
  };

  /* ───── Мини-игра «Поймай игрушку» (на весь экран) ───── */
  const [playing, setPlaying] = useState(false);
  const [toyPos, setToyPos] = useState({ x: 50, y: 45 });
  const [golden, setGolden] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [playLeft, setPlayLeft] = useState(PLAY_SECONDS);
  const [result, setResult] = useState<{ score: number; duo: boolean; record: boolean; stars: number } | null>(null);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const hitSinceJump = useRef(true);

  useScrollLock(
    playing || Boolean(result) || Boolean(celebrate) || Boolean(other) || Boolean(release) || Boolean(care) || Boolean(walk) || Boolean(walkRes)
  );

  const jumpToy = () => {
    setToyPos({ x: 16 + Math.random() * 68, y: 18 + Math.random() * 58 });
    setGolden(Math.random() < 0.18);
  };

  const startPlay = () => {
    if (!pet) return;
    setShowTreats(false);
    setShowCustom(false);
    setInvite(null);
    setResult(null);
    scoreRef.current = 0;
    comboRef.current = 0;
    hitSinceJump.current = true;
    setScore(0);
    setCombo(0);
    setPlayLeft(PLAY_SECONDS);
    jumpToy();
    setPlaying(true);
    signal({ kind: 'play' });
    tell('play', 'Со мной хотят поиграть — заходи, сыграем вдвоём! 🎾');
  };

  const finishPlay = (sc?: number) => {
    setPlaying(false);
    const s = sc ?? scoreRef.current;
    const duo = Date.now() - partnerAt.current.play < 45_000;
    if (duo) partnerAt.current.play = 0;
    const bestNow = (draftRef.current ?? savedRef.current)?.best ?? 0;
    setResult({
      score: s,
      duo,
      record: s > 0 && s > bestNow,
      stars: s >= 26 ? 3 : s >= 16 ? 2 : s >= 8 ? 1 : 0,
    });
    triggerReaction('love');
    spawnBurst('✨', 4);
    act((p) => applyCare(p, me, 'play', { score: s, duo }));
  };

  useEffect(() => {
    if (!playing) return;
    const jump = setInterval(() => {
      if (!hitSinceJump.current) {
        comboRef.current = 0;
        setCombo(0);
      }
      hitSinceJump.current = false;
      jumpToy();
    }, 950);
    const tick = setInterval(() => setPlayLeft((s) => s - 1), 1000);
    return () => {
      clearInterval(jump);
      clearInterval(tick);
    };
  }, [playing]);

  useEffect(() => {
    if (playing && playLeft <= 0) finishPlay();
  }, [playLeft, playing]);

  const hitToy = () => {
    hitSinceJump.current = true;
    const c = comboRef.current + 1;
    comboRef.current = c;
    setCombo(c);
    const gain = (golden ? 3 : 1) * (1 + Math.min(2, Math.floor(c / 4)));
    scoreRef.current += gain;
    setScore(scoreRef.current);
    spawnBurst(golden ? '🌟' : '⭐', 1);
    buzz(8);
    jumpToy();
  };

  const launchGame = (kind: GameKind) => {
    setShowGames(false);
    if (kind === 'toy') return startPlay();
    setShowTreats(false);
    setShowCustom(false);
    setInvite(null);
    setResult(null);
    setOther(kind);
    signal({ kind: 'play' });
    tell('play', 'Со мной хотят поиграть — заходи, сыграем вдвоём! 🎾');
  };

  const endOther = (s: number) => {
    setOther(null);
    finishPlay(s);
  };

  /** Отпустить питомца на волю: он пропадает у обоих, можно завести нового */
  const doRelease = () => {
    setRelease('bye');
    const nm = pet?.name ?? '';
    const releaseKey = activeKeyRef.current;
    setTimeout(async () => {
      pending.current = [];
      if (saveTimer.current) clearTimeout(saveTimer.current);
      try {
        // убираем питомца из слота и сдвигаем остальных, чтобы «первый» слот всегда был занят
        const { data: rows } = await sb.from('settings').select('key,value').in('key', [...PET_KEYS]);
        const byKey = Object.fromEntries(((rows ?? []) as { key: string; value: string }[]).map((r) => [r.key, r.value]));
        const keep = PET_KEYS.filter((k) => k !== releaseKey && parsePet(byKey[k])).map((k) => byKey[k]);
        for (let i = 0; i < PET_KEYS.length; i++) {
          const value = keep[i] ?? '';
          if ((byKey[PET_KEYS[i]] ?? '') !== value) {
            const { error } = await sb.from('settings').upsert({ key: PET_KEYS[i], value });
            if (error) throw error;
          }
        }
        setSlot(0);
        tell('release', `${nm} убежал на волю 🕊️ Можно завести нового!`);
        await reload();
        roomSocket.broadcastSync('settings');
      } catch {
        flash('Не получилось отпустить — проверь сеть');
      }
      draftRef.current = null;
      setDraft(null);
      setRelease(null);
    }, 2300);
  };

  const closeGame = () => {
    routineRef.current = false;
    routineDone.current.clear();
    setCareQueue(null);
    setCare(null);
    setWalkRes(null);
    setPlaying(false);
    setOther(null);
    setResult(null);
  };

  const missTap = () => {
    comboRef.current = 0;
    setCombo(0);
  };

  /* ───── Праздники: новый уровень / награда — видно обоим ───── */
  const seen = useRef<Record<string, { level: number; ach: number }>>({});
  useEffect(() => {
    if (!pet) return;
    const cur = { level: levelOf(pet.xp), ach: pet.ach.length };
    const prev = seen.current[activeKey];
    seen.current[activeKey] = cur;
    if (!prev) return;
    if (cur.level > prev.level) {
      const opened = [
        ...ACCESSORIES.filter((a) => a.minLevel === cur.level).map((a) => a.emoji),
        ...OUTFITS.filter((a) => a.minLevel === cur.level).map((a) => a.emoji),
        ...FOODS.filter((f) => f.minLevel === cur.level).map((f) => f.emoji),
        ...ROOM_ITEMS.filter((r) => r.level === cur.level).map((r) => r.emoji),
      ];
      setCelebrate({
        title: `Уровень ${cur.level}!`,
        sub: opened.length ? `Открыто: ${opened.join(' ')}` : `${pet.name} вырос и любит вас ещё сильнее`,
      });
    } else if (cur.ach > prev.ach) {
      const a = ACHIEVEMENTS.find((x) => x.id === pet.ach[pet.ach.length - 1]);
      if (a) flash(`🏆 Награда: ${a.emoji} ${a.label}`);
    }
  }, [pet?.xp, pet?.ach.length, activeKey]);

  /* ───── Вылупление и новые стадии роста ───── */
  const eggNow = pet ? isEggAt(pet, now) : false;
  const stageNow = pet && !eggNow ? stageInfo(pet, now).stage.id : null;
  const seenGrow = useRef<Record<string, { egg: boolean; stage: string | null }>>({});
  useEffect(() => {
    if (!pet) return;
    const prev = seenGrow.current[activeKey];
    seenGrow.current[activeKey] = { egg: eggNow, stage: stageNow };
    if (!prev) return;
    if (prev.egg && !eggNow) {
      buzz(60);
      setCelebrate({ title: 'Вылупился! 🐣', sub: `Встречайте: ${pet.name}. Теперь он будет расти вместе с вами` });
    } else if (stageNow && prev.stage && stageNow !== prev.stage) {
      const st = STAGES.find((x) => x.id === stageNow)!;
      setCelebrate({ title: `${st.emoji} ${st.label}!`, sub: `${pet.name} подрос` });
    }
  }, [eggNow, stageNow, activeKey]); // eslint-disable-line

  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(null), 5200);
    return () => clearTimeout(t);
  }, [celebrate]);

  /* ───── Реплики питомца ───── */
  const bubbleCtx = useRef({ slots, partnerHere });
  bubbleCtx.current = { slots, partnerHere };
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const say = (slot: number) => {
      const { slots: all, partnerHere: both } = bubbleCtx.current;
      const p = all[slot];
      if (!p || p.sleeping || isEggAt(p, Date.now())) return;
      const l = computeLiveStats(p, Date.now());
      const snd = SOUND[p.species];
      const pool: string[] = [];
      if (l.hunger < 35) pool.push(`${snd}… пузико урчит 🥺`, 'Кто-нибудь, угостите меня?');
      if (l.energy < 30) pool.push('Глазки слипаются… уложите спать?');
      if (l.potty < 25) pool.push('Мне срочно надо в туалет 🚽', 'Ой-ой, потерплю совсем чуть-чуть…');
      if (l.hygiene < 30) pool.push('Я такой чумазый… искупаешь меня? 🛁');
      if (l.teeth < 30) pool.push('Зубки просят щёточку 🪥');
      if (p.mess > 0) pool.push('Кто-нибудь, уберите за мной 🧹');
      if (l.happiness < 40) pool.push('Мне скучно… поиграем?', 'Погладь меня, пожалуйста');
      if (both) pool.push('Вы оба тут — лучший день! 💞', 'Обнимите меня вдвоём!');
      else pool.push('Позови вторую половинку — вдвоём веселее', 'Без вас обоих тихо…');
      if (all.filter(Boolean).length > 1) pool.push('Давай поиграем вместе! 🎈', 'Догоняй! 🏃', 'Я первый на горку! 🛝');
      if (p.dq.day === dayKey() && !p.dq.done) pool.push('Сегодня есть задания — глянь ниже 🎁');
      pool.push(`${snd}!`, 'Я вас так люблю ♥');
      const text = pool[Math.floor(Math.random() * pool.length)];
      setBubbles((b) => b.map((v, i) => (i === slot ? text : v)));
      timers.push(setTimeout(() => setBubbles((b) => b.map((v, i) => (i === slot && v === text ? null : v))), 4500));
    };
    // у каждого питомца свой ритм, чтобы не болтали хором
    const ivs = [0, 1, 2].map((slot) => {
      timers.push(setTimeout(() => say(slot), 2500 + slot * 2200));
      return setInterval(() => say(slot), 11000 + slot * 2600);
    });
    return () => {
      timers.forEach(clearTimeout);
      ivs.forEach(clearInterval);
    };
  }, []);

  /* ───── Живая рамка, записки, открытки, погода, сны ───── */
  const frame = useLivingFrame(cfg);
  const { wx, count: cityCount } = usePetWeather(cfg, cityIdx, me);
  const notesAll = useMemo(() => parseNotes(cfg.fridge_notes), [cfg.fridge_notes]);
  const cards = useMemo(() => parseCards(cfg.pet_cards), [cfg.pet_cards]);
  const notesLive = liveNotes(notesAll, now);
  const [seenAt, setSeenAt] = useState(() => readSeen(me));
  const freshNotes = notesLive.filter((n) => n.by !== me && n.at > seenAt).length;
  // у каждого питомца свои сны над его кроваткой
  const treatsA = useMemo(() => (slots[0] ? SPECIES_META[slots[0].species].treats.map((t) => t.emoji) : []), [slots[0]?.species]); // eslint-disable-line react-hooks/exhaustive-deps
  const treatsB = useMemo(() => (slots[1] ? SPECIES_META[slots[1].species].treats.map((t) => t.emoji) : []), [slots[1]?.species]); // eslint-disable-line react-hooks/exhaustive-deps
  const treatsC = useMemo(() => (slots[2] ? SPECIES_META[slots[2].species].treats.map((t) => t.emoji) : []), [slots[2]?.species]); // eslint-disable-line react-hooks/exhaustive-deps
  const inBed = room === 'bedroom';
  const dreamA = useDreamItems(cfg, treatsA, frame.photos, Boolean((activeSlot === 0 ? pet : slots[0])?.sleeping) && inBed);
  const dreamB = useDreamItems(cfg, treatsB, frame.photos, Boolean((activeSlot === 1 ? pet : slots[1])?.sleeping) && inBed);
  const dreamC = useDreamItems(cfg, treatsC, frame.photos, Boolean((activeSlot === 2 ? pet : slots[2])?.sleeping) && inBed);
  const dreamClouds = [dreamA, dreamB, dreamC].flatMap((items, i) =>
    (i === activeSlot ? pet : slots[i])?.sleeping && inBed ? [{ bed: slots.slice(0, i).filter(Boolean).length, items }] : [],
  );

  const openFridge = () => {
    closePanels();
    setFridgeOpen(true);
    const t = Date.now();
    writeSeen(me, t);
    setSeenAt(t);
  };
  const stickNote = async (text: string, color: number) => {
    setFridgeBusy(true);
    try {
      await addNote(me, text, color);
      await reload();
      roomSocket.broadcastSync('settings');
      const p = draftRef.current ?? savedRef.current;
      notifyPartner(esc(p?.name ?? 'Питомец'), `📝 Записка на холодильнике: «${esc(text.trim().slice(0, 60))}»`);
    } catch {
      flash('Не получилось приклеить — проверь сеть');
    }
    setFridgeBusy(false);
  };
  const tearNote = async (id: string) => {
    setFridgeBusy(true);
    try {
      await removeNote(id);
      await reload();
      roomSocket.broadcastSync('settings');
    } catch {
      flash('Не получилось снять записку');
    }
    setFridgeBusy(false);
  };

  /** Переключиться на другого питомца (несохранённые действия сначала уходят в БД) */
  function selectSlot(i: number) {
    if (i === activeSlot || !slots[i]) return;
    if (pending.current.length) {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void flush();
    }
    draftRef.current = null;
    setDraft(null);
    setHop(false);
    setPotting(false);
    setEatStage(0);
    setBowlFood(null);
    setSlot(i);
  }

  sleepRef.current = handleToggleSleep;
  runRoutineStepRef.current = runRoutineStep;

  // цепочка дел: когда нужный питомец стал активным — запускаем игру
  useEffect(() => {
    if (!careQueue || !pet || careQueue.slot !== activeSlot || pet.sleeping) return;
    setCareQueue(null);
    setRoom('bath');
    setCare(careQueue.kind);
  }, [careQueue, activeSlot, pet?.sleeping]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ───────────────────── ЕСЛИ ПИТОМЕЦ ЕЩЁ НЕ СОЗДАН ───────────────────── */
  if (!pet || adding) {
    return (
      <section className={card + ' grid gap-4'}>
        <PageGuide page="petStart" />
        {pet && (
          <PetSwitcher slots={slots} active={activeSlot} now={now} adding onSelect={(i) => { setAdding(false); selectSlot(i); }} onAdd={() => setAdding(true)} />
        )}

        <div className="text-center">
          <p className="font-hand text-3xl text-coral">{pet ? '🐾 Ещё один питомец' : '🐾 Наш питомец'}</p>
          <p className="mt-0.5 text-xs text-lilac/65">
            Выберите малыша вдвоём: сначала будет яйцо, грейте его вместе — и он вылупится и начнёт расти
          </p>
        </div>

        <div
          style={{
            background:
              'radial-gradient(110% 100% at 50% 0%, rgba(255, 183, 77, 0.22) 0%, rgba(35, 22, 58, 0.9) 70%)',
          }}
          className="rounded-3xl pt-4 pb-2 ring-1 ring-white/10"
        >
          <CutePetAvatar species={newSpecies} coat={newCoat} accessory="bell" mood="happy" squish={false} />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(SPECIES_META) as Species[]).map((sp) => {
            const active = newSpecies === sp;
            return (
              <button
                key={sp}
                type="button"
                onClick={() => handleSelectSpecies(sp)}
                className={`grid justify-items-center gap-1 rounded-2xl py-2.5 text-xs ring-1 transition active:scale-95 ${
                  active
                    ? 'bg-coral/20 font-semibold text-lilac ring-coral/60'
                    : 'bg-ink/50 text-lilac/65 ring-white/10'
                }`}
              >
                <span className="text-xl">{SPECIES_META[sp].emoji}</span>
                <span>{SPECIES_META[sp].label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-ink/50 px-3 py-2.5 ring-1 ring-white/10">
          <span className="text-xs text-lilac/70">Окрас:</span>
          <div className="flex items-center gap-2">
            {(Object.keys(COATS) as CoatId[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewCoat(c)}
                title={COATS[c].label}
                style={{ backgroundColor: COATS[c].swatch }}
                className={`h-7 w-7 rounded-full transition active:scale-90 ${
                  newCoat === c ? 'scale-110 ring-2 ring-gold ring-offset-2 ring-offset-ink' : 'opacity-80'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs text-lilac/65">Как назовём?</label>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={18}
            placeholder="Имя питомца"
            className="rounded-2xl bg-ink/60 px-4 py-2.5 text-base text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60"
          />
        </div>

        <button
          type="button"
          disabled={creating}
          onClick={() => void handleAdopt()}
          className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-coral to-[#FF9472] py-3 text-sm font-bold text-ink shadow-lg shadow-coral/20 transition active:scale-[0.98] disabled:opacity-50"
        >
          <PawPrint size={16} />
          <span>{creating ? 'Несём яичко...' : `Получить яйцо 🥚 ${newName.trim() || SPECIES_META[newSpecies].defaultName}`}</span>
        </button>
        {pet && (
          <button type="button" onClick={() => setAdding(false)} className="text-center text-xs text-lilac/55 active:scale-95">
            Отмена
          </button>
        )}
      </section>
    );
  }

  /* ───────────────────── ЯЙЦО: ещё не вылупился ───────────────────── */
  if (eggNow && pet.hatchAt) {
    const left = pet.hatchAt - now;
    const progress = Math.min(1, Math.max(0, 1 - left / EGG_MS));
    const warmEgg = () => {
      buzz(15);
      setSquish(true);
      setTimeout(() => setSquish(false), 360);
      spawnBurst(partnerHere ? '💞' : '🔥', 2);
      const gain = partnerHere ? WARM_MS * 2 : WARM_MS;
      act(
        (p) => ({
          ...p,
          hatchAt: Math.max(Date.now() + 3000, (p.hatchAt ?? Date.now()) - gain),
          updatedAt: Date.now(),
        }),
        1500
      );
    };
    return (
      <section className={card + ' grid gap-3'}>
        <style>{`
          @keyframes pet-float-up {
            0% { transform: translateY(0px) scale(0.7); opacity: 0; }
            20% { opacity: 1; }
            100% { transform: translateY(-58px) scale(1.2); opacity: 0; }
          }
        `}</style>

        <PageGuide page="petStart" />
        <PetSwitcher slots={slots} active={activeSlot} now={now} onSelect={selectSlot} onAdd={() => setAdding(true)} />

        <div className="text-center">
          <p className="font-hand text-3xl text-coral">🥚 {pet.name}</p>
          <p className="text-[11px] text-lilac/65">
            {progress > 0.88 ? 'Скорлупка трескается… вот-вот!' : progress > 0.5 ? 'Внутри кто-то шевелится' : 'Яичко ждёт вашего тепла'}
          </p>
        </div>

        <button
          type="button"
          onClick={warmEgg}
          style={{
            background:
              'radial-gradient(110% 100% at 50% 0%, rgba(255, 183, 77, 0.22) 0%, rgba(35, 22, 58, 0.9) 70%)',
          }}
          className="relative overflow-hidden rounded-3xl pt-4 pb-2 ring-1 ring-white/10 outline-none touch-manipulation"
        >
          <span className="pointer-events-none absolute top-3 left-3.5 z-10 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] text-lilac/65 ring-1 ring-white/10">
            Нажимай, чтобы согреть 🔥
          </span>
          <PetEgg coat={pet.coat} progress={progress} shake={squish} />
          {particles.map((pt) => (
            <span
              key={pt.id}
              className="pointer-events-none absolute bottom-24 text-2xl"
              style={{ left: `${pt.x}%`, animation: 'pet-float-up 1.1s ease-out forwards' }}
            >
              {pt.emoji}
            </span>
          ))}
        </button>

        <div className="grid gap-1.5 rounded-2xl bg-ink/50 px-3 py-2.5 ring-1 ring-white/10">
          <div className="flex items-center justify-between text-xs text-lilac/75">
            <span>До рождения</span>
            <span className="font-bold text-gold">{fmtLeft(left)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-[width] duration-500"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <p className="text-[10px] text-lilac/55">
            {partnerHere
              ? 'Вы оба рядом — греете вдвое быстрее 💞'
              : 'Каждое касание приближает рождение. Вдвоём — вдвое быстрее'}
          </p>
        </div>

        {pet.logs.length > 0 && (
          <div className="grid gap-1 rounded-2xl bg-ink/40 px-3 py-2 text-[11px] text-lilac/60 ring-1 ring-white/10">
            {pet.logs.slice(0, 3).map((l) => (
              <p key={l.id} className="truncate">
                <span className="font-semibold text-coral">{l.by === me ? 'Ты' : 'Половинка'}</span> {l.text} · {fmtAgo(l.at, now)}
              </p>
            ))}
          </div>
        )}
      </section>
    );
  }

  /* ───────────────────── ЖИВОЙ ЭКРАН ПИТОМЦА ───────────────────── */
  const live = computeLiveStats(pet, now);
  const grow = stageInfo(pet, now);
  const meta = SPECIES_META[pet.species];

  const hour = new Date(now).getHours();
  const night = pet.sleeping || hour >= 21 || hour < 7;
  const dq = pet.dq.day === dayKey(now) ? pet.dq : freshQuests(dayKey(now));
  const streakNow =
    pet.lastFullDay === dayKey(now) || pet.lastFullDay === dayKey(now - DAY_MS) ? pet.streak : 0;
  const meDid = dq.by.includes(me);
  const partnerDid = dq.by.some((b) => b !== me);
  const glowColor =
    partnerHere && !pet.sleeping
      ? 'rgba(255, 107, 139, 0.4)'
      : live.level >= 5
        ? 'rgba(255, 213, 138, 0.22)'
        : 'transparent';
  const nextUnlock = (() => {
    const cand = [
      ...ACCESSORIES.filter((a) => a.minLevel > live.level && a.minLevel < 99).map((a) => ({ level: a.minLevel, emoji: a.emoji })),
      ...OUTFITS.filter((a) => a.minLevel > live.level && a.minLevel < 99).map((a) => ({ level: a.minLevel, emoji: a.emoji })),
      ...FOODS.filter((f) => f.minLevel > live.level).map((f) => ({ level: f.minLevel, emoji: f.emoji })),
      ...ROOM_ITEMS.filter((r) => r.level > live.level).map((r) => ({ level: r.level, emoji: r.emoji })),
    ];
    if (!cand.length) return null;
    const lvl = Math.min(...cand.map((c) => c.level));
    return {
      level: lvl,
      emojis: cand
        .filter((c) => c.level === lvl)
        .map((c) => c.emoji)
        .join(' '),
    };
  })();

  const mood: 'happy' | 'love' | 'sleep' | 'hungry' | 'normal' | 'eat' = pet.sleeping
    ? 'sleep'
    : eatStage === 2 && room === 'kitchen'
      ? 'eat'
      : reaction === 'love'
      ? 'love'
      : reaction === 'eat'
        ? 'happy'
        : live.hunger < 30
          ? 'hungry'
          : live.happiness > 78 || partnerHere
            ? 'happy'
            : 'normal';


  /* все питомцы пары — маленькие, бегают по комнате; активный — «звезда» сцены */
  const mates: StageMate[] = slots.flatMap((sp, i) => {
    if (!sp) return [];
    const isAct = i === activeSlot;
    const pp = isAct ? pet : sp;
    const lv = computeLiveStats(pp, now);
    const gr = stageInfo(pp, now);
    const left = typeof pp.hatchAt === 'number' ? pp.hatchAt - now : 0;
    const md: Mood = isAct
      ? mood
      : pp.sleeping
        ? 'sleep'
        : lv.hunger < 30
          ? 'hungry'
          : lv.happiness > 78
            ? 'happy'
            : 'normal';
    return [
      {
        slot: i,
        pet: pp,
        egg: isEggAt(pp, now),
        eggProgress: Math.min(1, Math.max(0, 1 - left / EGG_MS)),
        stage: gr.stage.id,
        scale: (0.94 + Math.min(lv.level, 5) * 0.02) * gr.stage.scale * (isAct ? 1 : 0.86),
        mood: md,
        dirty: lv.hygiene < 35,
      },
    ];
  });

  /** тап по предмету в комнате → тот же уход, что и кнопками ниже */
  const handleSpotCall = (kind: SpotCall) => {
    if (kind === 'bath') startCare('bath');
    else if (kind === 'teeth') startCare('teeth');
    else if (kind === 'potty') handlePotty();
    else if (kind === 'sleep') handleToggleSleep();
    else if (kind === 'feed') {
      closePanels();
      setShowTreats(true);
      setRoom('kitchen');
    }
  };
  const eatingNow = eatStage > 0 && room === 'kitchen' && !pet.sleeping;
  const awakeHere = !pet.sleeping && !isEggAt(pet, now);
  const dancing = music && awakeHere && room === 'living' && !potting && !hop;
  const postman = unreadLetter && awakeHere && room === 'living';

  const statusText = pet.sleeping
    ? 'Сладко спит и набирается сил...'
    : reaction === 'love'
      ? 'Мурчит от нежности ♥'
      : reaction === 'eat'
        ? 'Ням-ням, очень вкусно!'
        : live.hunger < 30
          ? 'Проголодался и ждёт вкусняшку'
          : live.potty < 20
            ? 'Топчется на месте — хочет в туалет 🚽'
            : live.hygiene < 25
              ? 'Весь чумазый — пора мыться 🛁'
              : live.teeth < 25
                ? 'Зубки просят щётку 🪥'
                : live.energy < 25
            ? 'Устал, пора укладывать спать'
            : live.happiness < 35
              ? 'Скучает — погладь или поиграй!'
              : partnerHere
                ? 'Вы оба рядом — он сияет ✨'
                : 'Счастлив рядом с вами';

  return (
    <section className={card + ' grid gap-3'}>
      <style>{`
        @keyframes pet-dance {
          0%, 100% { transform: translate(0,0) rotate(-3.5deg) scale(1.02,0.97); animation-timing-function: cubic-bezier(.3,.7,.4,1); }
          25%      { transform: translate(-2px,-9px) rotate(-1deg) scale(0.99,1.02); animation-timing-function: cubic-bezier(.6,0,.7,.4); }
          50%      { transform: translate(0,0) rotate(3.5deg) scale(1.02,0.97); animation-timing-function: cubic-bezier(.3,.7,.4,1); }
          75%      { transform: translate(2px,-9px) rotate(1deg) scale(0.99,1.02); animation-timing-function: cubic-bezier(.6,0,.7,.4); }
        }
        @media (prefers-reduced-motion: reduce) { .pet-dancing { animation-duration: 2.4s !important; } }
        @keyframes pet-float-up {
          0% { transform: translateY(0px) scale(0.7); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateY(-58px) scale(1.2); opacity: 0; }
        }
        @keyframes pet-zzz {
          0% { transform: translate(0, 0) scale(0.75); opacity: 0; }
          30% { opacity: 0.9; }
          100% { transform: translate(14px, -34px) scale(1.15); opacity: 0; }
        }
        @keyframes pet-hop {
          0%   { transform: translateY(0) scale(1.03,.96); animation-timing-function: cubic-bezier(.2,.8,.3,1); }
          38%  { transform: translateY(-16px) scale(.98,1.03); animation-timing-function: cubic-bezier(.6,0,.8,.4); }
          72%  { transform: translateY(0) scale(1.03,.96); animation-timing-function: ease-out; }
          100% { transform: translateY(0) scale(1,1); }
        }
        @keyframes pet-glow {
          0%,100% { opacity: 0.6; transform: scale(0.94); }
          50% { opacity: 1; transform: scale(1.1); }
        }
        @keyframes pet-leave {
          0% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 0; transform: translate(70px, -50px) scale(0.55); }
        }
        @keyframes pet-pop {
          0% { transform: scale(0.82); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes pet-confetti {
          0% { transform: translateY(-12vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(112vh) rotate(360deg); opacity: 0.9; }
        }
        @keyframes bed-settle { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
        @keyframes pet-fade { 0% { opacity: 0; } 100% { opacity: 1; } }
        @keyframes pet-to-toilet {
          0% { transform: translateX(0); }
          26% { transform: translateX(108px); }
          34%, 70% { transform: translateX(108px) translateY(3px) scale(1.03, 0.94); }
          80% { transform: translateX(108px); }
          100% { transform: translateX(0); }
        }
        @keyframes walk-scroll { from { transform: translateX(0); } to { transform: translateX(-360px); } }
        @keyframes walk-drift { from { left: 108%; } to { left: -18%; } }
        @keyframes walk-bob {
          0%,100% { transform: translateY(0) rotate(-1deg); }
          50% { transform: translateY(-4px) rotate(1deg); }
        }
        @keyframes walk-snow { 0% { transform: translate(0, -10px); } 100% { transform: translate(14px, 290px); } }
        @keyframes walk-wave { 0%,100% { transform: translateX(0); } 50% { transform: translateX(-18px); } }
        @keyframes walk-spin { to { transform: rotate(360deg); } }
        @keyframes walk-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes walk-car { from { transform: translateX(420px); } to { transform: translateX(-120px); } }
        @keyframes food-eat {
          0% { transform: translateY(-150px) scale(.7); opacity: 0; }
          18% { transform: translateY(0) scale(1.15); opacity: 1; }
          24% { transform: translateY(-5px) scale(1); }
          30%, 38%, 46%, 54%, 62%, 70% { transform: translateY(-3px) scale(var(--s, 1)) rotate(-8deg); }
          34%, 42%, 50%, 58%, 66%, 74% { transform: translateY(0) scale(var(--s, 1)) rotate(8deg); }
          100% { transform: translateY(2px) scale(.15); opacity: 0; }
        }
        @keyframes walk-dust { 0% { transform: translateX(0) scale(.5); opacity: 0; } 20% { opacity: .7; } 100% { transform: translateX(-46px) translateY(-10px) scale(1.4); opacity: 0; } }
        @keyframes pet-nod { 0%,100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(6px) rotate(-3deg); } }
        @keyframes bowl-drop { 0% { transform: translateY(-120px) scale(.6); opacity: 0; } 70% { opacity: 1; } 100% { transform: translateY(0) scale(1); opacity: 1; } }
        @keyframes room-mote { 0%,100% { transform: translate(0,0); opacity: .1; } 50% { transform: translate(10px,-14px); opacity: .85; } }
        @keyframes star-shoot { 0% { transform: translate(60px,10px); opacity: 0; } 4% { opacity: 1; } 14% { transform: translate(210px,70px); opacity: 0; } 100% { transform: translate(210px,70px); opacity: 0; } }
        @keyframes bath-bubble { 0% { transform: translateY(0) scale(.5); opacity: 0; } 20% { opacity: .9; } 100% { transform: translateY(-46px) scale(1.15); opacity: 0; } }
        @keyframes pet-shake { 0%,100% { transform: rotate(0); } 15% { transform: rotate(-9deg); } 30% { transform: rotate(9deg); } 45% { transform: rotate(-7deg); } 60% { transform: rotate(7deg); } 75% { transform: rotate(-3deg); } }
        @keyframes bath-drop { 0% { transform: translateY(0); opacity: 0; } 20% { opacity: 1; } 100% { transform: translateY(150px); opacity: 0; } }
      `}</style>

      {/* не перекрываем праздничные окна («Вылупился!», новый уровень) */}
      {!celebrate && !release && <PageGuide page="pets" />}
      {!celebrate && !release && <PetSwitcher slots={slots} active={activeSlot} now={now} onSelect={selectSlot} onAdd={() => setAdding(true)} />}

      {/* Шапка: имя + уровень дружбы + настройки */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate font-hand text-3xl text-coral">{pet.name}</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-[11px] font-bold text-gold ring-1 ring-gold/35">
              <Sparkles size={11} />
              <span>Ур. {live.level}</span>
            </span>
            <span
              title={grow.nextIn != null ? `Следующая стадия через ${fmtLeft(grow.nextIn)}` : 'Совсем взрослый'}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-lilac/80 ring-1 ring-white/15"
            >
              {grow.stage.emoji} {grow.stage.label}
              {grow.nextIn != null && <span className="text-lilac/50">· {fmtLeft(grow.nextIn)}</span>}
            </span>
          </div>
          <p className="text-[11px] text-lilac/65">{statusText}</p>
          <div className="mt-1 flex items-center gap-1.5 text-[10px]">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-emerald-300 ring-1 ring-emerald-400/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Ты
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ring-1 ${
                partnerHere
                  ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30'
                  : 'bg-white/5 text-lilac/40 ring-white/10'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${partnerHere ? 'bg-emerald-400' : 'bg-lilac/30'}`} />
              Половинка{partnerHere ? ' здесь' : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditName(pet.name);
            const open = !showCustom;
            closePanels();
            setShowCustom(open);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-lilac/75 ring-1 ring-white/15 transition hover:bg-white/10 active:scale-95"
          title="Имя, окрас и настройки"
        >
          {showCustom ? <X size={15} /> : <Settings2 size={15} />}
        </button>
      </div>

      {/* Прогресс уровня привязанности */}
      <div className="grid gap-1">
        <div className="flex justify-between text-[10px] text-lilac/50">
          <span>Привязанность пары</span>
          <span>{live.levelPct} / 100 XP</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-coral via-[#FF9E7D] to-gold transition-all duration-500"
            style={{ width: `${live.levelPct}%` }}
          />
        </div>
        {nextUnlock && (
          <p className="text-[10px] text-lilac/40">
            Уровень {nextUnlock.level} откроет: {nextUnlock.emojis}
          </p>
        )}
      </div>

      {/* Панель кастомизации и аксессуаров */}
      {showCustom && (
        <div className="grid gap-3 rounded-2xl bg-ink/70 p-3 ring-1 ring-white/15">
          <div className="flex items-center gap-2">
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={18}
              className="w-full rounded-xl bg-black/35 px-3 py-1.5 text-sm text-lilac outline-none ring-1 ring-white/15 focus:ring-gold/60"
            />
            <button
              type="button"
              onClick={() => {
                const clean = editName.trim();
                if (!clean || clean === pet.name) return;
                act((p) => ({ ...p, name: clean, logs: addLog(p.logs, me, `переименовал(а) в ${clean}`) }));
              }}
              className="flex items-center gap-1 rounded-xl bg-gold/20 px-3 py-1.5 text-xs font-semibold text-gold ring-1 ring-gold/40 active:scale-95"
            >
              <Check size={13} />
              <span>Имя</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              {(Object.keys(COATS) as CoatId[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => act((p) => ({ ...p, coat: c }))}
                  style={{ backgroundColor: COATS[c].swatch }}
                  className={`h-6 w-6 rounded-full ${
                    pet.coat === c ? 'ring-2 ring-gold ring-offset-2 ring-offset-ink' : 'opacity-75'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowCustom(false);
                setRelease('ask');
              }}
              className="flex items-center gap-1 text-[11px] text-lilac/60 hover:text-coral"
            >
              <span>🕊️</span>
              <span>Отпустить на волю</span>
            </button>
          </div>
        </div>
      )}

      {/* ───── КОМНАТЫ ДОМА ───── */}
      <div className="grid grid-cols-4 gap-1.5">
        {ROOMS.map((r) => {
          const active = room === r.id;
          const alert = (r.id === 'bath' && (pet.mess > 0 || live.hygiene < 30 || live.potty < 25 || live.teeth < 30)) || (r.id === 'kitchen' && freshNotes > 0);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoom(r.id)}
              className={`relative flex items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] ring-1 transition active:scale-95 ${
                active ? 'bg-gold/20 font-semibold text-gold ring-gold/45' : 'bg-white/5 text-lilac/70 ring-white/10'
              }`}
            >
              <span>{r.emoji}</span>
              <span>{r.label}</span>
              {alert && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-ink" />}
            </button>
          );
        })}
      </div>

      {/* ───── КОМНАТА С ПИТОМЦАМИ (интерактивная) ───── */}
      <div
        style={{
          aspectRatio: `${SCENE_W} / ${SCENE_H}`,
          width: 'min(100%, 36rem)',
          background: pet.sleeping
            ? 'radial-gradient(120% 105% at 50% 0%, rgba(99, 102, 241, 0.28) 0%, rgba(22, 16, 44, 0.96) 65%, rgba(14, 10, 26, 1) 100%)'
            : 'radial-gradient(120% 105% at 50% 0%, rgba(255, 196, 120, 0.26) 0%, rgba(44, 27, 68, 0.92) 64%, rgba(21, 14, 36, 0.98) 100%)',
        }}
        className="relative mx-auto cursor-pointer overflow-hidden rounded-3xl ring-1 ring-white/15 select-none"
      >
        <RoomScene
          ny={isNewYear()}
          count={mates.length}
          room={room}
          level={live.level}
          night={night}
          sleeping={pet.sleeping}
          full={live.hunger > 50}
          loo={LOO[pet.species]}
          mess={pet.mess}
          puddle={live.potty <= 3}
          onClean={handleCleanMess}
          onPuddle={handlePuddle}
          weather={wx?.kind ?? null}
          frameSrc={frame.src}
          onFrame={frame.count > 1 ? frame.next : undefined}
          notes={notesLive}
          freshNotes={freshNotes}
          onFridge={openFridge}
          dreamClouds={dreamClouds}
        />

        {/* Погода за окном: тап — переключить город */}
        {wx && (room === 'living' || room === 'kitchen') && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (cityCount > 1) setCityIdx((i) => i + 1);
            }}
            className="absolute top-3 right-3.5 z-10 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] text-lilac/80 ring-1 ring-white/10 active:scale-95"
          >
            {WX_EMOJI[wx.kind]} {wx.city} {wx.temp > 0 ? `+${wx.temp}` : wx.temp}°
          </button>
        )}
        {dancing && <MusicNotes />}

        {potting && (
          <div className="pointer-events-none absolute top-[4.2rem] right-3 z-20" style={{ animation: 'pet-pop 0.3s ease-out' }}>
            <div className="rounded-2xl rounded-br-sm bg-white/90 px-2.5 py-1.5 text-[11px] font-medium text-[#2A1B24] shadow-lg">Не подглядывай! 🙈</div>
          </div>
        )}

        {/* Свечение: пара рядом / высокий уровень */}
        <div className="pointer-events-none absolute top-[56%] left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className="h-44 w-44 rounded-full blur-3xl"
            style={{ background: glowColor, animation: 'pet-glow 3.2s ease-in-out infinite' }}
          />
        </div>

        {/* Подсказка */}
        <span className="pointer-events-none absolute top-3 left-3.5 z-10 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] text-lilac/70 ring-1 ring-white/10">
          {pet.sleeping ? 'Нажми, чтобы разбудить' : 'Тапай по комнате и вещам ✨'}
        </span>

        <Playroom
          ref={stageRef}
          room={room}
          mates={mates}
          activeSlot={activeSlot}
          lying={false}
          ny={isNewYear()}
          squish={squish}
          hop={hop}
          potting={potting}
          eatStage={eatingNow ? eatStage : 0}
          bowlFood={bowlFood}
          dancing={dancing}
          postman={
            postman ? (
              <PostmanLetter
                onOpen={() => {
                  if (onOpenLetters) onOpenLetters();
                  else {
                    window.dispatchEvent(new CustomEvent('pet:open-letters'));
                    flash('Письмо ждёт тебя на главной 💌');
                  }
                }}
              />
            ) : null
          }
          bubbles={bubbles}
          toy={SPECIES_META[pet.species].toy}
          accessoryOverride={postman ? 'cap' : undefined}
          onTapPet={(sl, x) => (sl === activeSlot ? handlePet(x) : selectSlot(sl))}
          onTapSleeping={(x) => handlePet(x)}
          onCall={handleSpotCall}
        />

        {/* Тосты: что делает половинка, награды */}
        {toast && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex justify-center px-3">
            <div
              key={toast.id}
              style={{ animation: 'pet-pop 0.25s ease-out' }}
              className="rounded-full bg-ink/85 px-3 py-1.5 text-xs font-medium text-lilac ring-1 ring-gold/40 backdrop-blur"
            >
              {toast.text}
            </div>
          </div>
        )}
      </div>

      {/* ───── 3 ПОКАЗАТЕЛЯ ───── */}
      <div className="grid grid-cols-3 gap-2">
        <StatPill
          icon="🍖"
          label="Сытость"
          value={live.hunger}
          barClass="bg-gradient-to-r from-amber-400 to-gold"
        />
        <StatPill
          icon="💖"
          label="Счастье"
          value={live.happiness}
          barClass="bg-gradient-to-r from-coral to-pink-400"
        />
        <StatPill
          icon="⚡"
          label="Бодрость"
          value={live.energy}
          barClass="bg-gradient-to-r from-sky-400 to-indigo-400"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <StatPill icon="🛁" label="Чистота" value={live.hygiene} barClass="bg-gradient-to-r from-cyan-300 to-sky-400" />
        <StatPill icon="🚽" label="Туалет" value={live.potty} barClass="bg-gradient-to-r from-lime-300 to-emerald-400" />
        <StatPill icon="🦷" label="Зубки" value={live.teeth} barClass="bg-gradient-to-r from-slate-100 to-teal-200" />
      </div>

      {/* ───── КУХНЯ: ВЫБОР ЕДЫ ───── */}
      {showTreats && <FoodPanel species={pet.species} level={live.level} tab={foodTab} setTab={setFoodTab} onFeed={handleFeed} />}

      {showWardrobe && (
        <WardrobePanel
          pet={pet}
          level={live.level}
          onOutfit={(id) => {
            spawnBurst('✨', 3);
            act((p) => ({ ...p, outfit: id }));
          }}
          onAccessory={(id) => {
            spawnBurst('✨', 3);
            act((p) => ({ ...p, accessory: id }));
          }}
        />
      )}

      {showWalks && <WalkPicker pet={pet} partnerLoc={invite?.kind === 'walk' ? (invite.loc ?? null) : null} onGo={startWalk} />}

      {showGames && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ink/65 p-2.5 ring-1 ring-gold/30">
          {GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => launchGame(g.id)}
              className="flex items-center gap-2 rounded-xl bg-white/5 p-2 text-left ring-1 ring-white/10 transition hover:bg-white/10 active:scale-95"
            >
              <span className="text-2xl">{g.emoji}</span>
              <span className="grid">
                <span className="text-xs font-semibold text-lilac">{g.title}</span>
                <span className="text-[10px] text-lilac/55">{g.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* ───── ПРИГЛАШЕНИЕ ОТ ПОЛОВИНКИ ───── */}
      {invite && (
        <div
          style={{ animation: 'pet-pop 0.25s ease-out' }}
          className="flex items-center justify-between gap-2 rounded-2xl bg-coral/15 px-3 py-2 text-xs text-lilac ring-1 ring-coral/40"
        >
          <span>
            💞 Половинка зовёт{' '}
            {invite.kind === 'hug'
              ? 'обниматься'
              : invite.kind === 'play'
                ? 'играть'
                : `гулять: ${invite.loc ? WALK_BY[invite.loc].emoji + ' ' + WALK_BY[invite.loc].title : ''}`}
            !
          </span>
          <button
            type="button"
            onClick={() => (invite.kind === 'hug' ? handleHug() : invite.kind === 'play' ? startPlay() : startWalk(invite.loc ?? 'park'))}
            className="shrink-0 rounded-xl bg-coral px-3 py-1 font-semibold text-ink active:scale-95"
          >
            Присоединиться
          </button>
        </div>
      )}

      {/* ───── КНОПКИ ЗАБОТЫ ───── */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => handlePet()}
          className="grid justify-items-center gap-1 rounded-2xl bg-coral/15 px-0.5 py-2.5 text-[11px] font-medium text-coral ring-1 ring-coral/35 transition active:scale-95"
        >
          <Heart size={16} className="fill-coral/40" />
          <span>Погладить</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const open = !showTreats;
            closePanels();
            setShowTreats(open);
            if (open) setRoom('kitchen');
          }}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            showTreats
              ? 'bg-gold/25 text-gold ring-gold/50'
              : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          <Utensils size={16} />
          <span>Покормить</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const open = !showGames;
            closePanels();
            setShowGames(open);
            if (open) setRoom('living');
          }}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            showGames ? 'bg-gold/25 text-gold ring-gold/50' : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          <Gamepad2 size={16} />
          <span>Поиграть</span>
        </button>

        <button
          type="button"
          onClick={handleHug}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            partnerHere
              ? 'bg-coral/25 text-coral ring-coral/60'
              : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          <HeartHandshake size={16} />
          <span>Обнять</span>
        </button>

        <button
          type="button"
          onClick={handleToggleSleep}
          className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
            pet.sleeping
              ? 'bg-indigo-500/25 text-indigo-200 ring-indigo-400/45'
              : 'bg-white/5 text-lilac/85 ring-white/15'
          }`}
        >
          {pet.sleeping ? <Sun size={16} /> : <Moon size={16} />}
          <span>{pet.sleeping ? 'Разбудить' : 'Спать'}</span>
        </button>
      </div>

      {/* ───── ОБЯЗАТЕЛЬНЫЕ ДЕЛА: утро / перед сном ───── */}
      {(() => {
        const ph = routinePhase(now);
        if (!ph || pet.sleeping) return null;
        if (ph === 'e' && hour < 19 && hour >= 5) return null;
        const miss = routineMissing(pet, ph, now);
        if (!miss.length) return null;
        return (
          <div className="flex items-center gap-2 rounded-2xl bg-gold/10 px-3 py-2 ring-1 ring-gold/35">
            <span className="text-lg">{ph === 'm' ? '☀️' : '🌙'}</span>
            <span className="min-w-0 flex-1 text-[11px] leading-tight text-lilac/90">
              {ph === 'm' ? 'Утренние дела' : 'Перед сном'}: {miss.includes('bath') ? 'умыться' : ''}{miss.length > 1 ? ' и ' : ''}{miss.includes('teeth') ? 'зубки' : ''}
            </span>
            {miss.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => startCare(k, true)}
                className="rounded-full bg-gold/25 px-2.5 py-1 text-[11px] font-semibold text-gold ring-1 ring-gold/45 active:scale-95"
              >
                {k === 'bath' ? '🛁 Умыть' : '🪥 Зубки'}
              </button>
            ))}
          </div>
        );
      })()}

      {/* ───── УХОД И ПРОГУЛКИ ───── */}
      <div className="grid grid-cols-5 gap-1.5">
        {(
          [
            ['🛁', 'Купать', () => startCare('bath'), false],
            ['🪥', 'Зубки', () => startCare('teeth'), false],
            ['🚽', 'Туалет', handlePotty, potting],
            [
              '🌳',
              'Гулять',
              () => {
                const open = !showWalks;
                closePanels();
                setShowWalks(open);
              },
              showWalks,
            ],
            [
              '👕',
              'Гардероб',
              () => {
                const open = !showWardrobe;
                closePanels();
                setShowWardrobe(open);
              },
              showWardrobe,
            ],
          ] as [string, string, () => void, boolean][]
        ).map(([emoji, label, fn, on]) => (
          <button
            key={label}
            type="button"
            onClick={fn}
            className={`grid justify-items-center gap-1 rounded-2xl px-0.5 py-2.5 text-[11px] font-medium ring-1 transition active:scale-95 ${
              on ? 'bg-gold/25 text-gold ring-gold/50' : 'bg-white/5 text-lilac/85 ring-white/15'
            }`}
          >
            <span className="text-base leading-none">{emoji}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ───── ЗАПИСКИ И ОТКРЫТКИ ───── */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={openFridge}
          className="relative flex items-center justify-center gap-1.5 rounded-2xl bg-white/5 px-2 py-2 text-[11px] font-medium text-lilac/85 ring-1 ring-white/15 transition active:scale-95"
        >
          <span className="text-base leading-none">🧲</span>
          <span>Записки{notesLive.length ? ` (${notesLive.length})` : ''}</span>
          {freshNotes > 0 && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-ink" />}
        </button>
        <button
          type="button"
          onClick={() => setCardsOpen(true)}
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-white/5 px-2 py-2 text-[11px] font-medium text-lilac/85 ring-1 ring-white/15 transition active:scale-95"
        >
          <span className="text-base leading-none">🗺️</span>
          <span>Открытки{cards.length ? ` (${cards.length})` : ''}</span>
        </button>
      </div>

      {/* ───── ЗАДАНИЯ ДНЯ (общие на двоих) + НАГРАДЫ ───── */}
      <div className="grid gap-2 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-lilac/60">🎁 Задания дня — на двоих</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold ring-1 ring-gold/30">
            <Flame size={11} />
            {streakNow} дн
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {QUEST_ROWS.map((q) => {
            const goal = QUEST_GOALS[q.key];
            const v = Math.min(dq[q.key], goal);
            const ok = v >= goal;
            return (
              <div
                key={q.key}
                className={`grid gap-1 rounded-xl p-2 ring-1 ${
                  ok ? 'bg-emerald-400/15 ring-emerald-400/35' : 'bg-white/5 ring-white/10'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-lilac/80">
                  <span>{ok ? '✅' : q.emoji}</span>
                  <span className="font-bold tabular-nums">
                    {v}/{goal}
                  </span>
                </div>
                <span className="text-[10px] text-lilac/60">{q.label}</span>
                <div className="h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gold transition-all duration-500"
                    style={{ width: `${(v / goal) * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[10px] text-lilac/50">
          {dq.done
            ? `🎉 Награда получена!${dq.by.length >= 2 ? ' Справились вместе 💞' : ''}`
            : 'Награда: 30 XP, а если заботятся оба — 60 💞'}
          {' · '}Ты {meDid ? '✅' : '⏳'} · Половинка {partnerDid ? '✅' : '⏳'}
        </p>

        <button
          type="button"
          onClick={() => setShowAch((v) => !v)}
          className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-lilac/60"
        >
          <span className="flex items-center gap-1.5">
            <Trophy size={12} className="text-gold" />
            Награды {pet.ach.length}/{ACHIEVEMENTS.length}
          </span>
          <span className="text-lilac/40">{showAch ? 'скрыть' : 'показать'}</span>
        </button>

        {showAch && (
          <div className="grid grid-cols-4 gap-1.5">
            {ACHIEVEMENTS.map((a) => {
              const has = pet.ach.includes(a.id);
              return (
                <div
                  key={a.id}
                  className={`grid justify-items-center gap-0.5 rounded-xl py-2 text-center ring-1 ${
                    has ? 'bg-gold/15 ring-gold/35' : 'bg-black/25 opacity-50 ring-white/10 grayscale'
                  }`}
                >
                  <span className="text-xl">{a.emoji}</span>
                  <span className="px-1 text-[9px] leading-tight text-lilac/80">{a.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ───── ДНЕВНИК ЗАБОТЫ ПАРЫ ───── */}
      {pet.logs.length > 0 && (
        <div className="grid gap-1.5 rounded-2xl bg-ink/45 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-lilac/60">
            <Crown size={12} className="text-gold" />
            <span>Дневник заботы</span>
          </div>
          <div className="grid gap-1">
            {pet.logs.slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-lilac/80">
                  <span className="font-semibold text-coral">{item.by === me ? 'Ты' : 'Половинка'}</span>{' '}
                  {item.text}
                </span>
                <span className="shrink-0 text-[10px] text-lilac/40">{fmtAgo(item.at, now)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ───── МИНИ-ИГРА НА ВЕСЬ ЭКРАН ───── */}
      {(playing || result || other || care || walk || walkRes) && (
        <Portal>
          <div
            className="fixed inset-0 z-[90] grid place-items-center bg-black/75 px-4 backdrop-blur-sm"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {!walk && (
            <button
              type="button"
              onClick={closeGame}
              aria-label="Выйти из игры"
              style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
              className="absolute right-4 rounded-full bg-white/10 p-2 text-lilac/80 ring-1 ring-white/20 active:scale-90"
            >
              <X size={18} />
            </button>
            )}
            {care ? (
              <div className="w-full max-w-sm">
                {care === 'bath' && (
                  <BathGame
                    species={pet.species}
                    coat={pet.coat}
                    accessory={pet.accessory}
                    outfit={pet.outfit}
                    dirty={live.hygiene < 60}
                    onDone={finishCare}
                  />
                )}
                {care === 'teeth' && <TeethGame teeth={live.teeth} species={pet.species} coat={pet.coat} accessory={pet.accessory} onDone={finishCare} />}
              </div>
            ) : walk ? (
              <div className="w-full max-w-sm">
                <WalkGame
                  walk={WALK_BY[walk.id]}
                  species={pet.species}
                  coat={pet.coat}
                  accessory={pet.accessory}
                  outfit={pet.outfit}
                  tod={todOf(hour)}
                  needPotty={live.potty < 70}
                  duo={walk.duo}
                  finds={findsOf(walk.id)
                    .map((f) => f.id)
                    .filter((id) => !pet.found.includes(id))}
                  onDone={finishWalk}
                  onCancel={() => setWalk(null)}
                />
              </div>
            ) : walkRes ? (
              <div
                style={{ animation: 'pet-pop 0.3s ease-out' }}
                className="w-full max-w-xs rounded-3xl bg-[#1E1430] p-5 text-center ring-1 ring-white/15"
              >
                <p className="font-hand text-4xl text-coral">Отличная прогулка!</p>
                <p className="mt-0.5 text-xs text-lilac/60">
                  {WALK_BY[walkRes.loc].emoji} {WALK_BY[walkRes.loc].title}
                </p>
                <div className="my-2 text-3xl">{walkRes.stars ? '⭐'.repeat(walkRes.stars) : '🙂'}</div>
                <p className="text-sm text-lilac">
                  Встреч и находок: <b className="text-gold">{walkRes.score}</b>
                </p>
                {walkRes.found && (
                  <p className="mt-1 rounded-xl bg-gold/15 px-2 py-1 text-xs text-gold ring-1 ring-gold/30">
                    🎁 Нашли: {itemLabel(walkRes.found)} — смотри в гардеробе!
                  </p>
                )}
                {walkRes.cozy && <p className="mt-1 text-xs text-coral">👗 {WALK_BY[walkRes.loc].cozyText} +настроение</p>}
                {walkRes.loc === 'winter' && !walkRes.cozy && (
                  <p className="mt-1 text-xs text-sky-300">🥶 Было прохладно — в следующий раз оденьте потеплее</p>
                )}
                {walkRes.loc === 'fair' && <p className="mt-1 text-[11px] text-lilac/60">🦷 Сладости с ярмарки чуть испортили зубки</p>}
                {walkRes.duo && <p className="mt-1 text-xs text-coral">Гуляли вместе — бонус за дуэт 💞</p>}
                {lastCard && lastCard.loc === walkRes.loc && (
                  <div className="mt-3 text-left">
                    <p className="mb-1 text-center text-xs font-semibold text-gold">💌 Малыш принёс открытку!</p>
                    <PostcardView card={lastCard} />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setWalkRes(null)}
                  className="mt-4 w-full rounded-2xl bg-gradient-to-r from-coral to-[#FF9472] py-2.5 text-sm font-bold text-ink active:scale-[0.98]"
                >
                  Домой 🏠
                </button>
              </div>
            ) : other ? (
              <div className="w-full max-w-sm">
                {other === 'cups' && <CupsGame treat={meta.treats[0].emoji} onDone={endOther} />}
                {other === 'memory' && <MemoryGame onDone={endOther} />}
                {other === 'rain' && <RainGame good={meta.treats.map((t) => t.emoji)} onDone={endOther} />}
              </div>
            ) : playing ? (
              <div className="w-full max-w-sm">
                <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gold">
                  <span>
                    {meta.toy} Очки: {score}
                  </span>
                  {combo >= 4 && <span className="text-coral">Комбо ×{1 + Math.min(2, Math.floor(combo / 4))}</span>}
                  <span>{Math.max(0, playLeft)}с</span>
                </div>
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-coral to-gold transition-all duration-1000 ease-linear"
                    style={{ width: `${(Math.max(0, playLeft) / PLAY_SECONDS) * 100}%` }}
                  />
                </div>
                <div
                  onPointerDown={missTap}
                  style={{
                    background:
                      'radial-gradient(120% 105% at 50% 0%, rgba(255, 196, 120, 0.26) 0%, rgba(44, 27, 68, 0.95) 64%, rgba(21, 14, 36, 1) 100%)',
                  }}
                  className="relative h-[22rem] touch-manipulation overflow-hidden rounded-3xl ring-1 ring-white/20 select-none"
                >
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 origin-bottom scale-75">
                    <CutePetAvatar
                      species={pet.species}
                      coat={pet.coat}
                      accessory={pet.accessory}
                      outfit={pet.outfit}
                      mood="happy"
                      squish={false}
                    />
                  </div>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      hitToy();
                    }}
                    style={{ left: `${toyPos.x}%`, top: `${toyPos.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-3 shadow-lg ring-2 transition-all duration-200 active:scale-75 ${
                      golden
                        ? 'bg-amber-300/25 text-4xl ring-amber-300'
                        : 'bg-white/15 text-3xl ring-gold/60'
                    }`}
                  >
                    {golden ? '🌟' : meta.toy}
                  </button>
                </div>
                <p className="mt-2 text-center text-[11px] text-lilac/60">
                  {Date.now() - partnerAt.current.play < 20_000
                    ? 'Половинка тоже играет — будет бонус за игру вдвоём 💞'
                    : 'Лови игрушку! 🌟 даёт x3, комбо растёт, если не мазать'}
                </p>
              </div>
            ) : (
              result && (
                <div
                  style={{ animation: 'pet-pop 0.3s ease-out' }}
                  className="w-full max-w-xs rounded-3xl bg-[#1E1430] p-5 text-center ring-1 ring-white/15"
                >
                  <p className="font-hand text-4xl text-coral">{result.record ? 'Новый рекорд!' : 'Отлично!'}</p>
                  <div className="my-2 text-3xl">{result.stars ? '⭐'.repeat(result.stars) : '🙂'}</div>
                  <p className="text-sm text-lilac">
                    Очков: <b className="text-gold">{result.score}</b> · рекорд пары{' '}
                    <b className="text-gold">{Math.max(pet.best, result.score)}</b>
                  </p>
                  {result.duo && <p className="mt-1 text-xs text-coral">Играли вместе — бонус за дуэт 💞</p>}
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="mt-4 w-full rounded-2xl bg-gradient-to-r from-coral to-[#FF9472] py-2.5 text-sm font-bold text-ink active:scale-[0.98]"
                  >
                    Ура!
                  </button>
                </div>
              )
            )}
          </div>
        </Portal>
      )}

      {/* ───── ОТПУСТИТЬ ПИТОМЦА ───── */}
      {release && (
        <Portal>
          <div className="fixed inset-0 z-[96] grid place-items-center bg-black/75 px-6 backdrop-blur-sm">
            <div
              style={{ animation: 'pet-pop 0.3s ease-out' }}
              className="w-full max-w-xs rounded-3xl bg-[#1E1430] p-6 text-center ring-1 ring-white/15"
            >
              <div
                className="-my-3 origin-center scale-75"
                style={release === 'bye' ? { animation: 'pet-leave 2.2s ease-in forwards' } : undefined}
              >
                <CutePetAvatar
                  species={pet.species}
                  coat={pet.coat}
                  accessory={pet.accessory}
                      outfit={pet.outfit}
                  mood={release === 'bye' ? 'happy' : 'normal'}
                  squish={false}
                />
              </div>
              {release === 'ask' ? (
                <>
                  <p className="font-hand text-4xl text-coral">Отпустить {pet.name}?</p>
                  <p className="mt-2 text-xs leading-relaxed text-lilac/70">
                    Он убежит на волю у вас обоих. Уровень, комната и награды пропадут, а вы сможете выбрать нового малыша.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRelease(null)}
                      className="rounded-2xl bg-white/10 py-2.5 text-sm font-semibold text-lilac ring-1 ring-white/15 active:scale-95"
                    >
                      Оставить
                    </button>
                    <button
                      type="button"
                      onClick={doRelease}
                      className="rounded-2xl bg-coral py-2.5 text-sm font-bold text-ink active:scale-95"
                    >
                      Отпустить
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-hand text-4xl text-gold">Беги, {pet.name}…</p>
                  <p className="mt-2 text-xs text-lilac/70">Спасибо, что был с вами 🕊️</p>
                </>
              )}
            </div>
          </div>
        </Portal>
      )}

      {/* ───── ПРАЗДНИК: новый уровень ───── */}
      {celebrate && (
        <Portal>
          <div
            onClick={() => setCelebrate(null)}
            className="fixed inset-0 z-[95] grid place-items-center overflow-hidden bg-black/70 px-6 backdrop-blur-sm"
          >
            {Array.from({ length: 22 }, (_, i) => (
              <span
                key={i}
                className="pointer-events-none absolute top-0 text-2xl"
                style={{
                  left: `${(i * 37) % 100}%`,
                  animation: `pet-confetti ${2.4 + (i % 5) * 0.35}s linear ${(i % 7) * 0.15}s infinite`,
                }}
              >
                {['🎉', '✨', '💖', '⭐', '🎊'][i % 5]}
              </span>
            ))}
            <div
              style={{ animation: 'pet-pop 0.35s ease-out' }}
              className="relative w-full max-w-xs rounded-3xl bg-[#1E1430] p-6 text-center ring-1 ring-gold/40"
            >
              <div className="-my-3 origin-center scale-75">
                <CutePetAvatar
                  species={pet.species}
                  coat={pet.coat}
                  accessory={pet.accessory}
                      outfit={pet.outfit}
                  mood="love"
                  squish={false}
                />
              </div>
              <p className="font-hand text-5xl text-gold">{celebrate.title}</p>
              <p className="mt-1 text-sm text-lilac/80">{celebrate.sub}</p>
              <p className="mt-3 text-[11px] text-lilac/45">Нажми, чтобы закрыть</p>
            </div>
          </div>
        </Portal>
      )}
      {fridgeOpen && (
        <FridgePanel me={me} notes={notesLive} now={now} busy={fridgeBusy} onAdd={(t, c) => void stickNote(t, c)} onRemove={(id) => void tearNote(id)} onClose={() => setFridgeOpen(false)} />
      )}
      {cardsOpen && <CardsAlbum cards={cards} onClose={() => setCardsOpen(false)} />}
    </section>
  );
}
