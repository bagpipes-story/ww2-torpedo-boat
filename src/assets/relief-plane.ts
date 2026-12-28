// 甲板の水上機を立体で置く（零式水偵の形＝単葉・双フロート／零観の形＝複葉・中央の大きなフロート／米の水上機＝単葉・中央のフロート）: 浮舟・厚みのある主翼（丸い翼端・前縁が高い）・胴の筒・尾翼・長い風防・暗い発動機の覆い。
// 甲板より明るい 1 段の色で、翼の印は機の色のまま少し沈めた輪（明るい赤い丸にしない＝艦の上で目を引かない）。Phaser に依らない。
import { MAT, type ReliefField } from './relief-field';

type Pt = readonly [number, number];
/** 翼の片側の平面形（付け根 → 翼端 → 後縁。幅の半分・翼弦の割合） */
const WING: readonly Pt[] = [[0, 0], [0.5, 0.03], [0.8, 0.1], [0.94, 0.22], [1, 0.42], [0.985, 0.62], [0.9, 0.78], [0.5, 0.95], [0, 1]];

export function placePlane(F: ReliefField, cx: number, cy: number, ang: number, S: number, P: number, bi: boolean, z: number, ijn: boolean): void {
  const r = (ang * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const at = (u: number, v: number): [number, number] => [cx + u * c - v * s, cy + u * s + v * c];
  const rod = (u0: number, v0: number, u1: number, v1: number, r0: number, r1: number, z0: number, z1: number, mat: number, v = 1): void => {
    const [x0, y0] = at(u0, v0);
    const [x1, y1] = at(u1, v1);
    F.rod(x0, y0, x1, y1, r0, r1, z0, z1, mat, v);
  };
  F.stain(cx, cy, S * 0.4, P * 0.42, 0.72);
  // 浮舟（艇首へ長く出る）と支柱
  const fl = Math.max(0.7, S * 0.038);
  for (const q of bi || !ijn ? [0] : [-0.135, 0.135]) {
    rod(q * S, -P * 0.47, q * S, -P * 0.3, fl * 0.62, fl, z + fl, z + fl, MAT.plane, 0.7);
    rod(q * S, -P * 0.3, q * S, P * 0.2, fl, fl * 0.55, z + fl, z + fl, MAT.plane, 0.7);
  }
  const zw = z + 2.6;
  /** 主翼 1 枚: v0 は前縁の付け根・ch は翼弦・span は半幅 */
  const wing = (v0: number, ch: number, half: number, zz: number, val: number): void => {
    const root = [...WING.map(([a, b]): Pt => [a * half, v0 + b * ch]), ...[...WING].reverse().slice(1, -1).map(([a, b]): Pt => [-a * half, v0 + b * ch])];
    F.prism(root.map(([u, v]) => at(u, v)), { z0: zz, h: 0.95, mat: MAT.plane, v: val, bevel: ch * 0.26, drop: 0.6, edge: 0.14 });
    const mr = ch * 0.27;
    for (const q of [-1, 1]) {
      const [mx, my] = at(q * half * 0.66, v0 + ch * 0.47);
      if (F.at(mx, my) < zz + 2) {
        F.stain(mx, my, mr * 1.5, mr * 1.5, ijn ? 0.42 : 0.5, MAT.plane);
        if (!ijn) F.disc(mx, my, mr * 0.44, mr * 0.44, { z0: zz, h: 1, mat: MAT.plane, v: val * 1.16, bevel: 0.1, drop: 0 });
      }
      const [ax, ay] = at(q * half * 0.34, v0 + ch * 0.76);
      const [bx, by] = at(q * half * 0.88, v0 + ch * 0.64);
      F.line(ax, ay, bx, by, 0.36, 0.72, 0, MAT.plane); // 補助翼の継ぎ目
    }
  };
  const ch = P * (bi ? 0.215 : 0.27);
  wing(bi ? -P * 0.17 : -P * 0.235, ch, S * 0.5 * (bi ? 0.94 : 1), zw, bi ? 0.72 : 1);
  // 水平尾翼
  const tail = [[0, 0.345], [0.13, 0.365], [0.165, 0.41], [0.15, 0.455], [0, 0.47]] as const;
  F.prism([...tail.map(([a, b]) => at(a * S, b * P)), ...[...tail].reverse().slice(1, -1).map(([a, b]) => at(-a * S, b * P))], { z0: zw, h: 0.8, mat: MAT.plane, v: 0.94, bevel: 0.6, drop: 0.4 });
  // 胴・発動機の覆い・風防・垂直尾翼
  const br = S * 0.052;
  rod(0, -P * 0.36, 0, P * 0.02, br, br, zw + 0.7, zw + 0.7, MAT.plane, 1.02);
  rod(0, P * 0.02, 0, P * 0.44, br, br * 0.4, zw + 0.7, zw + 0.7, MAT.plane, 1.02);
  if (bi) wing(-P * 0.3, ch, S * 0.5, zw + 2.4, 1.04);
  rod(0, -P * 0.455, 0, -P * 0.37, br * 1.12, br * 1.24, zw + 0.9, zw + 0.9, MAT.dark, 1.5);
  const [h0, h1] = bi ? [-0.02, 0.11] : [-0.17, 0.12];
  rod(0, h0 * P, 0, h1 * P, br * 0.72, br * 0.6, zw + 1.6, zw + 1.5, MAT.glass, 1.2);
  rod(0, P * 0.35, 0, P * 0.485, 0.42, 0.42, zw + 1.6, zw + 2.4, MAT.plane, 1.14);
}
