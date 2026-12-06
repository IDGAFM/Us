import { createClient } from '@supabase/supabase-js';

// Запросы авторизации (обновление токена) не должны висеть вечно на плохой сети:
// если такой запрос завис, getSession() не отвечает и приложение крутит спиннер бесконечно.
const fetchWithAuthTimeout: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.includes('/auth/v1/')) return fetch(input, init);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  init?.signal?.addEventListener('abort', () => ctrl.abort(), { once: true });
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
};

export const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'us-auth-session',
      // Обходим navigator.locks: в PWA «осиротевший» замок (приложение убили посреди обновления токена)
      // блокирует getSession() навсегда. Для двух человек гонки между вкладками не критичны.
      lock: async (_name, _acquireTimeout, fn) => fn(),
    },
    global: { fetch: fetchWithAuthTimeout },
  }
);

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      sb.auth.startAutoRefresh();
    } else {
      sb.auth.stopAutoRefresh();
    }
  });
}