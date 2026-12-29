// 部品を切れに置く（v0.13.17。Phaser に依らない）: 岸の際・植生・目印の組（land-pass）を重ねる順に並べ、場所の番号から決まる乱れで 1 本ずつ重ねる（切れの境をまたいでも同じ物＝継ぎ目が無い）。
// 月は左上＝影は右下へ落ちる。右下の物から先に描くので、左上の高い木の影が隣の木に乗る。葉の先は論理の縁から海へ LAND_OUT_MAX_M を超えない。
import { LAND_OUT_MAX_M } from '../config/land-art-config';
import type { PieceId } from '../config/land-kit-config';
import type { LandLook, LandMarkSpot } from '../config/land-place-types';
import { LAND_EDGES } from './land-edge';
import type { LandKit } from './land-kit';
import { LAND_MARKS } from './land-mark';
import { CellRng } from './land-noise';
import type { LandPass } from './land-pass';
import { blit, type LandPixels } from './land-sprite';
import type { BakeRect } from './land-tiles';
import { LAND_VEGS } from './land-veg';
import type { LandZones } from './land-zones';

/** 置き方の 1 組と、効く見せ方（−1 はどこでも＝目印） */
export interface ScatterPass { readonly p: LandPass; readonly look: number }
/** 組の名から決まる乱れの元（assets/land-crowns も同じ木を数える） */
export const hashOf = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 8; };
const near = (m: LandMarkSpot, q: BakeRect): boolean => {
  const [rx, rd] = LAND_MARKS[m.id].reach(m);
  return m.x + rx > q.x0 && m.x - rx < q.x0 + q.wM && m.d + rd > q.d0 && m.d - rd < q.d0 + q.dM;
};
export const marksIn = (z: LandZones, q: BakeRect): LandMarkSpot[] => (z.plan.shore.place.marks ?? []).filter((m) => near(m, q));

/** この岸で使う組の全部（重ねる順） */
export function passesOf(z: LandZones): ScatterPass[] {
  const out: ScatterPass[] = [];
  z.plan.looks.looks.forEach((l, k) => {
    for (const p of [...LAND_EDGES[l.edge].passes(z), ...LAND_VEGS[l.veg].passes(z)]) out.push({ p, look: k });
  });
  for (const m of z.plan.shore.place.marks ?? []) for (const p of LAND_MARKS[m.id].passes?.(m, z) ?? []) out.push({ p, look: -1 });
  return out.sort((a, b) => a.p.layer - b.p.layer);
}
/** 切れに要る部品（見せ方ごと。目印の部品は岸の全体の見せ方の色で） */
export function piecesOf(z: LandZones, q: BakeRect): { readonly look: LandLook; readonly ids: ReadonlySet<PieceId> }[] {
  const { looks } = z.plan, seen = new Set<number>();
  for (let x = q.x0 - MARGIN_M; x <= q.x0 + q.wM + MARGIN_M; x += 16) { const [k, w] = looks.mixAt(x); if (w < 0.85) seen.add(0); if (w > 0.15) seen.add(k); }
  const marks = marksIn(z, q);
  if (marks.length > 0) seen.add(0);
  return [...seen].map((k) => {
    const look = looks.looks[k]!;
    const ids = new Set<PieceId>([...LAND_EDGES[look.edge].pieces, ...LAND_VEGS[look.veg].pieces]);
    if (k === 0) for (const m of marks) for (const id of LAND_MARKS[m.id].pieces ?? []) ids.add(id);
    return { look, ids };
  });
}

/** 目印の木の組が、この切れに掛からないか */
const outside = (p: LandPass, q: BakeRect, P: number): boolean => p.box !== undefined && (p.box[1] - p.box[3] > q.d0 + q.dM + MARGIN_M || [-P, 0, P].every((o) => Math.abs(p.box![0] + o - q.x0 - q.wM / 2) > p.box![2] + q.wM / 2 + MARGIN_M));
/** 切れの外から届く部品と影の広さ m */
export const MARGIN_M = 30;
/** 部品を置く（置く順の行ごとに yield） */
export function* scatter(out: LandPixels, kit: LandKit, z: LandZones, passes: readonly ScatterPass[], q: BakeRect): Generator<void> {
  const { period: P, seed } = z.plan.shore, { looks, dist } = z.plan;
  const cr = new CellRng(seed);
  const plain = looks.looks.length === 1;
  for (const { p, look } of passes) {
    if (outside(p, q, P)) continue;
    const nx = Math.round(P / p.cell), cw = P / nx, ch = p.cell, key = hashOf(p.id);
    const i0 = Math.floor((q.x0 - MARGIN_M) / cw), i1 = Math.ceil((q.x0 + q.wM + MARGIN_M) / cw);
    const j0 = Math.floor(Math.max(-20, q.d0 - MARGIN_M, p.box ? p.box[1] - p.box[3] : -20) / ch), j1 = Math.ceil(Math.min(q.d0 + q.dM + MARGIN_M, p.box ? p.box[1] + p.box[3] : Infinity) / ch);
    for (let jj = 0; jj <= j1 - j0; jj++) {
      const j = q.sign > 0 ? j1 - jj : j0 + jj; // 画面の下の行から
      for (let i = i1; i >= i0; i--) {
        cr.set(((i % nx) + nx) % nx, j, key);
        const x = (i + 0.5 + (cr.next() - 0.5) * p.jitter) * cw, d = (j + 0.5 + (cr.next() - 0.5) * p.jitter) * ch;
        const D = dist.at(x, d);
        if (D < p.D[0] || D > p.D[1]) continue;
        const k = plain ? 0 : looks.index(x, z.edge.at(x, d) - 0.5);
        if (look >= 0 && look !== k) continue;
        const id = p.rule(x, d, D, cr);
        if (!id) continue;
        const pc = kit.get(id, q.s, looks.looks[look < 0 ? 0 : k]!.leaf), v = Math.floor(cr.next() * pc.sprites.length);
        if (d - pc.rM[v]! * 0.96 < 0.6 - LAND_OUT_MAX_M) continue;
        blit(out, pc.sprites[v]!, (x - q.x0) * q.s, (q.sign > 0 ? d - q.d0 : q.d0 + q.dM - d) * q.s, p.long);
      }
      yield;
    }
  }
}
