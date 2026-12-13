import { memo, type ReactNode } from 'react';
import { BedBack, BedFront } from './BedArt';
import { type RoomId } from './types';
import { SCENE_H, SCENE_W } from './stageGeom';

/* ═════════ Мебель комнат (слой между фоном и питомцами) ═════════
 * Каждый предмет — отдельный SVG во всю сцену. Настенные лежат под питомцами,
 * напольные сортируются по глубине вместе с ними (zIndex = y основания).
 * st — состояния интерактива: «room.key» → включено/открыто.
 */

export type Pieces = { id: string; z: number; node: ReactNode }[];
type St = Record<string, boolean>;
export const stDefault: St = { 'living.tree': true };
export const isOn = (st: St, room: RoomId, key: string, def = false) => {
  const k = `${room}.${key}`;
  return k in st ? st[k] : (stDefault[k] ?? def);
};

const WOOD = '#9A6A45';
const WOOD_D = '#6F4A2E';
const WOOD_L = '#C79364';

/* ───── шторы: закрываются по тапу ───── */
function Curtains({ x, y, w, h, closed, color, dark }: { x: number; y: number; w: number; h: number; closed: boolean; color: string; dark: string }) {
  const half = w / 2 + 1;
  const open = 13 / half;
  const panel = (left: boolean) => (
    <g
      style={{
        transformBox: 'fill-box',
        transformOrigin: left ? 'left center' : 'right center',
        transform: `scaleX(${closed ? 1 : open})`,
        transition: 'transform .7s ease',
      }}
    >
      <rect x={left ? x : x + w - half} y={y} width={half} height={h} rx="3" fill={color} />
      {[0.18, 0.4, 0.62, 0.84].map((f) => (
        <rect key={f} x={(left ? x : x + w - half) + half * f} y={y + 2} width="2.4" height={h - 4} rx="1.2" fill={dark} opacity="0.32" />
      ))}
    </g>
  );
  return (
    <g>
      <rect x={x - 4} y={y - 5} width={w + 8} height="6" rx="3" fill={WOOD_D} />
      {panel(true)}
      {panel(false)}
    </g>
  );
}

/* ───── телевизор ───── */
function TV({ on }: { on: boolean }) {
  return (
    <g>
      {/* тумба */}
      <rect x="72" y="182" width="100" height="24" rx="4" fill={WOOD} stroke={WOOD_D} strokeWidth="1.6" />
      <rect x="78" y="187" width="42" height="14" rx="2" fill={WOOD_L} />
      <rect x="124" y="187" width="42" height="14" rx="2" fill={WOOD_L} />
      <circle cx="99" cy="194" r="1.8" fill={WOOD_D} />
      <circle cx="145" cy="194" r="1.8" fill={WOOD_D} />
      <rect x="76" y="206" width="6" height="5" fill={WOOD_D} />
      <rect x="162" y="206" width="6" height="5" fill={WOOD_D} />
      {/* телевизор */}
      <rect x="112" y="174" width="20" height="9" fill="#2B2636" />
      <rect x="84" y="122" width="76" height="54" rx="6" fill="#1D1A26" stroke="#3A3447" strokeWidth="2" />
      <rect x="89" y="127" width="66" height="42" rx="3" fill={on ? '#FFE8A8' : '#2A2738'} />
      {on ? (
        <g clipPath="url(#tvclip)">
          <defs>
            <clipPath id="tvclip">
              <rect x="89" y="127" width="66" height="42" rx="3" />
            </clipPath>
          </defs>
          <rect x="89" y="127" width="66" height="42" fill="#7FD0FF" />
          <rect x="89" y="152" width="66" height="17" fill="#8ED16B" />
          <circle cx="140" cy="138" r="6" fill="#FFE066" />
          <g>
            <animateTransform attributeName="transform" type="translate" values="0 0;18 -10;36 0;18 6;0 0" dur="2.8s" repeatCount="indefinite" />
            <circle cx="96" cy="150" r="6" fill="#FF7A9C" />
            <circle cx="94" cy="148" r="1.4" fill="#fff" />
          </g>
          <g opacity="0.9">
            <animateTransform attributeName="transform" type="translate" values="0 0;-26 0;0 0" dur="5s" repeatCount="indefinite" />
            <ellipse cx="128" cy="133" rx="9" ry="3.4" fill="#FFFFFF" />
            <ellipse cx="136" cy="131" rx="6" ry="3" fill="#FFFFFF" />
          </g>
        </g>
      ) : (
        <path d="M 93 131 L 112 131 L 93 150 Z" fill="#FFFFFF" opacity="0.07" />
      )}
      <circle cx="152" cy="173" r="1.5" fill={on ? '#6BE28B' : '#C94F6E'} />
    </g>
  );
}

