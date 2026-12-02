import { useState } from 'react';
import { Heart } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { btn, inp } from '../shared/ui';

export function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    const { error } = await sb.auth.signInWithPassword({ email, password: pw });
    if (error) setErr('Неверная почта или пароль');
    setBusy(false);
  };
  return (
    <main className="mx-auto grid min-h-screen max-w-sm content-center gap-3 px-6">
      <Heart className="mx-auto fill-coral text-coral" size={40} />
      <h1 className="mb-4 text-center font-hand text-7xl text-lilac">Мы</h1>
      <input className={inp} type="email" placeholder="Почта" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={inp} type="password" placeholder="Пароль" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
      {err && <p className="text-sm text-coral">{err}</p>}
      <button className={btn} onClick={go} disabled={busy}>Войти</button>
    </main>
  );
}
