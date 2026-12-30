// 命令の板・命中の印・家への合図・狙った艦（v0.13.20。ui/plate-place・stamp-place・core/home-call・aim-pick）の純粋な決め
import { describe, expect, it } from 'vitest';
import { KEEP, PLATE, PLATE_FLIP_S, STAMP } from '../src/config/hud-sea-config';
import { aimMissDeg, meetS } from '../src/core/aim-pick';
import { HOME_CALL, HomeCall, HomeGate } from '../src/core/home-call';
import { SEA_ENEMY, SEA_FRIEND, SEA_LABEL, createSeaView, pushSeaBox, seaCover, type SeaView } from '../src/core/sea-view';
import { SeededRng } from '../src/core/rng';
import { interceptHeadingDeg } from '../src/core/torpedo-solver';
import { PlatePlacer, type PlateIn } from '../src/ui/plate-place';
import { clampX, clampY, stampSpot, sunkUp } from '../src/ui/stamp-place';

const DT = 1 / 60;
const at = (W: number, over: Partial<PlateIn> = {}): PlateIn => ({ W, w: 360, h: PLATE.h2, cardRight: 354, textBottom: 78, arrowDeg: NaN, arrowSpan: 0, ring: 0, hold: false, ...over });
const sea = (x: number, y: number): SeaView => {
  const v = createSeaView();
  v.boatX = x;
  v.boatY = y;
  return v;
};
const circle = (x: number, y: number, hw: number, hh: number, cx: number, cy: number, r: number): boolean => Math.hypot(Math.max(0, Math.abs(cx - x) - hw), Math.max(0, Math.abs(cy - y) - hh)) < r;