/* ───── ёлка (НГ) / когтеточка-домик ───── */
function Tree({ lit }: { lit: boolean }) {
  const tier = (cy: number, w: number, c: string) => <path d={`M ${-w} ${cy} L 0 ${cy - 34} L ${w} ${cy} Q 0 ${cy + 8} ${-w} ${cy} Z`} fill={c} stroke="#1F5A3A" strokeWidth="1.2" />;
  const lights: [number, number, string][] = [[-12, -64, '#FF6B6B'], [10, -58, '#FFE066'], [-22, -38, '#7FD0FF'], [4, -34, '#FF9FDF'], [22, -24, '#FF6B6B'], [-30, -14, '#FFE066'], [-4, -10, '#7FD0FF'], [28, -2, '#FF9FDF']];
  return (
    <g>
      <ellipse cx="0" cy="2" rx="38" ry="7" fill="#000" opacity="0.22" />
      <rect x="-5" y="-8" width="10" height="14" fill="#7A4A2A" />
      {tier(-4, 34, '#2F8A55')}
      {tier(-26, 28, '#38A064')}
      {tier(-48, 21, '#44B573')}
      <polygon points="0,-90 3,-82 11,-82 5,-77 7,-69 0,-74 -7,-69 -5,-77 -11,-82 -3,-82" fill="#FFD84A" stroke="#E5A82A" strokeWidth="1" />
      {lights.map(([x, y, c], k) => (
        <circle key={k} cx={x} cy={y} r="3.2" fill={c} opacity={lit ? 1 : 0.45}>
          {lit && <animate attributeName="opacity" values="1;0.35;1" dur={`${1.2 + (k % 3) * 0.5}s`} repeatCount="indefinite" />}
        </circle>
      ))}
      {lit && <ellipse cx="0" cy="-40" rx="46" ry="52" fill="#FFE9A8" opacity="0.1" />}
      {/* подарки */}
      <rect x="-40" y="-8" width="16" height="13" rx="2" fill="#FF7A9C" />
      <rect x="-34" y="-8" width="4" height="13" fill="#FFE066" />
      <rect x="22" y="-6" width="14" height="11" rx="2" fill="#7FB8FF" />
      <rect x="27" y="-6" width="4" height="11" fill="#FFFFFF" />
    </g>
  );
}
function CatTower() {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="34" ry="6" fill="#000" opacity="0.22" />
      <rect x="-30" y="-6" width="60" height="9" rx="4" fill="#C9A06E" />
      <rect x="-5" y="-70" width="10" height="66" fill="#E6D2A8" />
      {[-60, -40, -20].map((y) => <rect key={y} x="-5" y={y} width="10" height="3" fill="#B8956A" />)}
      <rect x="-26" y="-78" width="52" height="9" rx="4" fill="#C9A06E" />
      <rect x="-24" y="-44" width="30" height="7" rx="3" fill="#C9A06E" />
      <path d="M 12 -34 Q 28 -30 24 -14" stroke="#FF8FA3" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="24" cy="-12" r="4" fill="#FF8FA3" />
      <path d="M -26 -6 L -26 -30 Q -26 -40 -16 -40 Q -6 -40 -6 -30 L -6 -6 Z" fill="#8A6A48" />
      <ellipse cx="-16" cy="-22" rx="6" ry="8" fill="#3A2A1C" />
    </g>
  );
}

