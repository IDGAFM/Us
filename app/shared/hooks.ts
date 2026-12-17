import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from '../../lib/supabase';

const ROOM_CHANNEL_NAME = 'room:couple-space';
const WATCHED_TABLES = ['settings', 'photos', 'moods', 'songs'] as const;

// Логические «подписки», которые лежат внутри таблицы settings.
// Любое изменение settings из БД (postgres_changes) будит и их — это надёжнее одного broadcast.
const SETTINGS_ALIASES = ['pixel_progress'] as const;

type TableListener = () => void;
export type PulsePayload = { from: string; at: number };
type PulseListener = (payload: PulsePayload) => void;

class CoupleRoomSocket {
  private channel: RealtimeChannel | null = null;
  private listeners = new Map<string, Set<TableListener>>();
  private pulseListeners = new Set<PulseListener>();
  private refCount = 0;
  private visibilityBound = false;
  private reconnecting = false;
  private hiddenAt = 0;

  subscribeTable(table: string, cb: TableListener): () => void {
    let set = this.listeners.get(table);
    if (!set) {
      set = new Set();
      this.listeners.set(table, set);
    }
    set.add(cb);
    this.refCount++;

    this.ensureConnected();
    this.bindLifecycle();

    return () => {
      set?.delete(cb);
      if (set && set.size === 0) {
        this.listeners.delete(table);
      }
      this.refCount = Math.max(0, this.refCount - 1);
      if (this.refCount === 0) {
        this.teardown();
      }
    };
  }

  onPulse(cb: PulseListener): () => void {
    this.pulseListeners.add(cb);
    this.refCount++;
    this.ensureConnected();
    this.bindLifecycle();

    return () => {
      this.pulseListeners.delete(cb);
      this.refCount = Math.max(0, this.refCount - 1);
      if (this.refCount === 0) {
        this.teardown();
      }
    };
  }

  sendPulse(from: string) {
    if (!this.channel) this.ensureConnected();
    this.channel
      ?.send({
        type: 'broadcast',
        event: 'live_pulse',
        payload: { from, at: Date.now() },
      })
      .catch(() => {});
  }

  private fire(table: string) {
    const set = this.listeners.get(table);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  }

  private notifyTable(table: string) {
    this.fire(table);
    if (table === 'settings') {
      for (const alias of SETTINGS_ALIASES) this.fire(alias);
    }
  }

  private notifyAll() {
    Array.from(this.listeners.keys()).forEach((table) => this.fire(table));
  }

  private createChannel(): RealtimeChannel {
    const ch = sb.channel(ROOM_CHANNEL_NAME, {
      config: { broadcast: { ack: false } },
    });

    for (const tbl of WATCHED_TABLES) {
      ch.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tbl },
        () => this.notifyTable(tbl)
      );
    }

    ch.on('broadcast', { event: 'room_sync' }, (payload) => {
      const targetTable = payload?.payload?.table as string | undefined;
      if (targetTable) this.notifyTable(targetTable);
      else this.notifyAll();
    });

    ch.on('broadcast', { event: 'live_pulse' }, (payload) => {
      const data = payload?.payload as PulsePayload | undefined;
      if (!data?.from) return;
      this.pulseListeners.forEach((fn) => {
        try {
          fn({ from: data.from, at: data.at || Date.now() });
        } catch {}
      });
    });

    ch.subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (this.refCount > 0 && document.visibilityState === 'visible') {
          void this.reconnect('all');
        }
      }
    });

    return ch;
  }

  private ensureConnected() {
    if (this.channel) return;
    this.channel = this.createChannel();
  }

  async reconnect(syncTable: string | 'all' = 'all') {
    if (this.reconnecting || this.refCount === 0) return;
    this.reconnecting = true;
    try {
      if (this.channel) {
        const old = this.channel;
        this.channel = null;
        await sb.removeChannel(old).catch(() => {});
      }
      this.channel = this.createChannel();
      if (syncTable === 'all') this.notifyAll();
      else this.notifyTable(syncTable);
    } finally {
      this.reconnecting = false;
    }
  }

  broadcastSync(table?: string) {
    if (!this.channel) this.ensureConnected();
    this.channel
      ?.send({
        type: 'broadcast',
        event: 'room_sync',
        payload: { table, at: Date.now() },
      })
      .catch(() => {});
  }

  private handleVisibility = () => {
    if (document.visibilityState === 'hidden') {
      this.hiddenAt = Date.now();
      return;
    }
    if (this.refCount > 0) {
      const state = this.channel?.state;
      if (!this.channel || state === 'closed' || state === 'errored') {
        void this.reconnect('all');
      } else if (Date.now() - this.hiddenAt > 30_000) {
        // коротко свернули и вернулись, канал жив: ничего не пропущено, лишний раз базу не дёргаем
        this.notifyAll();
      }
    }
  };

  private handleOnline = () => {
    if (this.refCount > 0 && document.visibilityState === 'visible') {
      void this.reconnect('all');
    }
  };

  private bindLifecycle() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('online', this.handleOnline);
  }

  private teardown() {
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility);
      window.removeEventListener('online', this.handleOnline);
      this.visibilityBound = false;
    }
    if (this.channel) {
      const old = this.channel;
      this.channel = null;
      void sb.removeChannel(old).catch(() => {});
    }
  }
}

export const roomSocket = new CoupleRoomSocket();

/** «Сейчас» с настраиваемой частотой. Секундный тик (по умолчанию) нужен только мелким часам, не целым экранам. */
export function useNow(intervalMs = 1000) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setN(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return n;
}

export function useLive<T>(table: string, fetcher: () => Promise<T>, init: T) {
  const [v, setV] = useState<T>(init);
  const seqRef = useRef(0);
  const aliveRef = useRef(true);

  const reload = useCallback(() => {
    // Применяем только самый свежий ответ: старый запрос не должен затереть новый
    const id = ++seqRef.current;
    return fetcher().then((res) => {
      if (aliveRef.current && id === seqRef.current) setV(res);
    });
  }, []); // eslint-disable-line

  useEffect(() => {
    aliveRef.current = true;
    void reload();
    // Одно изменение приходит дважды (postgres_changes + broadcast), а при рисовании событий много:
    // склеиваем всё, что пришло в пределах 400 мс, в один запрос.
    let t: ReturnType<typeof setTimeout> | undefined;
    const unsub = roomSocket.subscribeTable(table, () => {
      clearTimeout(t);
      t = setTimeout(() => void reload(), 400);
    });
    // Pull-to-refresh шлёт 'us:refresh': перечитываем всё, что сейчас на экране
    const onRefresh = () => void reload();
    window.addEventListener('us:refresh', onRefresh);
    return () => {
      aliveRef.current = false;
      clearTimeout(t);
      window.removeEventListener('us:refresh', onRefresh);
      unsub();
    };
  }, [table, reload]);

  return [v, reload] as const;
}