'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Heart } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { btn, inp } from '../shared/ui';

const CREDS_KEY = 'us_saved_creds_v1';
const MANUAL_OUT_KEY = 'us_manual_logout';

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
    const { error } = await sb.auth.signInWithPassword({
      email: cleanEmail,
      password: loginPw,
    });

    if (error) {
      setErr('Неверная почта или пароль');
      setBusy(false);
      return;
    }

    try {
      localStorage.removeItem(MANUAL_OUT_KEY);
      if (saveLocal) {
        localStorage.setItem(CREDS_KEY, JSON.stringify({ email: cleanEmail, pw: loginPw }));
      } else {
        localStorage.removeItem(CREDS_KEY);
      }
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
      const alreadyTried = sessionStorage.getItem('us_auto_login_tried') === '1';
      if (saved.email && saved.pw && !manualOut && !alreadyTried) {
        sessionStorage.setItem('us_auto_login_tried', '1');
        void signIn(saved.email, saved.pw, true);
      }
    } catch {}
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void signIn(email, pw, remember);
  };

  return (
    <main className="mx-auto grid min-h-screen max-w-sm content-center px-6">
      <form onSubmit={handleSubmit} autoComplete="on" className="grid gap-3">
        <Heart className="mx-auto fill-coral text-coral" size={40} />
        <h1 className="mb-4 text-center font-hand text-7xl text-lilac">Мы</h1>

        <input
          id="us-email"
          name="email"
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          required
          className={inp}
          placeholder="Почта"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div className="relative">
          <input
            id="us-password"
            name="password"
            type={showPw ? 'text' : 'password'}
            autoComplete="current-password"
            required
            className={inp + ' pr-11'}
            placeholder="Пароль"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? 'Скрыть пароль' : 'Показать пароль'}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-lilac/50 hover:text-lilac"
          >
            {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2 px-1 text-xs text-lilac/70">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 rounded accent-coral"
          />
          <span>Запомнить меня на этом устройстве</span>
        </label>

        {err && <p className="text-sm text-coral">{err}</p>}

        <button type="submit" className={btn} disabled={busy}>
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </main>
  );
}