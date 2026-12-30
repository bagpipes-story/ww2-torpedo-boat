// 舵輪の外の輪（ui/helm-ring）と、縁のすぐ内の方位の印（ui/helm-marks）。v0.13.20: 赤い輪は見つかって 2.4 秒だけ太く、その後は静まる（殴り込みはもっと細く）・照らされた時と撃たれた時は 1 秒・見失われかけの弧はいつも太い・
// 金の盤の間は琥珀を沈める・［切替］でもう見つかっている隊に乗っても叫ばない。印は互いにもつまみにも重ならない。
import { describe, expect, it } from 'vitest';
import { DIAL_MARK, DIAL_STATE_R, DIAL_X, DIAL_Y } from '../src/config/hud-dial-config';
import { INK_AMBER, INK_RED } from '../src/config/hud-ink-config';
import { STEALTH_LIT, STEALTH_NEAR, STEALTH_SAFE, STEALTH_SEEN, createHudView, type HudView } from '../src/core/hud-view';

interface Arc { r: number; w: number; from: number; to: number; ink: number; a: number; soft: boolean }
interface Img { f: string; x: number; y: number }
const load = async (m: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ ['..', 'src', 'ui', m].join('/'))) as Record<string, unknown>;
const { HelmRing } = (await load('helm-ring')) as unknown as { HelmRing: new (v: HudView) => { t: number; flash01: number; tick(dt: number): void; draw(p: unknown): void } };
const { HelmMarks } = (await load('helm-marks')) as unknown as { HelmMarks: new (pen: unknown, v: HudView, stick: unknown) => { t: number; tick(dt: number): void; draw(p: unknown): void } };

class Pen {
  arcs: Arc[] = [];
  imgs: Img[] = [];
  frameOf(n: string): string { return n; }
  arc(_x: number, _y: number, r: number, w: number, from: number, to: number, ink: number, a: number, _a1?: number, soft = false): void { this.arcs.push({ r, w, from, to, ink, a, soft }); }
  line(): void {}
  img(f: string, x: number, y: number): void { this.imgs.push({ f, x, y }); }
}

function ring(o: Partial<HudView> = {}): { v: HudView; after: (s: number, ov?: Partial<HudView>) => Arc } {
  const v = Object.assign(createHudView(), { hp: 100, hold01: 1 }, o);
  const h = new HelmRing(v);
  return {
    v,
    after: (s, ov = {}) => {
      Object.assign(v, ov);
      for (let i = 0; i < Math.round(s * 60); i++) h.tick(1 / 60);
      const p = new Pen();
      h.draw(p);
      const main = p.arcs.filter((a) => !a.soft && a.r === DIAL_STATE_R);
      return main.at(-1) ?? { r: 0, w: 0, from: 0, to: 0, ink: 0, a: 0, soft: false };
    },
  };
}

