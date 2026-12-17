import type { HTMLAttributes } from 'react';
import { card } from '../shared/ui';

/** Карточка в стиле приложения. Тот же вид, что у строки `card` из shared/ui. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`${card} ${className}`} {...rest} />;
}
