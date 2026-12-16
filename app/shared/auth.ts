import { sb } from '../../lib/supabase';

/** Сохранённые данные входа (почта + пароль) на этом устройстве, чтобы не вводить их каждый раз. */
export const CREDS_KEY = 'us_saved_creds_v1';
/** Флаг «вышли сами»: пока он стоит, приложение не заходит обратно автоматически. */
export const MANUAL_OUT_KEY = 'us_manual_logout';
export const AUTO_TRIED_KEY = 'us_auto_login_tried';

/** Выход из аккаунта: ставим флаг и забываем сохранённый пароль, чтобы не залогинило обратно. */
export async function signOutUs() {
  try {
    localStorage.setItem(MANUAL_OUT_KEY, '1');
    localStorage.removeItem(CREDS_KEY);
    sessionStorage.removeItem(AUTO_TRIED_KEY);
  } catch {}
  await sb.auth.signOut();
}
