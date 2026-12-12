import { CutePetAvatar, type Stage } from './Avatar';
import { type AccessoryId, type CoatId, type OutfitId, type Species } from './types';

/**
 * Спящий питомец на кровати.
 *
 * Сцена комнаты — SVG 360×280 с preserveAspectRatio="slice" (обрезается по краям).
 * Раньше питомец был обычным HTML-блоком с «магическими» translate/rotate и поэтому
 * не попадал на кровать ни на одном экране. Теперь он живёт в блоке, который повторяет
 * cover-масштабирование сцены (через container query units), а позиция задаётся
 * в тех же координатах viewBox, что и кровать → голова всегда лежит ровно на подушке.
 */
const VB_W = 360;
const VB_H = 280;

/** Голова питомца ложится сюда (центр подушки, чуть выше) */
export const BED_BREATH_Y = 210; // низ одеяла: общая точка опоры дыхания
export const PILLOW = { x: 262, y: 150 };
/** Размер питомца на кровати относительно обычного (1 = как в комнате) */
const K = 0.58;
/** Центр головы внутри SVG аватара (viewBox 220×205) */
const HEAD = { x: 110, y: 84 };

const u = (n: number) => `calc(${n} * 100cqw / ${VB_W})`;

export function BedPet(p: {
  species: Species;
  coat: CoatId;
  accessory: AccessoryId;
  outfit?: OutfitId;
  stage?: Stage;
}) {
  const w = 220 * K;
  const h = 205 * K;
  const hx = HEAD.x * K;
  const hy = HEAD.y * K;
  return (
    <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden" style={{ containerType: 'size' }}>
      {/* «cover»: ровно как у <svg preserveAspectRatio="xMidYMid slice"> */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: `max(100cqw, calc(100cqh * ${VB_W} / ${VB_H}))`,
          height: `max(100cqh, calc(100cqw * ${VB_H} / ${VB_W}))`,
          transform: 'translate(-50%, -50%)',
          containerType: 'size',
        }}
      >
        <div style={{ position: 'absolute', inset: 0, animation: 'bed-settle 1.1s cubic-bezier(.22,.9,.3,1) both' }}>
         <div
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: `50% ${(BED_BREATH_Y / VB_H) * 100}%`,
            animation: 'bed-breathe 4.6s cubic-bezier(.37,0,.63,1) infinite',
          }}
         >
          <div
            style={{
              position: 'absolute',
              left: u(PILLOW.x - hx),
              top: u(PILLOW.y - hy),
              width: u(w),
              height: u(h),
              transformOrigin: `${u(hx)} ${u(hy)}`,
              transform: 'rotate(90deg)',
            }}
          >
            <CutePetAvatar
              species={p.species}
              coat={p.coat}
              accessory={p.accessory}
              outfit={p.outfit}
              mood="sleep"
              squish={false}
              stage={p.stage}
              cozy
              className="h-full w-full"
              still
            />
          </div>
         </div>
        </div>
      </div>
    </div>
  );
}
