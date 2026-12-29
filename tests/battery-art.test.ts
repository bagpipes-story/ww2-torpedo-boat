// 沿岸砲の絵（v0.13.17。ユーザー 2026-12-28「海岸と森の絵とついでに沿岸砲も描き直してください」）: 2 種類の選び・4 枚の絵と色（回る砲は敵の赤・砲台は陸の色）・縁の溶け・砲口と絵の先が合う・反動・射界の輪の網の目（塗りは海の上だけ・半径は規則と同じ）。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BATTERY_CUT_FRONDS, BATTERY_PALMS, batteryArcMesh, batteryDir, recoilAt } from '../src/assets/battery-shape';
import { groundTexels, paintGroundRows } from '../src/assets/battery-ground';
import { drain, type Steps } from '../src/assets/steps';
import { barrelBox, reliefBatteryBarrel, reliefBatteryBase, reliefBatteryMount } from '../src/assets/relief-battery';
import { BATTERY_ARC_ART, BATTERY_ART_UNITS, BATTERY_LOOKS, batteryLookOf, type BatterySite } from '../src/config/battery-art-config';
import { stepRelief } from '../src/assets/relief-queue';
import { fakeArtScene, isEnemyHue, shareOf, srcModule, type MadeArt, type PaintFn } from './relief-kit';

const { ensureBatteryArt, prepareBatteryArt, stepBatteryPrep } = await srcModule<{ ensureBatteryArt: PaintFn; prepareBatteryArt: PaintFn; stepBatteryPrep: () => boolean }>('assets', 'battery-art');
const KINDS: readonly BatterySite[] = ['field', 'heavy', 'pit'];
const read = (f: string): string => readFileSync(f, 'utf8');

describe('種類の選び', () => {
  it('data の砲の id で選ぶ: us_03 の 75 mm は field・us_07 の 21 cm は heavy・知らない砲は field。地図の大きさは前のまま（120 m・192 m）', () => {
    const field = (JSON.stringify(JSON.parse(read('data/risk_events.json'))).match(/"id":"(type41_75mm)"/) ?? [])[1]!;
    expect(batteryLookOf(field).kind).toBe('field');
    expect(read('data/missions_seed.json')).toContain('"id": "skoda_21cm"');
    expect(batteryLookOf('skoda_21cm').kind).toBe('heavy');
    expect(batteryLookOf('unknown').kind).toBe('field');
    expect([0, 1, 2].map((i) => batteryLookOf('skoda_21cm', i).site)).toEqual(['heavy', 'pit', 'pit']); // ハードで増える 2 門は簡単な砲座
    expect([0, 1].map((i) => batteryLookOf(field, i).site)).toEqual(['field', 'field']);
    expect(BATTERY_ART_UNITS * BATTERY_LOOKS.field.scale).toBe(120);
    expect(BATTERY_ART_UNITS * BATTERY_LOOKS.heavy.scale).toBe(192);
  });
});

