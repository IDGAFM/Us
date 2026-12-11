/**
 * Единый набор анимаций питомца.
 *
 * Раньше keyframes лежали в <style> внутри PetsTab и дублировались в нескольких местах,
 * а у виджета их не было вовсе — аватар в виджете то оживал, то замирал (в зависимости
 * от того, смонтирована ли вкладка питомца). Теперь стили вставляются в <head> один раз
 * и доступны везде, где рисуется CutePetAvatar / PetEgg.
 *
 * Принципы «не дёргаться»:
 *  - синусоидальные easing вместо ease-in-out на каждом коротком отрезке;
 *  - моргание/подёргивание ушей — быстрые, но с «возвратом» (overshoot → покой), без резких скачков;
 *  - дыхание вешается на HTML-обёртку (композитится на GPU), а не на <g> внутри SVG;
 *  - prefers-reduced-motion гасит всё непрерывное.
 */

const ID = 'pet-motion-styles';

const SINE = 'cubic-bezier(.37,0,.63,1)';

const CSS = `
.pet-root { transform-origin: 50% 94%; will-change: transform; animation: pet-breathe 3.2s ${SINE} infinite; backface-visibility: hidden; }
.pet-root--sleep { animation: pet-breathe-slow 4.6s ${SINE} infinite; }
.pet-root--still { animation: none; }

@keyframes pet-breathe {
  0%, 100% { transform: scale(1, 1); }
  50%      { transform: scale(.992, 1.022); }
}
@keyframes pet-breathe-slow {
  0%, 100% { transform: scale(1, 1); }
  50%      { transform: scale(.996, 1.014); }
}
/* дыхание спящего на кровати: питомец и одеяло двигаются ВМЕСТЕ, по одной оси и в одном ритме */
@keyframes bed-breathe {
  0%, 100% { transform: scaleY(1); }
  50%      { transform: scaleY(1.016); }
}
@keyframes pet-tail {
  0%, 100% { transform: rotate(-4deg); }
  50%      { transform: rotate(7deg); }
}
@keyframes pet-tail-fast {
  0%, 100% { transform: rotate(-9deg); }
  50%      { transform: rotate(12deg); }
}
/* быстрый «флик» уха с мягким возвратом */
@keyframes pet-ear-l {
  0%, 86%, 100% { transform: rotate(0deg); }
  90%           { transform: rotate(-8deg); }
  94%           { transform: rotate(1.5deg); }
  97%           { transform: rotate(-1deg); }
}
@keyframes pet-ear-r {
  0%, 82%, 100% { transform: rotate(0deg); }
  86%           { transform: rotate(8deg); }
  90%           { transform: rotate(-1.5deg); }
  93%           { transform: rotate(1deg); }
}
/* непрерывное помахивание ластами пингвина */
@keyframes pet-flap-l { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-16deg); } }
@keyframes pet-flap-r { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(16deg); } }

@keyframes pet-blink {
  0%, 91%, 100% { transform: scaleY(1); }
  94%           { transform: scaleY(.08); }
  97%           { transform: scaleY(1); }
}
@keyframes pet-twinkle { 0%, 100% { opacity: .4; } 50% { opacity: 1; } }
@keyframes pet-chew {
  0%, 100% { transform: scale(1, 1); }
  50%      { transform: scale(1.06, .6); }
}
@keyframes pet-egg-wobble {
  0%, 100% { transform: rotate(0deg); }
  20%      { transform: rotate(-4deg); }
  45%      { transform: rotate(3.5deg); }
  65%      { transform: rotate(-1.8deg); }
  82%      { transform: rotate(.8deg); }
}

@media (prefers-reduced-motion: reduce) {
  .pet-root, .pet-root--sleep { animation: none; }
}
`;

export function ensurePetMotion() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(ID)) return;
  const el = document.createElement('style');
  el.id = ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}