/* ───── сундук с игрушками ───── */
function ToyChest({ open }: { open: boolean }) {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="36" ry="6" fill="#000" opacity="0.22" />
      <rect x="-30" y="-26" width="60" height="28" rx="4" fill="#E36A5C" stroke="#A84438" strokeWidth="1.6" />
      <rect x="-30" y="-14" width="60" height="4" fill="#FFD58A" />
      <rect x="-5" y="-20" width="10" height="10" rx="2" fill="#FFD58A" stroke="#C99A3A" />
      {open ? (
        <g>
          <g transform="rotate(-38 -30 -26)">
            <rect x="-30" y="-38" width="60" height="12" rx="4" fill="#F07C6E" stroke="#A84438" strokeWidth="1.6" />
          </g>
          <circle cx="-8" cy="-30" r="6" fill="#7FB8FF" />
          <rect x="4" y="-36" width="12" height="12" rx="2" fill="#FFE066" />
          <path d="M 20 -28 l 4 -8 l 4 8 z" fill="#8ED16B" />
        </g>
      ) : (
        <rect x="-32" y="-34" width="64" height="12" rx="5" fill="#F07C6E" stroke="#A84438" strokeWidth="1.6" />
      )}
    </g>
  );
}

function Pouf({ c }: { c: string }) {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="30" ry="6" fill="#000" opacity="0.22" />
      <path d="M -28 0 Q -32 -22 -18 -26 Q 0 -30 18 -26 Q 32 -22 28 0 Q 0 8 -28 0 Z" fill={c} stroke="#00000022" strokeWidth="1.4" />
      <ellipse cx="0" cy="-26" rx="18" ry="4" fill="#FFFFFF" opacity="0.28" />
      <circle cx="0" cy="-27" r="2" fill="#00000030" />
    </g>
  );
}

function SwitchPlate({ on, x, y }: { on: boolean; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-9" y="-13" width="18" height="26" rx="4" fill="#FFFFFF" stroke="#CFC5B8" strokeWidth="1.4" />
      <rect x="-3.5" y={on ? -8 : -1} width="7" height="9" rx="2" fill={on ? '#FFD84A' : '#B8B0A6'} />
    </g>
  );
}

/* ───── кухня ───── */
function Microwave({ open, ding }: { open: boolean; ding: boolean }) {
  return (
    <g>
      <rect x="84" y="118" width="58" height="34" rx="5" fill="#E8E8F0" stroke="#B8B8C8" strokeWidth="1.6" />
      <rect x="89" y="123" width="34" height="24" rx="3" fill={open ? '#FFF3B0' : '#3A3650'} />
      {open && <circle cx="106" cy="136" r="7" fill="#FFB86B" />}
      {ding && <circle cx="106" cy="135" r="12" fill="#FFE9A8" opacity="0.5" />}
      <rect x="127" y="123" width="10" height="5" rx="1" fill="#8ED16B" />
      <circle cx="132" cy="136" r="3.4" fill="#B8B8C8" />
      <circle cx="132" cy="144" r="2.4" fill="#C94F6E" />
    </g>
  );
}
function Toaster({ pop }: { pop: boolean }) {
  return (
    <g>
      <rect x="198" y="130" width="40" height="22" rx="6" fill="#FF8FA3" stroke="#D96A82" strokeWidth="1.6" />
      <rect x="206" y="126" width="9" height={pop ? 8 : 3} rx="1" fill="#E8C48A" style={{ transition: 'height .3s' }} />
      <rect x="221" y="126" width="9" height={pop ? 8 : 3} rx="1" fill="#E8C48A" style={{ transition: 'height .3s' }} />
      <rect x="232" y="138" width="4" height="8" rx="2" fill="#FFF" opacity="0.7" />
    </g>
  );
}
function Table() {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="64" ry="8" fill="#000" opacity="0.2" />
      {/* стулья */}
      {[-52, 52].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <rect x="-12" y="-34" width="24" height="26" rx="5" fill="#E58F6B" stroke="#B8603E" strokeWidth="1.4" />
          <rect x="-13" y="-12" width="26" height="8" rx="3" fill="#F2A98A" />
          <rect x="-11" y="-5" width="4" height="9" fill="#B8603E" />
          <rect x="7" y="-5" width="4" height="9" fill="#B8603E" />
        </g>
      ))}
      <rect x="-34" y="-6" width="5" height="9" fill={WOOD_D} />
      <rect x="29" y="-6" width="5" height="9" fill={WOOD_D} />
      <ellipse cx="0" cy="-24" rx="48" ry="12" fill={WOOD_L} stroke={WOOD_D} strokeWidth="1.6" />
      <ellipse cx="0" cy="-23" rx="40" ry="8.5" fill="#FFFFFF" opacity="0.18" />
      {/* ваза и фрукты */}
      <path d="M -6 -26 l 12 0 l -2 -14 l -8 0 z" fill="#8CC7B0" stroke="#5FA38C" />
      <circle cx="-4" cy="-45" r="4" fill="#FF7A9C" />
      <circle cx="3" cy="-47" r="4" fill="#FFD84A" />
      <circle cx="26" cy="-29" r="5" fill="#E85A4F" />
      <circle cx="35" cy="-27" r="4.5" fill="#8ED16B" />
    </g>
  );
}
function Bin() {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="18" ry="4" fill="#000" opacity="0.2" />
      <path d="M -14 -34 L 14 -34 L 11 2 L -11 2 Z" fill="#B8C4D4" stroke="#8A97AB" strokeWidth="1.4" />
      <rect x="-16" y="-38" width="32" height="6" rx="3" fill="#8A97AB" />
      <path d="M -6 -26 V -4 M 0 -26 V -4 M 6 -26 V -4" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.6" />
    </g>
  );
}

