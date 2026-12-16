import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Окно поверх всего приложения: выносится в body (иначе transform у родителя ломает position: fixed)
 * и пока открыто, не даёт листать фон.
 */
export function Overlay({ children }: { children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return createPortal(children, document.body);
}
