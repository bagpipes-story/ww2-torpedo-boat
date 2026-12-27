// 飛んでいる機（敵の赤・味方の青・ブラックキャットの暗い灰青）を立体で置く: 浮舟・厚みのある翼（丸い翼端・前縁の明るい面・補助翼の継ぎ目）・発動機の覆い・胴の筒・枠のある風防・尾翼・横から見えるプロペラの円（上からは 1 本の細い線）。
// 平面形は config/aircraft-art-config の表のまま（種類の見分け）。箱（翼幅 × 長さ）の内・左右対称・機首が上。国の印は機の色を少し沈めた輪（明るい赤い丸にしない）。Phaser に依らない。
import type { AircraftArtLayout, AircraftWing } from '../config/aircraft-art-config';
import type { MatColor } from '../config/relief-art-config';
import type { ReliefWork } from './relief-bake';
import { maskDistance, newDistance } from './relief-edge';
import { MAT, ReliefField } from './relief-field';

type P2 = [number, number];
/** 縁の余白（箱の縁で絵が切れない。単位） */
const M = 0.35;

/** 翼の片側（s は右 1・左 −1）の平面形。逆ガルの折れがあれば内と外の 2 枚（どちらも凸） */
function wingPanels(w: AircraftWing, cx: number, L: number, s: number): P2[][] {
  const half = w.span / 2 - M;
  const y0 = w.y * L;
  const r = Math.min(w.tip * 0.48, w.tipRound * 1.5 + 0.7);
  const tip: P2[] = [];
  for (let i = 0; i <= 4; i++) tip.push([half - r + r * Math.sin((i / 4) * (Math.PI / 2)), y0 + w.sweep + r * (1 - Math.cos((i / 4) * (Math.PI / 2)))]);
  // 後縁の側の丸みは 3 点まで（最後の点まで置くと、細る後縁より寝た辺ができて凸でなくなり、付け根の角が切れる）
  for (let i = 0; i <= 3; i++) tip.push([half - r + r * Math.cos((i / 4) * (Math.PI / 2)), y0 + w.sweep + w.tip - r * (1 - Math.sin((i / 4) * (Math.PI / 2)))]);
  const put = (pts: P2[]): P2[] => pts.map(([x, y]) => [cx + s * x, y]);
  if (!w.gull) return [put([[0, y0], ...tip, [0, y0 + w.root]])];
  const [gx, gdy] = w.gull;
  const chord = w.root + ((w.tip - w.root) * gx) / half;
  const [a, b]: [P2, P2] = [[gx, y0 + gdy], [gx, y0 + gdy + chord]];
  const [a2, b2]: [P2, P2] = [[gx - 1.6, y0 + gdy - 0.2], [gx - 1.6, y0 + gdy + chord]];
  return [put([[0, y0], a, b, [0, y0 + w.root]]), put([a2, ...tip, b2])];
}

function wing(F: ReliefField, w: AircraftWing, cx: number, L: number, z: number, v: number, marks: boolean): void {
  const half = w.span / 2;
  for (const s of [1, -1]) {
    const panels = wingPanels(w, cx, L, s);
    panels.forEach((p, i) => F.prism(p, { z0: z, h: panels.length > 1 && i === 0 ? 1.2 : 1.5, mat: MAT.plane, v: v * 0.93, bevel: panels.length > 1 && i === 0 ? 0.6 : w.tip * 0.4, drop: 1, edge: 0.18 }));
    const at = (u: number, c: number): P2 => {
      const ch = w.root + (w.tip - w.root) * u;
      return [cx + s * u * half, w.y * L + w.sweep * u + ch * c];
    };
    F.line(...at(0.42, 0.74), ...at(0.93, 0.7), 0.5, 0.7, 0, MAT.plane); // 補助翼
    F.line(...at(0.93, 0.7), ...at(0.93, 1), 0.4, 0.7, 0, MAT.plane);
    F.line(...at(0.12, 0.78), ...at(0.4, 0.76), 0.45, 0.76, 0, MAT.plane); // 下げ翼
    F.line(...at(0.08, 0.3), ...at(0.95, 0.34), 0.35, 0.86, 0, MAT.plane); // 桁
    if (!marks) continue;
    const [mx, my] = at(0.66, 0.46);
    const r = (w.root + (w.tip - w.root) * 0.66) * 0.27;
    // 国の印: 機の色の系統の中の濃い丸（にじんだ染みにせず、縁のはっきりした塗りの丸）
    F.disc(mx, my, r * 1.04, r * 1.04, { z0: z, h: 1.62, mat: MAT.mark, v: 0.9 * v, bevel: 0.05, drop: 0 });
  }
}