describe('4 枚の絵', () => {
  it('地面・砲台・砲架・砲身。回る砲は敵の赤・砲台は陸の色・同じ物を 2 度作らない', () => {
    for (const kind of KINDS) {
      const made: MadeArt[] = [];
      const scene = fakeArtScene(made, []) as never;
      ensureBatteryArt(scene, BATTERY_LOOKS[kind]);
      const gun = BATTERY_LOOKS[kind].kind;
      expect(made.map((m) => m.key).sort()).toEqual([`tex-shore-barrel-${gun}`, `tex-shore-battery-${kind}`, `tex-shore-ground-${kind}`, `tex-shore-mount-${gun}`]);
      const of = (k: string): Uint8ClampedArray => made.find((m) => m.key === `tex-shore-${k}-${k === 'mount' || k === 'barrel' ? gun : kind}`)!.img!;
      expect(shareOf(of('mount'), isEnemyHue)).toBeGreaterThan(0.98);
      expect(shareOf(of('barrel'), isEnemyHue)).toBeGreaterThan(0.98);
      expect(shareOf(of('battery'), (c) => c.s > 0.45 && (c.h >= 340 || c.h <= 12) && c.v > 0.3)).toBeLessThan(0.01); // 砲台に赤を混ぜない
      ensureBatteryArt(scene, BATTERY_LOOKS[kind]);
      expect(made).toHaveLength(4);
    }
  });
  it('出撃準備の間に 1 仕事ずつ作っても同じ画素（砲台の影が地面に入る）・途中で出撃しても残りを作り切る', () => {
    const paint = (f: (s: never) => void): string[] => {
      const made: MadeArt[] = [];
      f(fakeArtScene(made, []) as never);
      return made.map((m) => `${m.key} ${createHash('sha1').update(m.img!).digest('hex')}`);
    };
    const whole = paint((s) => ensureBatteryArt(s, BATTERY_LOOKS.heavy));
    expect(paint((s) => {
      prepareBatteryArt(s, ['skoda_21cm', 'skoda_21cm']);
      let n = 0;
      while (stepBatteryPrep()) n++;
      expect(n).toBeGreaterThan(200); // 数 ms より短い切れ（1 切れは盛り土 20 行・地面 3 行・影 2 方位まで）
    })).toEqual(paint((s) => { ensureBatteryArt(s, BATTERY_LOOKS.heavy); ensureBatteryArt(s, BATTERY_LOOKS.pit); })); // 2 門目は簡単な砲座（砲の絵は同じ物を使う）
    expect(paint((s) => {
      prepareBatteryArt(s, ['skoda_21cm']);
      for (let i = 0; i < 40; i++) stepBatteryPrep();
      ensureBatteryArt(s, BATTERY_LOOKS.heavy);
    })).toEqual(whole);
    const field = paint((s) => ensureBatteryArt(s, BATTERY_LOOKS.field));
    expect(paint((s) => { // 選択画面で us_07 を作りかけたまま us_03 へ替えた: 残りの仕事は捨て、絵は同じ
      prepareBatteryArt(s, ['skoda_21cm']);
      for (let i = 0; i < 60; i++) stepBatteryPrep();
      prepareBatteryArt(s, ['type41_75mm']);
      while (stepBatteryPrep()) { /* 全部 */ }
      expect(stepRelief()).toBe(false); // 重い砲の仕事が列に残っていない
    }).filter((k) => /field/.test(k))).toEqual(field);
    prepareBatteryArt(fakeArtScene([], []) as never, []); // 砲台の無い任務: 仕事なし
    expect(stepBatteryPrep()).toBe(false);
  }, 20_000);
  it('立体は絵の枠の内（縁の画素に物が無い）・砲身の絵の先が砲口（回り軸から gunLen）', () => {
    for (const kind of KINDS) {
      const l = BATTERY_LOOKS[kind];
      const d = 2;
      const built = (q: ReturnType<typeof reliefBatteryBase>): typeof q => { drain(q.dress!() as Steps); return q; };
      for (const make of [(w: number, h: number) => built(reliefBatteryBase(l, d, w, h, 8)), (w: number, h: number) => built(reliefBatteryMount(l, d, w, h, 8)), (w: number, h: number) => built(reliefBatteryBarrel(l, d, w, h, 8))]) {
        const n = 260;
        const { F } = make(n, n);
        for (let i = 0; i < n; i++) expect(F.m[i]! + F.m[i * n]!, kind).toBe(0);
      }
      const b = barrelBox(l);
      const { F } = built(reliefBatteryBarrel(l, d, 64, 160, 8));
      let top = 0;
      while (!F.m.subarray(top * F.w, (top + 1) * F.w).some((m) => m !== 0)) top++;
      expect(Math.abs((top - F.pad) / d - (b.cy - l.gunLen)), kind).toBeLessThan(1.6);
    }
  });
  it('地面: 縁は 0 まで溶ける・まん中は濃い・同じ物は同じ画素・浜（砲の北 50 単位より先）には掛からない（field）', () => {
    for (const kind of KINDS) {
      const n = groundTexels(BATTERY_LOOKS[kind]);
      const px = new Uint8ClampedArray(n * n * 4);
      for (let y = 0; y < n; y += 50) paintGroundRows(BATTERY_LOOKS[kind], px, y, Math.min(n, y + 50), null);
      const a = (x: number, y: number): number => px[(y * n + x) * 4 + 3]!;
      for (let i = 0; i < n; i++) expect(Math.max(a(i, 0), a(0, i), a(n - 1, i)), kind).toBeLessThan(8);
      expect(a(n >> 1, n >> 1)).toBeGreaterThan(232);
      if (kind === 'field') for (let x = 0; x < n; x++) expect(a(x, Math.floor(n / 2 - 56 * 1.5))).toBe(0);
      const again = new Uint8ClampedArray(n * n * 4);
      paintGroundRows(BATTERY_LOOKS[kind], again, 0, n, null);
      expect(Buffer.compare(Buffer.from(again.buffer), Buffer.from(px.buffer))).toBe(0);
    }
  });
  it('椰子は海の側の射界（±65°）を空け、葉まで絵の内。切った葉も絵の内', () => {
    for (const [deg, q, len] of BATTERY_PALMS) {
      expect(Math.abs(((deg + 180) % 360) - 180)).toBeGreaterThan(65);
      expect(q + len).toBeLessThan(BATTERY_ART_UNITS / 2 + 2);
    }
    for (const [, q, len] of BATTERY_CUT_FRONDS) expect(q + len / 2).toBeLessThan(BATTERY_ART_UNITS / 2);
  });
  it('反動: 撃った直後に一番下がり、ゆっくり戻って 0', () => {
    expect(recoilAt(0, 0.5)).toBe(0);
    expect(recoilAt(0.04, 0.5)).toBeCloseTo(1);
    expect(recoilAt(0.2, 0.5)).toBeGreaterThan(recoilAt(0.4, 0.5));
    expect(recoilAt(0.5, 0.5)).toBe(0);
    expect(recoilAt(Infinity, 0.5)).toBe(0);
  });
});

