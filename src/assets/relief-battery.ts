// 沿岸砲の砲台と回る砲を立体で置く口（高さの地図 relief-field へ。艦と同じ描き方）: 種類ごとの形は relief-battery-field（75 mm の砲座）・relief-battery-heavy（21 cm）。
// 砲は 2 枚（砲架と砲身）＝撃つと砲身だけが下がる。どちらも上が砲口の側・回り軸は (幅の半分, 砲口からの長さ)。素材の色は config/battery-art-config。Phaser に依らない。
import { BATTERY_GUN_MATS, BATTERY_LAND_MATS, type BatteryLook, type BatterySite } from '../config/battery-art-config';
import { RELIEF_PALETTES, type MatColor } from '../config/relief-art-config';
import type { ReliefWork } from './relief-bake';
import { fieldBank, fieldBarrel, fieldBase, fieldMount } from './relief-battery-field';
import { heavyBank, heavyBarrel, heavyBase, heavyMount } from './relief-battery-heavy';
import { pitBank, pitBase } from './relief-battery-pit';
import { maskDistanceSteps, newDistance } from './relief-edge';
import { MAT, ReliefField } from './relief-field';
import type { Steps } from './steps';

/** 敵の素材の表の一部を m の色に替えた表 */
function paletteOf(m: Readonly<Record<string, MatColor>>): readonly MatColor[] {
  const p = RELIEF_PALETTES.enemy.slice();
  for (const [k, c] of Object.entries(m)) p[MAT[k as keyof typeof MAT]] = c;
  return p;
}
/** 物を置いて（build）縁までの距離を求める仕事は、dress で 1 切れずつ */
function workOf(F: ReliefField, build: () => void | Steps): ReliefWork {
  const dist = newDistance(F);
  return { F, dist, dress: function* () {
    const g = build();
    if (g) yield* g;
    yield;
    yield* maskDistanceSteps(F, dist);
  } };
}

/** 砲座の種類ごとの [盛り土, その上の物] */
const SITES: Readonly<Record<BatterySite, readonly [(F: ReliefField, c: number) => Steps, (F: ReliefField, c: number) => Steps]>> = { field: [fieldBank, fieldBase], heavy: [heavyBank, heavyBase], pit: [pitBank, pitBase] };
/** 砲台（一辺 artUnits の正方形の真ん中が砲の回り軸） */
export function reliefBatteryBase(l: BatteryLook, d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, paletteOf(BATTERY_LAND_MATS[l.kind]));
  const c = l.artUnits / 2, [bank, dress] = SITES[l.site];
  return workOf(F, function* () { // 盛り土 → その上の物
    yield* bank(F, c);
    yield;
    yield* dress(F, c);
  });
}

/** 砲架の絵の寸法と回り軸の y（単位） */
export const mountBox = (l: BatteryLook): { w: number; h: number; cy: number } => ({ w: l.mountHalf * 2 + 2, h: l.tail * 2 + 2, cy: l.tail + 1 });
/** 砲身の絵の寸法と回り軸の y（単位。上の端 0.5 が砲口） */
export const barrelBox = (l: BatteryLook): { w: number; h: number; cy: number } => ({ w: l.barrelHalf * 2 + 1, h: l.gunLen + l.breech + 1, cy: l.gunLen + 0.5 });

export function reliefBatteryMount(l: BatteryLook, d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, paletteOf(BATTERY_GUN_MATS[l.kind]));
  const b = mountBox(l);
  return workOf(F, () => (l.kind === 'heavy' ? heavyMount : fieldMount)(F, b.w / 2, b.cy, l));
}
export function reliefBatteryBarrel(l: BatteryLook, d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, paletteOf(BATTERY_GUN_MATS[l.kind]));
  const b = barrelBox(l);
  return workOf(F, () => (l.kind === 'heavy' ? heavyBarrel : fieldBarrel)(F, b.w / 2, b.cy, l));
}