/* ───── ванная ───── */
function Washer({ spin }: { spin: boolean }) {
  return (
    <g>
      <rect x="154" y="116" width="74" height="90" rx="7" fill="#F2F5FA" stroke="#C3CCDA" strokeWidth="2" />
      <rect x="160" y="122" width="62" height="14" rx="3" fill="#DDE5F0" />
      <circle cx="172" cy="129" r="3" fill="#7FB8FF" />
      <circle cx="184" cy="129" r="3" fill="#FF9FBE" />
      <rect x="200" y="126" width="16" height="6" rx="2" fill="#8ED16B" />
      <circle cx="191" cy="170" r="27" fill="#B8C4D4" stroke="#9AA8BC" strokeWidth="3" />
      <circle cx="191" cy="170" r="21" fill="#7FB8FF" opacity="0.8" />
      <g style={{ transformOrigin: '191px 170px', animation: spin ? 'mp-spin .7s linear infinite' : undefined }}>
        <circle cx="182" cy="166" r="5" fill="#FF9FBE" />
        <circle cx="199" cy="176" r="5" fill="#FFE066" />
        <circle cx="190" cy="182" r="4" fill="#FFFFFF" />
      </g>
      <path d="M 172 160 Q 180 152 192 152" stroke="#fff" strokeOpacity="0.6" strokeWidth="3" fill="none" strokeLinecap="round" />
    </g>
  );
}
function Basket() {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="26" ry="5" fill="#000" opacity="0.2" />
      <path d="M -22 -30 L 22 -30 L 18 0 L -18 0 Z" fill="#E6C88A" stroke="#B8955A" strokeWidth="1.4" />
      <path d="M -20 -22 H 20 M -19 -14 H 19 M -18 -6 H 18" stroke="#B8955A" strokeWidth="1.2" />
      <path d="M -12 -30 Q -8 -42 0 -38 Q 10 -44 14 -30 Z" fill="#FF9FBE" />
      <path d="M 2 -33 Q 10 -40 18 -32 Z" fill="#7FB8FF" />
    </g>
  );
}
/* ───── спальня ───── */
function Wardrobe({ open }: { open: boolean }) {
  const cols = ['#FF9FBE', '#7FB8FF', '#FFD84A', '#8ED16B', '#B49CFF'];
  return (
    <g>
      <ellipse cx="0" cy="3" rx="30" ry="5" fill="#000" opacity="0.22" />
      <rect x="-27" y="-128" width="54" height="130" rx="5" fill={WOOD} stroke={WOOD_D} strokeWidth="2" />
      <rect x="-31" y="-134" width="62" height="9" rx="3" fill={WOOD_D} />
      {open ? (
        <g>
          <rect x="-23" y="-120" width="46" height="112" rx="2" fill="#2E2238" />
          <rect x="-23" y="-90" width="46" height="2.4" fill="#C9C0D6" />
          {cols.map((c, k) => (
            <g key={k} transform={`translate(${-17 + k * 8.4} -88)`}>
              <path d="M 0 0 l 0 6" stroke="#C9C0D6" strokeWidth="1.2" />
              <path d="M -3.4 8 L 3.4 8 L 4 36 L -4 36 Z" fill={c} />
            </g>
          ))}
          <rect x="-21" y="-48" width="42" height="3" fill={WOOD_L} />
          <rect x="-19" y="-44" width="16" height="12" rx="2" fill="#FFE066" />
          <rect x="1" y="-44" width="18" height="12" rx="2" fill="#7FD0FF" />
          <rect x="-21" y="-22" width="42" height="14" rx="2" fill={WOOD_L} />
          <path d="M -23 -120 L -40 -112 L -40 -12 L -23 -8 Z" fill={WOOD_L} stroke={WOOD_D} strokeWidth="1.4" />
          <path d="M 23 -120 L 40 -112 L 40 -12 L 23 -8 Z" fill={WOOD_L} stroke={WOOD_D} strokeWidth="1.4" />
        </g>
      ) : (
        <g>
          <rect x="-23" y="-120" width="21" height="112" rx="2" fill={WOOD_L} stroke={WOOD_D} strokeWidth="1.2" />
          <rect x="2" y="-120" width="21" height="112" rx="2" fill={WOOD_L} stroke={WOOD_D} strokeWidth="1.2" />
          <circle cx="-7" cy="-64" r="2.4" fill={WOOD_D} />
          <circle cx="7" cy="-64" r="2.4" fill={WOOD_D} />
          <rect x="-18" y="-112" width="12" height="3" rx="1.5" fill="#FFFFFF" opacity="0.3" />
        </g>
      )}
      <rect x="-23" y="-6" width="46" height="8" fill={WOOD_D} />
    </g>
  );
}
function Bookcase({ open }: { open: boolean }) {
  const books = ['#FF7A9C', '#7FB8FF', '#FFD84A', '#8ED16B', '#B49CFF', '#FF9F6B'];
  return (
    <g>
      <ellipse cx="0" cy="3" rx="30" ry="5" fill="#000" opacity="0.22" />
      <rect x="-26" y="-96" width="52" height="98" rx="4" fill={WOOD} stroke={WOOD_D} strokeWidth="2" />
      {[0, 1, 2].map((r) => (
        <g key={r}>
          <rect x="-22" y={-90 + r * 30} width="44" height="26" fill="#3A2A22" />
          {books.map((c, k) => (
            <rect key={k} x={-20 + k * 6.6} y={-88 + r * 30 + (k % 3) * 2} width="5.4" height={22 - (k % 3) * 2} rx="1" fill={c} />
          ))}
          <rect x="-24" y={-64 + r * 30} width="48" height="3" fill={WOOD_L} />
        </g>
      ))}
      {open && <text x="-6" y="-100" fontSize="14">📖</text>}
    </g>
  );
}
function PendantLamp({ on }: { on: boolean }) {
  return (
    <g>
      <line x1="0" y1="0" x2="0" y2="46" stroke="#C9B8E8" strokeWidth="2" />
      {on && <circle cx="0" cy="62" r="40" fill="#FFE9A8" opacity="0.18" />}
      <circle cx="0" cy="60" r="16" fill={on ? '#FFF3B8' : '#B8A8D8'} stroke="#E5D9F8" strokeWidth="2" />
      <path d="M -6 54 Q -2 50 3 51" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.8" />
      <path d="M -9 48 L 9 48 L 6 44 L -6 44 Z" fill="#C9B8E8" />
    </g>
  );
}
function Mirror() {
  return (
    <g>
      <ellipse cx="0" cy="3" rx="22" ry="4" fill="#000" opacity="0.2" />
      <rect x="-18" y="-84" width="36" height="86" rx="18" fill="#E7D3F5" stroke="#B89AD8" strokeWidth="3" />
      <rect x="-13" y="-79" width="26" height="76" rx="13" fill="#CFEAF8" />
      <path d="M -8 -68 L 4 -40" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
    </g>
  );
}

