// 水際の木の先の線（v0.13.17。Phaser に依らない）: 寄せ波（assets/land-surf）が枝の上に掛からないように、列ごとに「一番沖に出た葉の先」の奥行き m を求める。置き方は assets/land-scatter と同じ乱れ＝本当に描いてある木の位置（岩は数えない: 泡がまわりで白くなる）。
import { LAND_OUT_MAX_M } from '../config/land-art-config';
import { LAND_PIECES } from '../config/land-kit-config';
import { pieceRadius } from './land-kit';
import { CellRng } from './land-noise';
import { hashOf, type ScatterPass } from './land-scatter';
import type { BakeRect } from './land-tiles';
import type { LandZones } from './land-zones';

/** 調べる奥行き m と、木の先が届く幅 m */
const DEEP_M = 62;
const REACH_M = 24;

/** 幅 w の列ごとの、葉の先の奥行き m（木の無い列は大きい値） */
export function* crownFront(z: LandZones, passes: readonly ScatterPass[], q: BakeRect): Generator<void, Float32Array> {
  const front = new Float32Array(q.w).fill(999);
  const { period: P, seed } = z.plan.shore, { looks, dist } = z.plan;
  const cr = new CellRng(seed), plain = looks.looks.length === 1;
  for (const { p, look } of passes) {
    const nx = Math.round(P / p.cell), cw = P / nx, ch = p.cell, key = hashOf(p.id);
    const i0 = Math.floor((q.x0 - REACH_M) / cw), i1 = Math.ceil((q.x0 + q.wM + REACH_M) / cw);
    for (let j = Math.floor(-20 / ch); j <= Math.ceil(DEEP_M / ch); j++) {
      for (let i = i0; i <= i1; i++) {
        cr.set(((i % nx) + nx) % nx, j, key);
        const x = (i + 0.5 + (cr.next() - 0.5) * p.jitter) * cw, d = (j + 0.5 + (cr.next() - 0.5) * p.jitter) * ch;
        const D = dist.at(x, d);
        if (D < p.D[0] || D > p.D[1] || D > 34) continue;
        const k = plain ? 0 : looks.index(x, z.edge.at(x, d) - 0.5);
        if (look >= 0 && look !== k) continue;
        const id = p.rule(x, d, D, cr);
        if (!id || LAND_PIECES[id].kind === 'rock') continue;
        const r = pieceRadius(id, Math.floor(cr.next() * LAND_PIECES[id].variants));
        if (d - r * 0.96 < 0.6 - LAND_OUT_MAX_M) continue; // 海へ出過ぎる木は置かれていない
        const c = (x - q.x0) * q.s, h = r * q.s;
        for (let u = Math.max(0, Math.ceil(c - h)); u <= Math.min(q.w - 1, Math.floor(c + h)); u++) front[u] = Math.min(front[u]!, d - Math.sqrt(Math.max(0, h * h - (u - c) * (u - c))) / q.s);
      }
      yield;
    }
  }
  return front;
}