describe('舵輪の外の輪（ui/helm-ring）', () => {
  it('見つかって 2.4 秒は太い赤、その後は細く淡い線へ。照らされた・撃たれた時は 1 秒だけまた太い。火災で少しずつ減る HP では太くしない', () => {
    const { v, after } = ring();
    expect(after(1).w).toBe(0);
    expect(after(0.3, { stealth: STEALTH_SEEN })).toMatchObject({ w: 4.8, a: 1, ink: INK_RED });
    expect(after(1.9).w).toBe(4.8);
    const quiet = after(1.2);
    expect([quiet.w, quiet.a]).toEqual([3, 0.7]);
    expect(after(0.4, { stealth: STEALTH_LIT }).w).toBe(4.8);
    expect(after(1.4).w).toBe(3);
    v.hp -= 8;
    expect(after(0.4).w).toBe(4.8);
    expect(after(1.4).w).toBe(3);
    for (let i = 0; i < 60; i++) after(1 / 60, { hp: v.hp - 0.05 });
    expect(after(1 / 60).w).toBe(3);
  });
  it('殴り込みの静かな輪は 2 px・50%', () => {
    const { after } = ring({ squadMax: 3 });
    const q = after(5, { stealth: STEALTH_SEEN });
    expect([q.w, q.a]).toEqual([2, 0.5]);
  });
  it('見失われかけの弧は、静まった後も太いまま縮む。赤い命令の板か上限の赤い輪が出ている間は引く', () => {
    const { after } = ring();
    after(5, { stealth: STEALTH_SEEN });
    const arc = after(1, { hold01: 0.5 });
    expect(arc.w).toBeGreaterThan(4.7);
    expect([arc.from, arc.to]).toEqual([0, 180]);
    expect(after(1, { over: true }).w).toBeLessThan(3.1);
    expect(after(1, { over: false, plateRed: true }).w).toBeLessThan(3.1);
  });
  it('［切替］でもう見つかっている隊に乗れば、静かな輪から始まる', () => {
    const { after } = ring({ squadMax: 3 });
    after(1);
    expect(after(0.2, { seat: 5, stealth: STEALTH_SEEN, hp: 40 }).w).toBeLessThan(2.1);
    after(1, { seat: 6, stealth: STEALTH_SAFE });
    expect(after(0.3, { stealth: STEALTH_SEEN }).w).toBe(4.8);
  });
  it('敵がそばの琥珀の輪は、魚雷の盤が金の間 0.4 倍', () => {
    const { after } = ring({ stealth: STEALTH_NEAR });
    const a = after(0.1);
    expect(a.ink).toBe(INK_AMBER);
    expect(after(0.1, { gold01: 1 }).a / a.a).toBeCloseTo(0.4, 6);
  });
});

describe('縁のすぐ内の方位の印（ui/helm-marks）', () => {
  const at = (o: Partial<HudView>, knob: [number, number] = [DIAL_X, DIAL_Y]): Img[] => {
    const v = Object.assign(createHudView(), o);
    const p = new Pen();
    const m = new HelmMarks(p, v, { knobX: knob[0], knobY: knob[1] });
    for (let i = 0; i < 120; i++) m.tick(1 / 60);
    m.draw(p);
    return p.imgs;
  };
  it('ふだんは点・菱形・十字だけ。「帰れ」の間だけ家', () => {
    expect(at({ homeDeg: 40, enemyDeg: 200, planeDeg: 300, radarDeg: 120 }).map((q) => q.f)).toEqual(['mDot', 'mCross', 'mDiamond', 'mDot']);
    expect(at({ homeDeg: 40, goHome: true }).map((q) => q.f)).toEqual(['glow', 'lamp44', 'home']);
    expect(at({})).toEqual([]);
  });
  it('4 つが近い方位に固まっても、互いにもつまみにも重ならない', () => {
    for (const goHome of [false, true]) {
      for (const knob of [[DIAL_X, DIAL_Y], [DIAL_X + 70, DIAL_Y - 70], [DIAL_X + 110, DIAL_Y]] as [number, number][]) {
        for (let d = 0; d < 360; d += 15) {
          const list = at({ homeDeg: d, enemyDeg: d + 3, planeDeg: d + 7, radarDeg: d - 4, goHome }, knob).filter((q) => q.f !== 'glow' && q.f !== 'lamp44');
          expect(list).toHaveLength(4);
          const half = (q: Img): number => (q.f === 'home' ? DIAL_MARK.home : DIAL_MARK.small);
          for (let i = 0; i < 4; i++) {
            if (Math.hypot(list[i]!.x - DIAL_X, list[i]!.y - DIAL_Y) > 30) expect(Math.hypot(list[i]!.x - knob[0], list[i]!.y - knob[1]), `${d} つまみ`).toBeGreaterThan(32 + half(list[i]!) - 1);
            for (let j = i + 1; j < 4; j++) expect(Math.hypot(list[i]!.x - list[j]!.x, list[i]!.y - list[j]!.y), `${goHome} ${knob} ${d}: ${i}-${j}`).toBeGreaterThan(half(list[i]!) + half(list[j]!) - 1);
          }
        }
      }
    }
  });
});