/* ═════════ сборка слоя по комнате ═════════ */
export function furnitureFor(room: RoomId, st: St, ny: boolean, count: number): Pieces {
  const on = (k: string, d = false) => isOn(st, room, k, d);
  const at = (x: number, y: number, node: ReactNode) => <g transform={`translate(${x} ${y})`}>{node}</g>;
  const out: Pieces = [];
  if (room === 'living') {
    out.push({ id: 'curt', z: 1, node: <Curtains x={248} y={26} w={92} h={112} closed={on('curtains')} color="#E8708F" dark="#7A2744" /> });
    out.push({ id: 'tv', z: 1, node: <TV on={on('tv')} /> });
    out.push({ id: 'sw', z: 1, node: <SwitchPlate on={on('light', true)} x={64} y={144} /> });
    out.push({ id: 'tree', z: 330, node: at(44, 336, ny ? <Tree lit={on('tree', true)} /> : <CatTower />) });
    out.push({ id: 'chest', z: 388, node: at(316, 390, <ToyChest open={on('chest')} />) });
    out.push({ id: 'pouf', z: 340, node: at(250, 338, <Pouf c="#F2A0C0" />) });
  } else if (room === 'kitchen') {
    out.push({ id: 'curt', z: 1, node: <Curtains x={166} y={28} w={66} h={72} closed={on('curtains')} color="#FFB86B" dark="#9A5A1A" /> });
    out.push({ id: 'micro', z: 1, node: <Microwave open={on('micro')} ding={on('micro')} /> });
    out.push({ id: 'toast', z: 1, node: <Toaster pop={on('toast')} /> });
    out.push({ id: 'sw', z: 1, node: <SwitchPlate on={on('light', true)} x={246} y={108} /> });
    out.push({ id: 'table', z: 300, node: at(180, 304, <Table />) });
    out.push({ id: 'bin', z: 392, node: at(330, 396, <Bin />) });
  } else if (room === 'bath') {
    out.push({ id: 'washer', z: 1, node: <Washer spin={on('washer')} /> });
    out.push({ id: 'sw', z: 1, node: <SwitchPlate on={on('light', true)} x={150} y={96} /> });
    out.push({ id: 'basket', z: 396, node: at(44, 398, <Basket />) });
  } else if (room === 'bedroom') {
    const sc = count === 3 ? 0.74 : 1;
    out.push({ id: 'curt', z: 1, node: <Curtains x={64} y={50} w={110} h={86} closed={on('curtains')} color="#7B63C9" dark="#3A2A7A" /> });
    out.push({ id: 'pend', z: 1, node: at(300, 0, <PendantLamp on={on('lamp')} />) });
    out.push({ id: 'sw', z: 1, node: <SwitchPlate on={on('light', true)} x={196} y={20} /> });
    out.push({ id: 'ward', z: 1, node: at(30, 252, <Wardrobe open={on('ward')} />) });
    out.push({ id: 'books', z: 1, node: at(330, 252, <Bookcase open={on('books')} />) });
    out.push({ id: 'mirror', z: 330, node: at(318, 372, <Mirror />) });
    void sc;
  }
  return out;
}

export const FurnitureLayer = memo(function FurnitureLayer({ room, st, ny, count }: { room: RoomId; st: St; ny: boolean; count: number }) {
  const pieces = furnitureFor(room, st, ny, count);
  const wall = pieces.filter((p) => p.z <= 1);
  const floor = pieces.filter((p) => p.z > 1);
  const svgProps = { width: SCENE_W, height: SCENE_H, viewBox: `0 0 ${SCENE_W} ${SCENE_H}`, className: 'pointer-events-none absolute left-0 top-0' } as const;
  return (
    <>
      {/* всё настенное — одним слоем */}
      <svg {...svgProps} style={{ zIndex: 1, overflow: 'visible' }}>
        {wall.map((p) => (
          <g key={`${room}-${p.id}`}>{p.node}</g>
        ))}
      </svg>
      {floor.map((p) => (
        <svg key={`${room}-${p.id}`} {...svgProps} style={{ zIndex: p.z, overflow: 'visible' }}>
          {p.node}
        </svg>
      ))}
    </>
  );
});