describe('命令の板', () => {
  it('ふだんは自艇のすぐ上（約 100 px）、画面の上の方にいる時は下。行きと帰りの境は違う', () => {
    const p = new PlatePlacer();
    p.step(sea(652, 500), at(1304), DT);
    expect([p.x, 500 - p.y]).toEqual([652, PLATE.gap + PLATE.h2 / 2]);
    const q = new PlatePlacer();
    q.step(sea(652, 200), at(1304), DT);
    expect(q.y).toBeGreaterThan(200 + PLATE.gap);
    for (let i = 0; i < 120; i++) q.step(sea(652, 262), at(1304), DT); // 境の間では替えない
    expect(q.y).toBeGreaterThan(262);
    for (let i = 0; i < 120; i++) q.step(sea(652, 420), at(1304), DT);
    expect(q.y).toBeLessThan(420);
  });
  it('どこに自艇がいても、板は押す物・舵輪・札・上の行に掛からず画面の内', () => {
    const { pause, dial, tubes, gun, column } = KEEP;
    for (const W of [1280, 1304, 1344]) for (let bx = 330; bx <= W - 330; bx += 40) for (let by = 150; by <= 620; by += 30) for (const w of [160, 360, PLATE.maxW]) {
      const p = new PlatePlacer();
      p.step(sea(bx, by), at(W, { w }), DT);
      const say = `${W} (${bx},${by}) ${w} → ${p.x},${p.y}`;
      const [hw, hh] = [w / 2, PLATE.h2 / 2];
      expect(p.x - hw >= 14 && p.x + hw <= W - 14 && p.y - hh >= 78 && p.y + hh <= 692, say).toBe(true);
      expect(circle(p.x, p.y, hw, hh, dial.x, dial.y, 134), say).toBe(false);
      expect(circle(p.x, p.y, hw, hh, pause.x, pause.y, pause.r - 8), say).toBe(false);
      expect(circle(p.x, p.y, hw, hh, W - tubes.dx, tubes.y, tubes.r), say).toBe(false);
      expect(circle(p.x, p.y, hw, hh, W - gun.dx, gun.y, 56), say).toBe(false);
      if (p.y - hh < 440) expect(p.x + hw, say).toBeLessThanOrEqual(W - column.dx);
      if (p.y - hh < KEEP.card.y1) expect(p.x - hw, say).toBeGreaterThanOrEqual(354);
      if (w <= 360 && bx > 460 && bx < W - 460) expect(Math.abs(p.y - by) - hh, `自艇に重ねない ${say}`).toBeGreaterThanOrEqual(20);
    }
  });
  it('見えている敵の船・見越し点・守る船の上には置かない（空いた側があれば）', () => {
    for (const kind of [SEA_ENEMY, SEA_FRIEND]) {
      const v = sea(652, 420);
      pushSeaBox(v, kind, 652, 310, 60, 40);
      const p = new PlatePlacer();
      p.step(v, at(1304), DT);
      expect(seaCover(v, 0, p.x, p.y, 180, PLATE.h2 / 2)).toBe(0);
    }
    const v = sea(652, 420);
    v.leadOn = true;
    v.leadX = 660;
    v.leadY = 300;
    const p = new PlatePlacer();
    p.step(v, at(1304), DT);
    expect(Math.abs(p.x - 660) > 180 || Math.abs(p.y - 300) > PLATE.h2 / 2).toBe(true);
    const n = sea(652, 420);
    pushSeaBox(n, SEA_LABEL, 652, 310, 60, 14); // 海の上の字は板の場所を替えない
    const q = new PlatePlacer();
    q.step(n, at(1304), DT);
    expect(q.y).toBeLessThan(420);
  });
  it('場所を替えるのは 1 秒に 1 回まで（敵の船が板の下を出入りしても）', () => {
    const r = new SeededRng(7);
    const p = new PlatePlacer();
    let t = 0;
    let last = -Infinity;
    for (let i = 0; i < 60 * 40; i++) {
      t += DT;
      const v = sea(652 + Math.sin(t) * 160, 400 + Math.sin(t * 0.7) * 180);
      for (let k = 0; k < 4; k++) pushSeaBox(v, SEA_ENEMY, 300 + ((t * 90 + k * 260) % 760), 160 + r.next() * 380, 50, 24);
      p.step(v, at(1304), DT);
      if (!p.moved) continue;
      if (last > 0) expect(t - last).toBeGreaterThanOrEqual(PLATE_FLIP_S - DT);
      last = t;
    }
    expect(last).toBeGreaterThan(0);
  });
  it('hold の間は、敵の船が下に来ても場所を替えない（自艇に掛かる時だけ替える）。引っ込んで出直す時（wake）は選び直してよい', () => {
    const p = new PlatePlacer();
    p.step(sea(652, 400), at(1304, { hold: true }), DT);
    const v = sea(652, 400);
    pushSeaBox(v, SEA_ENEMY, 652, 300, 60, 30);
    let moves = 0;
    for (let i = 0; i < 180; i++) {
      p.step(v, at(1304, { hold: true }), DT);
      if (p.moved) moves++;
    }
    expect([moves, p.y < 400]).toEqual([0, true]);
    p.wake();
    p.step(v, at(1304, { hold: true }), DT);
    expect([p.moved, p.y > 400]).toEqual([true, true]);
    for (let i = 0; i < 180; i++) {
      p.step(sea(652, 400), at(1304, { hold: true }), DT);
      expect(p.moved).toBe(false);
    }
  });
  it('曲がれと言う板は、初めから広い側に出る: 舵を切って自艇が画面の上の縁まで動いても、反対側へ跳ばない', () => {
    // 南へ曲がれば上の縁へ、北へ曲がれば下の縁へ動く
    for (const [deg, y1] of [[180, 124], [0, 596]] as const) {
      for (const y0 of [300, 360, 420, 470]) {
        const p = new PlatePlacer();
        let moves = -1; // 初めの 1 回は出る所を選ぶだけ
        for (let i = 0; i < 80; i++) {
          p.step(sea(560 + i * 2, y0 + Math.sign(y1 - y0) * Math.min(i * 6, Math.abs(y1 - y0))), at(1304, { arrowDeg: deg, hold: true }), DT);
          if (p.moved) moves++;
        }
        expect([moves, p.y > y1], `${deg} ${y0}`).toEqual([0, deg === 180]);
      }
    }
  });
  it('曲がれの矢印のある側では、矢印の外まで離れる（両脇の矢印は、艇首がどこを向いても 2 つとも見る）', () => {
    for (let h = 0; h < 360; h += 10) {
      const v = sea(652, 450);
      const p = new PlatePlacer();
      p.step(v, at(1304, { arrowDeg: h, arrowSpan: 62 }), DT);
      for (const s of [-62, 62]) {
        const d = ((h + s) * Math.PI) / 180;
        const [ax, ay] = [652 + Math.sin(d) * 60, 450 - Math.cos(d) * 60];
        expect(Math.abs(ax - p.x) >= 180 + 20 || Math.abs(ay - p.y) >= PLATE.h2 / 2 + 20, `${h} ${s}`).toBe(true);
      }
    }
  });
  it('全景では上の行の下', () => {
    const v = sea(300, 600);
    v.pano = true;
    const p = new PlatePlacer();
    p.step(v, at(1304), DT);
    expect([p.x, p.y]).toEqual([652, 78 + 12 + PLATE.h2 / 2]);
  });
});

