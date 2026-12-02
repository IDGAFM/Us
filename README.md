# Setup
1. supabase.com → New project. SQL Editor → вставь supabase.sql → Run.
2. Authentication → Sign In / Providers → Email: выключи "Allow new users to sign up" и "Confirm email".
   Authentication → Users → Add user ×2 (ваши почты + пароли).
3. Project Settings → API: скопируй Project URL и anon key.
4. GitHub: новый репо, залей проект в main. Settings → Secrets → Actions: SUPABASE_URL, SUPABASE_ANON_KEY.
   Settings → Pages → Source: GitHub Actions.
5. Если репо называется username.github.io — в deploy.yml поставь NEXT_PUBLIC_BASE_PATH пустым.
Локально: cp .env.example .env.local && npm i && npm run dev
