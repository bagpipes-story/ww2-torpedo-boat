// ノルマンディーの畑と湿地（v0.13.17。assets/land-parcels・land-bocage・land-craters・land-veg-bocage）: 区画はすき間なく敷かれて周期で続く・大きさも向きもばらばら（行の帯にならない）・湿地は岸に直角の帯で大半が水・名の字の下は乾いた静かな牧場・砲台のまわりは開ける・爆弾の穴は名の字と村と砲台を避ける。
import { describe, expect, it } from 'vitest';
import type { BocageMap } from '../src/assets/land-bocage';
import type { LandZones } from '../src/assets/land-zones';
import { avoidGap } from '../src/assets/land-avoid';
import { LAND_VEGS } from '../src/assets/land-veg';
import { CellRng } from '../src/assets/land-noise';
import { BOMBS, NORMANDY_BOCAGE } from '../src/config/land-bocage-config';
import { bakerOf, coastOf, finish } from './land-kit';

const open = (hard: boolean): { z: LandZones; m: BocageMap } => {
  const b = bakerOf(coastOf('us_07', hard), 0);
  finish(b.prepare());
  return { z: b.zones, m: b.zones.bocage! };
};
const { z, m } = open(false);
const { avoid, period: P } = z.plan.shore;
const each = (f: (x: number, d: number) => void, step = 37, d0 = 90, d1 = 1080): void => { for (let d = d0; d < d1; d += step) for (let x = 3; x < P; x += step) f(x, d); };

describe('区画', () => {
  it('どの点もどれか 1 つの区画の中（すき間なし）で、海域の幅で繰り返す', () => {
    each((x, d) => {
      const q = m.at(x, d);
      expect(m.map.border, `${x} ${d}`).toBeGreaterThan(-0.01);
      const { id, border } = m.map;
      expect(m.at(x + P, d)).toBe(q);
      expect([m.map.id, Math.abs(m.map.border - border) < 0.01]).toEqual([id, true]);
    });
  });
  it('奥の畑は大きさも向きもばらばら（1 つの向きが 4 割を超えない）・種類が混ざる', () => {
    const size = new Map<number, number>();
    each((x, d) => { if (!m.at(x, d).marsh) size.set(m.map.id, (size.get(m.map.id) ?? 0) + 1); }, 13, 430);
    const n = [...size.values()].sort((a, b) => a - b), deg = [...size.keys()].map((id) => { const q = m.map.parcels[id]!; return ((Math.atan2(q.nd, q.nx) * 180) / Math.PI + 360) % 90; });
    expect(n.length).toBeGreaterThan(200);
    expect(n[Math.floor(n.length * 0.9)]! / n[Math.floor(n.length * 0.1)]!).toBeGreaterThan(3);
    for (let a = 0; a < 90; a += 15) expect(deg.filter((q) => q >= a && q < a + 15).length / deg.length, `${a}`).toBeLessThan(0.4);
    expect(new Set([...size.keys()].map((id) => m.map.parcels[id]!.kind)).size).toBeGreaterThan(5);
  });
  it('湿地は砂丘の後ろだけ・名の字のほかの所の 4 割から 8 割が水・名の字の下は水も垣も無い', () => {
    const name = avoid.find((a) => a.kind === 'label')!, n = [0, 0];
    each((x, d) => {
      const q = m.at(x, d);
      if (m.wet > 0) expect(q.marsh).toBe(true);
      const gap = avoidGap(name, x, d, P);
      if (gap < 10) expect([m.wet > 0, m.calm(x, d)], `${x} ${d}`).toEqual([false, true]);
      if (q.marsh && d > 140 && d < 260 && Math.abs(x - name.x) > name.hw + 120) { n[0]!++; if (m.wet > 0) n[1]!++; }
    }, 23);
    expect(n[1]! / n[0]!).toBeGreaterThan(0.4);
    expect(n[1]! / n[0]!).toBeLessThan(0.8);
    const cr = new CellRng(1), passes = LAND_VEGS.bocage.passes(z);
    for (let x = name.x - name.hw; x < name.x + name.hw; x += 5) for (let d = 262; d < 340; d += 5) for (const p of passes) expect(p.rule(x, d, z.plan.dist.at(x, d), cr.set(x, d, 3)), `${p.id} ${x} ${d}`).toBeNull();
  });
  it('村の十字路は曲がりが止まって、道が表の線のとおり', () => {
    const { x, d } = NORMANDY_BOCAGE.still;
    for (const t of [-90, -40, 40, 90]) { m.at(x - 0.16 * t, d + t); expect(m.map.lane, `縦 ${t}`).toBeLessThan(1.5); }
    for (const t of [-90, -40]) { m.at(x + t, d + t * 0.147); expect(m.map.lane, `左 ${t}`).toBeLessThan(3); }
    for (const t of [40, 90]) { m.at(x + t, d - t * 0.116); expect(m.map.lane, `右 ${t}`).toBeLessThan(3); }
  });
});
it.each([false, true])('重い砲台（ハード %s）: まわりに爆弾の穴が畑まで散る・砲台と名の字と農家と水には落ちない・広場に木と垣を置かない', (hard) => {
  const { z: Z, m: M } = open(hard), { avoid: A, place } = Z.plan.shore, guns = A.filter((a) => a.kind === 'gun');
  expect(guns).toHaveLength(hard ? 3 : 1);
  for (const g of guns) {
    const near = M.craters.list.filter(([x, d]) => Math.hypot(x - g.x, d - g.d) < 420);
    expect(near.length).toBeGreaterThan(10);
    expect(near.some(([x, d]) => Math.hypot(x - g.x, d - g.d) > 230)).toBe(true);
  }
  for (const [x, d, r] of M.craters.list) {
    for (const a of A) if (a.kind === 'gun') expect(Math.hypot(x - a.x, d - a.d)).toBeGreaterThan(BOMBS.keepM); else expect(avoidGap(a, x, d, P)).toBeGreaterThan(20);
    for (const k of place.marks!) expect(Math.hypot(x - k.x, d - k.d)).toBeGreaterThan(k.rM + r);
    expect(M.at(x, d).marsh).toBe(false);
  }
  const cr = new CellRng(2), passes = LAND_VEGS.bocage.passes(Z);
  for (const g of guns) for (let x = g.x - 140; x < g.x + 140; x += 7) for (let d = g.d - 140; d < g.d + 140; d += 7) if (Math.hypot(x - g.x, d - g.d) < 140) for (const p of passes) expect(p.rule(x, d, d, cr.set(x, d, 5))).toBeNull();
});
it('冠水の水面は区画をまたいで 1 つ: 水路の両側で水の深さが大きくは変わらない（岸の線が区画の境で折れない）', () => {
  let n = 0, far = 0;
  for (let d = 150; d < 260; d += 9) for (let x = 0; x < P; x += 4) {
    const a = m.at(x, d), w = m.wet, i = m.map.id;
    if (!a.marsh || !m.at(x + 4, d).marsh || m.map.id === i) continue;
    n++;
    if (Math.abs(m.wet - w) > 0.3) far++;
  }
  expect(n).toBeGreaterThan(400);
  expect(far / n).toBeLessThan(0.05);
});