const UP = STAMP.up;
const spotOf = (): { dx: number; dy: number; fixed: boolean; own: boolean } => ({ dx: 0, dy: 0, fixed: false, own: false });
describe('命中の印', () => {
  it('爆発のすぐ上。押す物の外・自艇とほかの船に重ねない・当たった艦そのものはよけない', () => {
    const o = spotOf();
    const v = sea(652, 500);
    pushSeaBox(v, SEA_ENEMY, 700, 300, 60, 30);
    stampSpot(v, 1304, 700, 310, 130, 70, UP, o, null);
    expect(o).toEqual({ dx: 0, dy: -STAMP.up, fixed: false, own: false });
    pushSeaBox(v, SEA_FRIEND, 700, 200, 90, 30); // 上に味方の船
    stampSpot(v, 1304, 700, 310, 130, 70, UP, o, null);
    expect(seaCover(v, 1, 700 + o.dx, 310 + o.dy, 130, 70)).toBe(0);
    for (const W of [1280, 1304, 1344]) for (let x = -200; x < W + 200; x += 60) for (let y = -60; y < 780; y += 60) {
      stampSpot(v, W, x, y, 130, 70, UP, o, null);
      if (x < -40 || x > W + 40 || y < -40 || y > 760) expect(o.fixed || o.own).toBe(true);
      const py = o.fixed ? o.dy : o.own ? 500 + o.dy : clampY(y + o.dy, 70);
      const px = o.fixed ? o.dx : o.own ? 652 + o.dx : clampX(W, x + o.dx, 130, py + 70);
      expect(px - 130 >= STAMP.left && px + 130 <= W - STAMP.right && py >= STAMP.top && py <= STAMP.bottom).toBe(true);
      expect(circle(px, py, 130, 70, W - KEEP.gun.dx, KEEP.gun.y, 56) || circle(px, py, 130, 70, W - KEEP.tubes.dx, KEEP.tubes.y, KEEP.tubes.r), `${W} ${x} ${y}`).toBe(false);
      expect(Math.abs(px - 652) >= 130 + 30 || Math.abs(py - 500) >= 70 + 30, `${W} ${x} ${y}`).toBe(true);
    }
  });
  it('爆発が画面の上の縁のすぐ内で、自艇も上にいる: どの所も同じ高さへ押されて自艇に掛かるなら、自艇の横へ（自艇は隠れない）', () => {
    const o = spotOf();
    for (const [bx, by, x, y] of [[512, 174, 350, -28], [479, 210, 302, -9], [652, 190, 652, -30], [900, 200, 1000, 10]] as const) {
      const v = sea(bx, by);
      pushSeaBox(v, SEA_FRIEND, bx + 80, by - 90, 175, 38); // 命令の板
      stampSpot(v, 1304, x, y, 112, 74, UP, o, null);
      const [px, py] = o.own ? [bx + o.dx, by + o.dy] : o.fixed ? [o.dx, o.dy] : [clampX(1304, x + o.dx, 112, y + o.dy + 74), clampY(y + o.dy, 74)];
      expect(Math.abs(px - bx) >= 112 + 30 || Math.abs(py - by) >= 74 + 30, `${bx},${by} ${x},${y} → ${px},${py}`).toBe(true);
    }
    const v = sea(479, 210);
    stampSpot(v, 1304, 302, -9, 112, 74, UP, o, null);
    expect([o.own, o.dx > 112]).toEqual([true, true]);
  });
  it('撃沈は命中より高く: 名の行の下の端も、沈んでいく駆逐艦の船体（ふだんの引きで半分 約 45 px）より上', () => {
    const o = spotOf();
    stampSpot(sea(652, 600), 1304, 652, 420, 150, 90, STAMP.upSunk, o, null);
    expect(o.dy).toBe(-STAMP.upSunk);
    expect(STAMP.upSunk - 58 - 18).toBeGreaterThan(45); // 58＝字から名の行まで・18＝行の高さの半分（ui/stamp）
    const v = sea(652, 600);
    expect(sunkUp(v, 652, 420)).toBe(STAMP.upSunk);
    pushSeaBox(v, SEA_ENEMY, 655, 400, 20, 80); // 縦を向いた長い船（上の端 320）
    pushSeaBox(v, SEA_ENEMY, 300, 100, 40, 90); // 当たっていない船は見ない
    expect(420 - sunkUp(v, 652, 420) + 76).toBeLessThan(320);
    pushSeaBox(v, SEA_ENEMY, 655, 300, 20, 200);
    expect(sunkUp(v, 652, 420)).toBe(STAMP.upMax);
  });
});

