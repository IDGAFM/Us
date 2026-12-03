import { useCallback, useEffect, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from '../../lib/supabase';

const ROOM_CHANNEL_NAME = 'room:couple-space';
const WATCHED_TABLES = ['settings', 'photos', 'moods', 'songs'] as const;
type WatchedTable = (typeof WATCHED_TABLES)[number];

type TableListener = () => void;
export type PulsePayload = { from: string; at: number };
type PulseListener = (payload: PulsePayload) => void;

class CoupleRoomSocket {
  private channel: RealtimeChannel | null = null;
  private listeners = new Map<WatchedTable, Set<TableListener>>();
  private pulseListeners = new Set<PulseListener>();
  private refCount = 0;
  private visibilityBound = false;
  private reconnecting = false;

  subscribeTable(table: string, cb: TableListener): () => void {
    const key = table as WatchedTable;
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(cb);
    this.refCount++;

    this.ensureConnected();
    this.bindLifecycle();

    return () => {
      set?.delete(cb);
      if (set && set.size === 0) {
        this.listeners.delete(key);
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

  private notifyTable(table: string) {
    const set = this.listeners.get(table as WatchedTable);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  }

  private notifyAll() {
    this.listeners.forEach((set) => {
      set.forEach((fn) => {
        try {
          fn();
        } catch {}
      });
    });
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
    if (document.visibilityState === 'visible' && this.refCount > 0) {
      const state = this.channel?.state;
      if (!this.channel || state === 'closed' || state === 'errored') {
        void this.reconnect('all');
      } else {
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

export function useNow() {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setN(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return n;
}

export function useLive<T>(table: string, fetcher: () => Promise<T>, init: T) {
  const [v, setV] = useState<T>(init);
  const reload = useCallback(() => {
    return fetcher().then(setV);
  }, []); // eslint-disable-line

  useEffect(() => {
    void reload();
    const unsub = roomSocket.subscribeTable(table, () => {
      void reload();
    });
    return unsub;
  }, [table, reload]);

  return [v, reload] as const;
}