/** 縦に寝た丸い物（浮舟・ナセル）: 前の端は丸く、後ろへ細る */
function pod(F: ReliefField, x: number, y0: number, y1: number, r: number, z: number, v: number, aft = 0.5): void {
  F.rod(x, y0 + r * 0.8, x, y0 + (y1 - y0) * 0.4, r * 0.8, r, z, z, MAT.plane, v);
  F.rod(x, y0 + (y1 - y0) * 0.4, x, y1 - r * aft, r, r * aft, z, z, MAT.plane, v);
}

export interface AircraftModel {
  readonly lay: AircraftArtLayout;
  /** 翼幅と長さ（箱。単位） */
  readonly span: number;
  readonly len: number;
  /** 胴の両脇の銃座のふくらみ（PBY）[位置, 横の半径, 縦の半径]・明るさの倍（夜の塗装は暗い）・翼の印を描くか */
  readonly blister?: readonly [number, number, number];
  readonly dark?: number;
  readonly marks?: boolean;
}

export function reliefAircraft(a: AircraftModel, pal: readonly MatColor[], d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, pal);
  const { lay, span, len: L } = a;
  const cx = span / 2;
  const k = a.dark ?? 1.3; // 飛ぶ機は艦の上の機より明るく（危険な物は小さくても見える）
  // 浮舟（一番低い）と支柱
  if (lay.centerFloat) pod(F, cx, lay.centerFloat[0] * L + M, lay.centerFloat[1] * L, lay.centerFloat[2], 1.6, 0.66 * k);
  if (lay.twinFloats) for (const s of [1, -1]) {
    const [dx, f0, f1, r] = lay.twinFloats;
    pod(F, cx + s * dx, f0 * L, f1 * L, r, 1.6, 0.66 * k);
    F.rod(cx + s * dx, L * 0.42, cx, L * 0.42, 0.5, 0.5, 2.6, 4, MAT.plane, 0.6 * k);
  }
  const zw = 4;
  if (lay.tipFloats) for (const s of [1, -1]) pod(F, cx + s * (span / 2 - 5), lay.wing.y * L + 0.6, lay.wing.y * L + 8, 1.3, 2.4, 0.66 * k);
  wing(F, lay.wing, cx, L, zw, (lay.upperWing ? 0.74 : 1) * k, lay.upperWing === null && lay.nacelles.length < 2 && a.marks !== false);
  // 尾翼
  const [ty, ts, tc] = lay.tail;
  const tw: AircraftWing = { y: ty, span: ts, root: tc, tip: tc * 0.62, sweep: 1, tipRound: 1.4, gull: null };
  for (const s of [1, -1]) {
    F.prism(wingPanels(tw, cx, L, s)[0]!, { z0: zw, h: 1.3, mat: MAT.plane, v: 0.95 * k, bevel: 1, drop: 0.6, edge: 0.1 });
    F.line(cx + s * 1.4, ty * L + tc * 0.66, cx + s * ts * 0.42, ty * L + tc * 0.7 + 0.6, 0.4, 0.72, 0, MAT.plane);
  }
  // 胴（半幅の表に沿う筒）
  const fus = lay.fuselage;
  for (let i = 0; i + 1 < fus.length; i++) {
    const [f0, r0] = fus[i]!;
    const [f1, r1] = fus[i + 1]!;
    F.rod(cx, f0 * L + (i === 0 ? r0 + M : 0), cx, f1 * L - (i === fus.length - 2 ? r1 : 0), r0 * 0.94, r1 * 0.94, zw + 1.4, zw + 1.4, MAT.plane, 1.1 * k);
  }
  if (a.blister) for (const s of [1, -1]) F.disc(cx + s * a.blister[1] * 1.6, a.blister[0] * L, a.blister[1], a.blister[2], { z0: zw, h: 3.4, mat: MAT.glass, v: 1.4, bevel: a.blister[1] * 0.8, drop: 1.6 });
  // 発動機: 機首（単発）か翼のナセル。覆いの暗い口・排気の汚れ・プロペラの細い線
  const engine = (x: number, y: number, r: number, zc: number, prop: number): void => {
    F.rod(x, y + r * 0.9, x, y + r * 2.1, r, r * 1.04, zc, zc, MAT.hull, 0.82);
    F.line(x - r, y + r * 2.16, x + r, y + r * 2.16, 0.5, 0.45);
    F.disc(x, y + r * 0.42, r * 0.44, r * 0.44, { z0: zc, h: r + 0.4, mat: MAT.plane, v: 1.1 * k, bevel: 0.4 });
    F.rod(x - prop, y + 0.42, x + prop, y + 0.42, 0.36, 0.36, zc, zc, MAT.tube, 0.86);
  };
  if (lay.nacelles.length > 0) {
    for (const n of lay.nacelles) for (const s of [1, -1]) {
      const y = lay.wing.y * L - 3.4;
      const zc = zw + 1.2;
      pod(F, cx + s * n, y + 1, y + 13, 2.1, zc, 0.98 * k, 0.4);
      F.stain(cx + s * n, y + 12, 1.6, 7, 0.62, MAT.plane);
      engine(cx + s * n, y, 1.9, zc, 5.2);
    }
  } else {
    const [f0] = lay.fuselage[0]!;
    for (const s of [1, -1]) F.stain(cx + s * 2, f0 * L + 14, 1.1, 8, 0.6, MAT.plane);
    engine(cx, f0 * L + M, lay.fuselage[1]![1] * 1.04, zw + 1.5, 5.6);
  }
  if (lay.upperWing) wing(F, lay.upperWing, cx, L, zw + 3.6, 1.02 * k, a.marks !== false);
  // 風防（枠の明るい線）と背
  if (lay.canopy) {
    const [c0, c1] = [lay.canopy[0] * L, lay.canopy[1] * L];
    const rf = Math.max(...fus.map((q) => q[1])); // 太い胴（F6F・PB2Y）でも胴の背の上へ出る高さと幅
    const rc = 0.36 * rf + 0.5;
    const zc = zw + (lay.upperWing ? 5.4 : 1.4 + rf * 0.94 - rc * 0.55);
    F.rod(cx, c0 + 1.2, cx, c1 - 0.8, rc, rc * 0.78, zc, zc - 0.2, MAT.glass, 1.35);
    const n = Math.max(2, Math.round((c1 - c0) / 3));
    for (let i = 1; i < n; i++) F.line(cx - rc, c0 + ((c1 - c0) * i) / n, cx + rc, c0 + ((c1 - c0) * i) / n, 0.45, 1, 0.1, MAT.glass, false, MAT.plane);
  }
  // 垂直尾翼（上からは細い線と、その影）
  const fins = lay.fins === 'twin' ? [ts * 0.46, -ts * 0.46] : [0];
  for (const dx of fins) F.rod(cx + dx, L * (lay.fins === 'twin' ? 0.86 : 0.8), cx + dx, L - 1, 0.55, 0.65, zw + 3, zw + 4.6, MAT.plane, 1.12 * k);
  const dist = newDistance(F);
  maskDistance(F, dist);
  return { F, dist };
}
