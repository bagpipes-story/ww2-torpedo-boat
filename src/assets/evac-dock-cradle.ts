// 艇を載せて斜路を上がる台車の絵（v0.13.17 IP1。jp_03。Phaser に依らない）: レールの上の 2 本の縦の梁・艇の両脇へ出る横の梁 3 本と明るい端の止め・舷の受け。艇の絵の下に敷く（systems/evac-cradles）。形は想定。
import { EVAC_ART_SEED } from '../config/evac-art-config';
import { CRADLE, CRADLE_ART_HALF_M, CRADLE_PX_PER_M, DOCK_COLOR as C, TRACK } from '../config/evac-dock-art-config';
import { PIECE_SHADOW_RGB } from '../config/land-kit-config';
import type { LandRgb } from '../config/land-palette-config';
import { RockSheet } from './evac-rock';
import { clamp01 } from './land-noise';
import type { LandPixels } from './land-sprite';

export function* paintCradle(): Generator<void, LandPixels> {
  const HW = CRADLE_ART_HALF_M, HL = CRADLE_ART_HALF_M, { halfW: w, halfL: l } = CRADLE, sh = new RockSheet(-HW, -HL, HW * 2, HL * 2, CRADLE_PX_PER_M, EVAC_ART_SEED + 60);
  const bar = (x: number, y: number, cx: number, cy: number, hw: number, hh: number): number => clamp01(Math.min(hw - Math.abs(x - cx), hh - Math.abs(y - cy)) * sh.s + 0.5);
  yield* sh.each(-HW, -HL, HW, HL, (x, y, o) => {
    const f = sh.fine.at(x, y), ax = Math.abs(x), k = 0.88 + 0.24 * f;
    const put = (a: number, z: number, c: LandRgb, q = 1): void => sh.put(o, z, a, c[0] * k * q, c[1] * k * q, c[2] * k * q);
    put(bar(ax, y, TRACK.gaugeM, 0, 1.7, l), 1.6, C.iron, 1.4); // レールの上の縦の梁
    for (const cy of [-l + 2.4, 0, l - 2.4]) put(bar(x, y, 0, cy, w, 1.9), 3.2, C.frame, 1.12); // 艇の両脇へ出る明るい横の梁
    put(bar(ax, y, 4.6, 0, 1.3, l - 1), 4, C.frame, 0.92); // 舷の受け
    for (const cy of [-l + 2.4, 0, l - 2.4]) put(bar(ax, y, w - 1.5, cy, 1.5, 2.2), 5.6, C.cope, 1.08); // 梁の端の明るい止め
  });
  yield* sh.light();
  yield* sh.under(-HW, -HL, HW, HL, (_x, _y, o) => sh.over(o, PIECE_SHADOW_RGB, 0.5 * sh.shadow(o, 0)));
  return sh.out;
}