describe('命中の知らせ（爆発が画面の外）', () => {
  it('爆発の側か、自艇のすぐ横に出す。自艇に掛からず、続けての拍（撃沈！）は同じ所', () => {
    const o = spotOf();
    for (const [bx, by] of [[652, 500], [652, 220], [420, 360], [900, 360]] as const) {
      const v = sea(bx, by);
      for (const [x, y] of [[2600, 360], [-900, 200], [652, -700], [700, 1500], [2200, -400]] as const) {
        stampSpot(v, 1304, x, y, 130, 70, UP, o, null);
        expect(o.fixed || o.own).toBe(true);
        const [px, py] = o.own ? [bx + o.dx, by + o.dy] : [o.dx, o.dy];
        expect(Math.abs(px - bx) >= 130 + 60 || Math.abs(py - by) >= 70 + 60, `${bx},${by} ${x},${y} → ${px},${py}`).toBe(true);
        const was = { ...o };
        stampSpot(v, 1304, x + 30, y + 10, 130, 70, UP, o, was);
        expect(o).toEqual(was);
      }
    }
    stampSpot(sea(652, 500), 1304, 2600, 300, 130, 70, UP, o, null);
    expect(o.own ? 652 + o.dx : o.dx).toBeGreaterThan(820); // 右の旗艦なら右に
  });
  it('撃って離れる時（艦は北、自艇は画面の上の方）: 反対の南でなく、自艇の横に', () => {
    const o = spotOf();
    stampSpot(sea(652, 169), 1304, 700, -260, 130, 70, UP, o, null);
    expect(o.own).toBe(true);
    expect(Math.abs(o.dy)).toBeLessThan(40);
  });
});

describe('家への合図', () => {
  const run = (h: HomeCall, s: number, off: number): number => {
    let a = 0;
    for (let i = 0; i < s * 60; i++) a = h.step(true, 90 + off, 90, DT);
    return a;
  };
  it('「帰投せよ」で 6 秒、その後は 60 度より外れて 10 秒続けた時だけもう一度', () => {
    const h = new HomeCall();
    expect(run(h, 3, 0)).toBe(1);
    expect(run(h, HOME_CALL.showS - 3 + 1, 0)).toBe(0);
    expect(run(h, 30, 50)).toBe(0);
    expect(run(h, HOME_CALL.driftS - 1, 90)).toBe(0);
    expect(run(h, 2, 90)).toBeGreaterThan(0.9);
    expect(h.step(false, 0, 90, 1)).toBe(0);
  });
});

describe('帰る段を始める時（HomeGate）', () => {
  it('同じ瞬間の命中の印が消えるまで待つ・始まった後の印では引っ込めない・取り消されれば戻る', () => {
    const g = new HomeGate();
    expect(g.step(true, false, DT)).toBe(false); // 印はこのフレームの後で立つ
    for (let i = 0; i < 180; i++) expect(g.step(true, true, DT)).toBe(false);
    let n = 0;
    while (!g.step(true, false, DT)) n++;
    expect(n * DT).toBeCloseTo(0.2, 1);
    expect(g.step(true, true, DT)).toBe(true);
    expect(g.step(false, false, DT)).toBe(false);
    expect(g.step(true, false, DT)).toBe(false);
  });
});

describe('狙った艦', () => {
  it('会合の秒と向きは魚雷の解き方（core/torpedo-solver）と同じ', () => {
    const r = new SeededRng(3);
    for (let i = 0; i < 300; i++) {
      const s = { x: r.next() * 2000 - 1000, y: r.next() * 2000 - 1000, headingDeg: r.next() * 360, speedMps: r.next() * 12 };
      const v = 17;
      const t = meetS(0, 0, v, s);
      const h = (s.headingDeg * Math.PI) / 180;
      const [vx, vy] = [Math.sin(h) * s.speedMps, -Math.cos(h) * s.speedMps];
      expect(Math.hypot(s.x + vx * t, s.y + vy * t)).toBeCloseTo(v * t, 5);
      expect(aimMissDeg(0, 0, interceptHeadingDeg(0, 0, v, s.x, s.y, vx, vy)!, v, s)).toBeCloseTo(0, 5);
    }
  });
});
