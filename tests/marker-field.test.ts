// 縁の印の通り道と置き場（ui/marker-rim・marker-field。v0.13.20）: 押す物・札・舵輪・字の行・先の印に掛からない・自艇の反対側へ回らない・縁から深く入らない・同じ向きなら動かない
import { describe, expect, it } from 'vitest';
import { KEEP, PIN, RIM } from '../src/config/hud-sea-config';
import { SEA_LABEL, createSeaView, pushSeaBox } from '../src/core/sea-view';
import { MarkerField, createMarkerSlot } from '../src/ui/marker-field';
import { buildRim } from '../src/ui/marker-rim';

const { HUD_KEEP } = (await import(/* @vite-ignore */ ['..', 'scripts', 'headless', 'hud-page.mjs'].join('/'))) as { HUD_KEEP: Record<'card' | 'pause' | 'dial' | 'tubes' | 'gun' | 'column', Record<'x' | 'dx' | 'y' | 'r' | 'h' | 'half', number>> };
const WIDTHS = [1280, 1304, 1344, 1560];
const HALF = 34;
type Box = [number, number, number, number];
const box = (x: number, y: number): Box => [x - HALF, y - PIN.up, x + HALF, y + PIN.down];
const over = (a: Box, b: Box): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const circleHit = (b: Box, cx: number, cy: number, r: number): boolean => Math.hypot(Math.max(b[0] - cx, 0, cx - b[2]), Math.max(b[1] - cy, 0, cy - b[3])) < r;
/** 押す物と札（絵の大きさ）に掛かるか */
function blocked(W: number, b: Box, cardRight: number, top: number): string {
  if (over(b, [0, 0, cardRight, KEEP.card.y1 - 50])) return '札';
  if (circleHit(b, 174, 546, 134)) return '舵輪';
  if (circleHit(b, 56, 297, 32) || circleHit(b, 56, 217, 30) || circleHit(b, 56, 377, 30) || circleHit(b, 118, 257, 30) || circleHit(b, 118, 337, 30)) return '丸';
  if (circleHit(b, W - 88, 560, 64) || circleHit(b, W - 232, 589, 56)) return '魚雷・機銃';
  if (over(b, [W - 112, top - 44, W, 448])) return '技能';
  return '';
}
/** 自艇の点（前を見越すので、針路の逆の側へ寄る） */
const BOATS: readonly (readonly [number, number])[] = [[0, 360], [0, 545], [0, 175], [-185, 360], [185, 360], [-130, 490]];

describe('通り道', () => {
  it('どの幅・札の幅・技能の数でも、印の箱は押す物に掛からず画面の内', () => {
    for (const W of WIDTHS) for (const card of [354, 440]) for (const top of [404, 304, 204, 104]) {
      const r = buildRim({ W, cardRight: card, columnTop: top });
      for (let i = 0; i < r.n; i++) {
        const b = box(r.x[i]!, r.y[i]!);
        expect(b[0] >= -2 && b[2] <= W + 2 && b[1] >= 0 && b[3] <= 720, `${W} ${card} ${top} ${r.x[i]},${r.y[i]}`).toBe(true);
        expect(blocked(W, b, card, top), `${W} ${card} ${top} ${r.x[i]},${r.y[i]}`).toBe('');
      }
    }
  });
});

describe('帰る段の大きい帰投の印', () => {
  it('1.28 倍に大きくなっても、どの盤・札・丸の当たりにも掛からない（画面を通しで見る網 scripts/headless/hud-sweep と同じ寸法）', () => {
    const K = HUD_KEEP;
    for (const W of WIDTHS) for (const card of [354, 440]) for (const top of [404, 304, 204, 104]) {
      const r = buildRim({ W, cardRight: card, columnTop: top });
      for (let i = 0; i < r.n; i++) {
        const [x, y] = [Math.min(W - 46, Math.max(46, r.x[i]!)), Math.max(46, r.y[i]!)]; // ui/edge-marker の LOUD_EDGE
        const b: Box = [x - 32, y - 33, x + 32, y + 49];
        const hit = circleHit(b, K.dial.x, K.dial.y, K.dial.r) ? '舵輪' : circleHit(b, K.pause.x, K.pause.y, K.pause.r) ? '丸' : circleHit(b, W - K.tubes.dx, K.tubes.y, K.tubes.r) ? '魚雷'
          : circleHit(b, W - K.gun.dx, K.gun.y, K.gun.r) ? '機銃' : over(b, [W - K.column.dx, top - K.column.half, W, 454]) ? '技能' : over(b, [K.card.x, K.card.y, card, K.card.y + K.card.h]) ? '札' : '';
        expect(hit, `${W} ${card} ${top} ${x},${y}`).toBe('');
      }
    }
  });
});