describe('射界の輪', () => {
  it.each([[900, 60], [2600, 600]])('半径 %d m・岸まで %d m: 線は規則の半径・塗りは岸の線から landFade の内で消える・中はほとんど塗らず縁の内側だけ光る（v0.13.17 IP1）', (r, shore) => {
    const v = batteryArcMesh(r, shore);
    expect(v.length % 3).toBe(0);
    let at = 0;
    for (const [x, y, a] of v) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      expect(y).toBeLessThanOrEqual(1e-6); // 海の側の半円だけ
      const d = Math.hypot(x, y);
      expect(d).toBeLessThanOrEqual(r + BATTERY_ARC_ART.glow[0] + 5);
      if (Math.abs(d - r) < BATTERY_ARC_ART.line && -y > shore) at = Math.max(at, a);
      if (d < r - 40 && -y < shore - BATTERY_ARC_ART.landFade - 1) expect(a).toBeLessThan(1e-6);
    }
    expect(at).toBeGreaterThanOrEqual(0.75); // 前の線の α
    // 赤は縁に集める（ユーザーの言葉 2026-12-29「沿岸砲の圏内だと赤色になるので余計にみづらいです」）: 縁から 0.15 × 半径より内は 4% まで・縁のすぐ内は 0.2 以上
    const near = r - BATTERY_ARC_ART.line - BATTERY_ARC_ART.soft - 1;
    const inside = v.filter(([x, y]) => Math.hypot(x, y) < r * 0.85);
    expect(inside.length).toBeGreaterThan(50);
    for (const [, , a] of inside) expect(a).toBeLessThanOrEqual(0.04);
    for (const deg of [0, 20, -35]) {
      const [sx, sy] = batteryDir(deg);
      expect(v.some(([x, y, a]) => Math.hypot(x, y) > near && Math.hypot(x, y) < r && Math.hypot(x - sx * r, y - sy * r) < r * 0.06 && a >= 0.2)).toBe(true);
    }
  });
});

describe('作法', () => {
  it('300 行以下・Math.random なし・砲弾の絵は砲口を出るまで隠す・論理は書かない', () => {
    for (const f of ['src/assets/battery-art.ts', 'src/assets/battery-ground.ts', 'src/assets/battery-shape.ts', 'src/assets/relief-battery.ts', 'src/assets/relief-battery-field.ts', 'src/assets/relief-battery-heavy.ts', 'src/assets/relief-heap.ts', 'src/assets/relief-palm.ts', 'src/config/battery-art-config.ts', 'src/systems/battery-arc.ts', 'src/systems/shore-battery.ts']) {
      expect(read(f).split('\n').length, f).toBeLessThanOrEqual(300);
      expect(read(f), f).not.toMatch(/Math\.random/);
    }
    expect(read('src/systems/shore-battery.ts')).toContain('const out = dx * dx + dy * dy > out2;');
  });
});
