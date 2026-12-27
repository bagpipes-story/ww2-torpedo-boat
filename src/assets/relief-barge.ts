// 大発（敵の赤・味方の青）を立体で置く: 艇首の道板（桁）・荷台の窪み（板の床・荷・兵の頭）・舷の縁・機関の覆いと艇長の台・防舷の縄。位置は config/ship-art-config・boat-paint-config の表のまま。Phaser に依らない。
import {
  BARGE_COX, BARGE_CRATES, BARGE_FENDERS, BARGE_HOUSING, BARGE_RAMP_RIBS, BARGE_RAMP_TO, BARGE_TROOP_ROWS,
} from '../config/boat-paint-config';
import type { MatColor } from '../config/relief-art-config';
import { BARGE_RAMP_BEAM_SHARE, BARGE_RAMP_LEN_SHARE } from '../config/ship-art-config';
import type { ReliefWork } from './relief-bake';
import { newDistance, polyDistance } from './relief-edge';
import { MAT, ReliefField } from './relief-field';

export function reliefBarge(L: number, B: number, pal: readonly MatColor[], d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, pal);
  const dist = newDistance(F);
  const cx = B / 2;
  const e = 1 / d;
  const r = (BARGE_RAMP_BEAM_SHARE * B) / 2;
  const yr = BARGE_RAMP_LEN_SHARE * L;
  const H = 2.6;
  // 舷（丸い縁）と、道板の幅まで絞った艇首
  const outline: [number, number][] = [[cx - r + e, e], [cx + r - e, e], [B - e, yr * 1.7], [B - e, L - 0.8], [B - 0.8, L - e], [0.8, L - e], [e, L - 0.8], [e, yr * 1.7]];
  F.prism(outline, { z0: 0, h: H, mat: MAT.hull, bevel: 1, drop: 1.7 });
  polyDistance(F, outline, dist);
  // 荷台の窪み
  const y0 = BARGE_RAMP_TO * L;
  const y1 = BARGE_HOUSING[0] * L - 0.5;
  F.block(cx, (y0 + y1) / 2, B - 2.4, y1 - y0, { z0: 0, h: H + 0.15, mat: MAT.hull, v: 1.1, bevel: 0.25, wall: 0.35, floor: 0.7, floorMat: MAT.wood }, 0, 0.5);
  for (let i = 1; i < 6; i++) F.line(cx - B / 2 + 1.6, y0 + ((y1 - y0) * i) / 6, cx + B / 2 - 1.6, y0 + ((y1 - y0) * i) / 6, 0.22, 0.7, 0, MAT.wood);
  // 道板と桁
  F.prism([[cx - r + 0.4, 0.5], [cx + r - 0.4, 0.5], [cx + r - 0.2, y0 - 0.4], [cx - r + 0.2, y0 - 0.4]], { z0: 0, h: H - 0.4, mat: MAT.roof, bevel: 0.3, slope: 0.12, slopeAt: 0 });
  for (let i = 0; i < BARGE_RAMP_RIBS; i++) {
    const x = cx - r + 0.9 + ((2 * r - 1.8) * i) / (BARGE_RAMP_RIBS - 1);
    F.rod(x, 0.9, x, y0 - 0.8, 0.22, 0.22, H - 0.3, H + 0.2, MAT.turret);
  }
  for (const [f, xf, w, l] of BARGE_CRATES) F.block(cx + xf * B, f * L, w, l, { z0: 0.7, h: 1.6, mat: MAT.canvas, v: 0.9, bevel: 0.25 });
  for (const [f, n] of BARGE_TROOP_ROWS) for (let i = 0; i < n; i++) F.disc(cx + (i - (n - 1) / 2) * 1.35, f * L, 0.52, 0.52, { z0: 0.7, h: 1.5, mat: MAT.dark, v: 1.5, bevel: 0.35, dome: 0.3 });
  F.block(cx, ((BARGE_HOUSING[0] + BARGE_HOUSING[1]) / 2) * L, BARGE_HOUSING[2] * B * 1.2, (BARGE_HOUSING[1] - BARGE_HOUSING[0]) * L, { z0: H - 0.5, h: 2, mat: MAT.house, bevel: 0.45 }, 0, 0.5);
  F.line(cx - 1, BARGE_HOUSING[1] * L - 1, cx + 1, BARGE_HOUSING[1] * L - 1, 0.5, 0.5);
  F.block(cx, ((BARGE_COX[0] + BARGE_COX[1]) / 2) * L, BARGE_COX[2] * B * 1.2, (BARGE_COX[1] - BARGE_COX[0]) * L, { z0: H - 0.5, h: 2.7, mat: MAT.roof, bevel: 0.25, wall: 0.4, floor: 0.8, floorMat: MAT.dark }, 0, 0.3);
  F.disc(cx, BARGE_COX[1] * L - 1.2, 0.5, 0.5, { z0: H, h: 1.8, mat: MAT.hatch, v: 1.4, bevel: 0.3 });
  for (const f of BARGE_FENDERS) for (const s of [-1, 1]) F.block(cx + s * (B / 2 - 0.5), f * L, 0.7, 1.4, { z0: 0, h: H, mat: MAT.dark, v: 1.2, bevel: 0.25 });
  return { F, dist };
}
