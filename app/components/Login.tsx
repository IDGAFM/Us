'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Heart, Loader2 } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { btn, inp } from '../shared/ui';
import { AUTO_TRIED_KEY, CREDS_KEY, MANUAL_OUT_KEY } from '../shared/auth';

/** Человеческое объяснение, что пошло не так при входе. */
function explain(error: { message?: string; status?: number; code?: string }): string {
  if (error.code === 'invalid_credentials' || error.status === 400) return 'Неверная почта или пароль';
  if (error.status === 429) return 'Слишком много попыток. Подождите минуту и попробуйте снова';
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (offline || error.status === 0 || /fetch|network|abort|timeout/i.test(error.message || '')) {
    return 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз';
  }
  return 'Не получилось войти: ' + (error.message || 'неизвестная ошибка');
}

export function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const signIn = async (loginEmail: string, loginPw: string, saveLocal: boolean) => {
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !loginPw) return;

    setBusy(true);
    setErr('');
    const { error } = await sb.auth.signInWithPassword({ email: cleanEmail, password: loginPw });

    if (error) {
      setErr(explain(error as { message?: string; status?: number; code?: string }));
      setBusy(false);
      return;
    }

    try {
      localStorage.removeItem(MANUAL_OUT_KEY);
      // успешный вход сбрасывает «одну попытку», чтобы следующий слёт сессии тоже восстановился сам
      sessionStorage.removeItem(AUTO_TRIED_KEY);
      if (saveLocal) localStorage.setItem(CREDS_KEY, JSON.stringify({ email: cleanEmail, pw: loginPw }));
      else localStorage.removeItem(CREDS_KEY);
    } catch {}
    setBusy(false);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CREDS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { email?: string; pw?: string };
      if (saved.email) setEmail(saved.email);
      if (saved.pw) setPw(saved.pw);

      // Если сессия слетела сама (не по кнопке «Выйти»), тихо перевходим один раз
      const manualOut = localStorage.getItem(MANUAL_OUT_KEY) === '1';
      const alreadyTried = sessionStorage.getItem(AUTO_TRIED_KEY) === '1';
      if (saved.email && saved.pw && !manualOut && !alreadyTried) {
        sessionStorage.setItem(AUTO_TRIED_KEY, '1');
        void signIn(saved.email, saved.pw, true);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    void signIn(email, pw, remember);
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center px-6">
      <form onSubmit={handleSubmit} autoComplete="on" className="grid gap-3">
        <Heart className="mx-auto fill-coral text-coral" size={40} aria-hidden />
        <h1 className="mb-4 text-center font-hand text-7xl text-lilac">Мы</h1>

        <label htmlFor="us-email" className="sr-only">
          Почта
        </label>
        <input
          id="us-email"
          name="email"
          type="email"
          inputMode="email"
          enterKeyHint="next"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          required
          disabled={busy}
          aria-invalid={!!err}
          className={inp}
          placeholder="Почта"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div className="relative">
          <label htmlFor="us-password" className="sr-only">
            Пароль
          </label>
          <input
            id="us-password"
            name="password"
            type={showPw ? 'text' : 'password'}
            enterKeyHint="go"
            autoComplete="current-password"
            required
            disabled={busy}
            aria-invalid={!!err}
            aria-describedby={err ? 'us-login-err' : undefined}
            className={inp + ' pr-12'}
            placeholder="Пароль"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? 'Скрыть пароль' : 'Показать пароль'}
            aria-pressed={showPw}
            className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-lilac/60 hover:text-lilac"
          >
            {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2.5 px-1 py-1 text-sm text-lilac/75">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-5 w-5 rounded accent-coral"
          />
          <span>Запомнить меня на этом устройстве</span>
        </label>

        <p id="us-login-err" role="alert" aria-live="assertive" className={err ? 'text-sm text-coral' : 'sr-only'}>
          {err}
        </p>

        <button type="submit" className={btn + ' flex items-center justify-center gap-2'} disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </main>
  );
}