describe('置き場', () => {
  const field = (W: number, bx: number, by: number, text = false): MarkerField => {
    const f = new MarkerField(W, 354, 104);
    const sea = createSeaView();
    sea.boatX = W / 2 + bx;
    sea.boatY = by;
    f.begin(sea);
    if (text) f.keep(380, 0, W - 330, 80);
    f.keep(f.boatX - 57, by - 57, f.boatX + 57, by + 57);
    return f;
  };
  it('印は自艇から見て物のある側に出る（差は 68 度まで）・押す物に掛からない', () => {
    for (const W of WIDTHS) for (const [bx, by] of BOATS) for (const text of [false, true]) for (let a = 0; a < 360; a += 5) {
      const f = field(W, bx, by, text);
      const d = (a * Math.PI) / 180;
      const [ux, uy] = [Math.sin(d), -Math.cos(d)];
      const ok = f.place(f.boatX + ux * 1500, by + uy * 1500, HALF, PIN.up, PIN.down, createMarkerSlot());
      if (!ok) continue;
      const [px, py] = [f.out.x - f.boatX, f.out.y - by];
      const cos = (px * ux + py * uy) / Math.hypot(px, py);
      expect(cos, `${W} (${bx},${by}) ${a}`).toBeGreaterThanOrEqual(Math.cos((RIM.maxDeg * Math.PI) / 180) - 1e-6);
      expect(blocked(W, box(f.out.x, f.out.y), 354, 104), `${W} (${bx},${by}) ${a}`).toBe('');
    }
  });
  it('1 つ目の印（家）は字の 2 行があっても、ほぼどの向きでも出る', () => {
    let lost = 0;
    let all = 0;
    for (const W of WIDTHS) for (const [bx, by] of BOATS) for (let a = 0; a < 360; a += 3) {
      const f = field(W, bx, by, true);
      const d = (a * Math.PI) / 180;
      all++;
      if (!f.place(f.boatX + Math.sin(d) * 1500, by - Math.cos(d) * 1500, HALF, PIN.up, PIN.down, createMarkerSlot())) lost++;
    }
    expect(lost / all).toBeLessThan(0.02);
  });
  it('1.28 倍に大きくなった帰投の印も、［任務］と知らせの 1 行（2 段でも）の下をくぐって上の縁に出る。道から 122 px より内へは入らない', () => {
    const K = 1.28;
    for (const W of WIDTHS) for (const bottom of [89, 116]) for (const by of [430, 545]) for (let a = -16; a <= 16; a += 4) {
      const f = field(W, 0, by);
      f.keep(380, 0, W - 330, bottom);
      const d = (a * Math.PI) / 180;
      expect(f.place(W / 2 + Math.sin(d) * 1500, by - Math.cos(d) * 1500, HALF * K, PIN.up * K, PIN.down * K, createMarkerSlot()), `${W} ${bottom} ${by} ${a}`).toBe(true);
      const out = f.out.y - PIN.up * K >= bottom || f.out.x + HALF * K <= 380 || f.out.x - HALF * K >= W - 330;
      expect(out).toBe(true);
      expect(f.out.y).toBeLessThanOrEqual(RIM.top + Math.max(...RIM.textDips) + 0.5);
    }
  });
  it('家が北で自艇が画面の上に寄っていても、帰投の大きい印は［任務］の下・知らせの横に出る（燃料切れ間近に家を見失わせない）', () => {
    const K = 1.28;
    const f = new MarkerField(1304, 314, 204);
    for (const by of [118, 126, 134]) for (const a of [-40, -25, -16, 16, 25, 40]) {
      const sea = createSeaView();
      sea.boatX = 652 + Math.sign(a) * 24; // 真北に近い時だけは空かない（知らせの文が距離を持つ）
      sea.boatY = by;
      f.begin(sea);
      f.keep(538, 0, 767, 89); // 燃料少 ・ 帰投せよ
      f.keep(395, 0, 910, 46); // ［任務］
      f.keep(f.boatX - 57, by - 57, f.boatX + 57, by + 57);
      const d = (a * Math.PI) / 180;
      expect(f.place(f.boatX + Math.sin(d) * 3900, by - Math.cos(d) * 3900, PIN.half * K + 2, PIN.up * K, PIN.down * K, createMarkerSlot()), `${by} ${a}`).toBe(true);
      expect(Math.sign(f.out.x - f.boatX), `${by} ${a}`).toBe(Math.sign(a));
    }
  });
  it('海の上の隊の番号の横に並ばず（番号の印と並んで 2 桁に読める）、その下の艇にも乗らない。1 字でない名札は今までどおり', () => {
    for (const W of WIDTHS) for (let a = 0; a < 360; a += 4) {
      const f = new MarkerField(W, 440, 204);
      const d = (a * Math.PI) / 180;
      const [bx, by] = [W / 2, 400];
      expect(f.place(bx + Math.sin(d) * 1500, by - Math.cos(d) * 1500, 20, 24, 24, createMarkerSlot())).toBe(true); // 名札の無い時に置く所
      const at = [f.out.x, f.out.y] as const;
      for (const [ox, oy] of [[0, 0], [-30, 0], [30, 0], [0, -40]] as const) {
        const sea = createSeaView();
        sea.boatX = bx;
        sea.boatY = by;
        const [nx, ny] = [at[0] + ox, at[1] + oy];
        pushSeaBox(sea, SEA_LABEL, nx, ny, 10, 17); // 隊の番号（艇は 40 px 下）
        f.begin(sea);
        if (!f.place(bx + Math.sin(d) * 1500, by - Math.cos(d) * 1500, 20, 24, 24, createMarkerSlot())) continue;
        const [dx, dy] = [Math.abs(f.out.x - nx), f.out.y - ny];
        expect(dx >= 20 + 10 + 12 || dy <= -(24 + 17) || dy >= 24 + 17 + 46, `${W} ${a} ${ox},${oy} → ${dx.toFixed(0)},${dy.toFixed(0)}`).toBe(true);
      }
    }
  });
  it('同じ向きに 6 つ重なっても互いに掛からず、入らない物は出さない', () => {
    for (const W of WIDTHS) for (let a = 0; a < 360; a += 10) {
      const f = field(W, 0, 360);
      const done: Box[] = [];
      for (let i = 0; i < 6; i++) {
        const d = ((a + i * 3) * Math.PI) / 180;
        if (!f.place(W / 2 + Math.sin(d) * 1500, 360 - Math.cos(d) * 1500, HALF, PIN.up, PIN.down, createMarkerSlot())) continue;
        const b = box(f.out.x, f.out.y);
        for (const o of done) expect(over(b, o), `${W} ${a} ${i}`).toBe(false);
        done.push(b);
      }
      expect(done.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('物がゆっくり動く間、印は跳ばない（前と同じずらし方をひいき）', () => {
    const f = new MarkerField(1304, 354, 204);
    const sea = createSeaView();
    sea.boatX = 652;
    sea.boatY = 500;
    const slot = createMarkerSlot();
    let last: [number, number] | null = null;
    let jumps = 0;
    for (let i = 0; i < 720; i++) {
      f.begin(sea);
      f.keep(400, 0, 900, 80);
      const d = (i * 0.5 * Math.PI) / 180;
      if (!f.place(652 + Math.sin(d) * 2000, 500 - Math.cos(d) * 2000, HALF, PIN.up, PIN.down, slot)) {
        last = null;
        continue;
      }
      if (last && Math.hypot(f.out.x - last[0], f.out.y - last[1]) > 60) jumps++;
      last = [f.out.x, f.out.y];
    }
    expect(jumps).toBeLessThanOrEqual(8); // 1 周で字の行をくぐる所だけ
  });
  it('海の上の名札（隠れ場所の名など）をよける', () => {
    const f = new MarkerField(1304, 354, 204);
    const sea = createSeaView();
    sea.boatX = 652;
    sea.boatY = 360;
    pushSeaBox(sea, SEA_LABEL, 652, 34, 60, 14);
    f.begin(sea);
    expect(f.place(652, -900, HALF, PIN.up, PIN.down, createMarkerSlot())).toBe(true);
    expect(over(box(f.out.x, f.out.y), [592, 20, 712, 48])).toBe(false);
  });
});
