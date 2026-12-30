// 命令の板の出入り（ui/order-plate。v0.13.20）: 終わった戦闘に空の板を残さない・「発見された！」は誰にも見えなくなれば引っ込む・できた後は 1 段の紺・字の描き直しは文が変わった時だけ。偽の scene とペンで数える。
import { describe, expect, it, vi } from 'vitest';
import { PLATE } from '../src/config/hud-sea-config';
import { createSeaView } from '../src/core/sea-view';

vi.mock('phaser', () => ({ default: { Scale: {}, Physics: {} } }));

const DT = 1 / 60;
interface Txt { text: string; visible: boolean; alpha: number; color: string; sets: number }
interface Plate {
  readonly shown: boolean;
  steady: boolean;
  readonly halfH: number;
  readonly midY: number;
  flash(text: string, s: number): void;
  endFlash(): void;
  hide(): void;
  draw(p: unknown): void;
  update(act: string, why: string, red: boolean, calm: boolean, sea: unknown, cardRight: number, textBottom: number, arrowDeg: number, arrowSpan: number, dt: number): void;
}
const { OrderPlate } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'order-plate'].join('/'))) as { OrderPlate: new (scene: unknown, pen: unknown) => Plate };

function mount(): { p: Plate; sea: ReturnType<typeof createSeaView>; texts: Txt[]; ink: () => { n: number; tints: number[] }; run: (s: number, act?: string, why?: string, red?: boolean, calm?: boolean) => void } {
  const texts: Txt[] = [];
  const scene = {
    add: {
      text: () => {
        const t = {
          text: '', visible: true, alpha: 1, color: '', sets: 0, width: 0,
          setOrigin() { return this; }, setDepth() { return this; }, setPosition() { return this; }, setScale() { return this; }, destroy() {},
          setVisible(v: boolean) { this.visible = v; return this; },
          setAlpha(a: number) { this.alpha = a; return this; },
          setColor(c: string) { this.color = c; return this; },
          setText(s: string) { this.sets++; this.text = s; this.width = s.length * 30; return this; },
        };
        texts.push(t);
        return t;
      },
    },
  };
  const pen = { frameOf: () => ({ w: 10, h: 10 }) };
  const p = new OrderPlate(scene, pen);
  const sea = createSeaView();
  sea.boatX = 652;
  sea.boatY = 500;
  return {
    p, sea, texts,
    ink: () => {
      const got = { n: 0, tints: [] as number[] };
      const add = (...a: number[]): void => { got.n++; got.tints.push(a.find((v, i) => i > 4 && v > 1000) ?? -1); };
      p.draw({ alpha: 1, imgXY: add, plate: add });
      return got;
    },
    run: (s, act = '', why = '', red = false, calm = false) => { for (let i = 0; i < Math.round(s / DT); i++) p.update(act, why, red, calm, sea, 354, 78, NaN, 0, DT); },
  };
}

describe('板の出入り', () => {
  it('hide: 字も板も、その場で消える（戦いが終わった後に、字の無い板だけが残らない）', () => {
    const { p, texts, ink, run } = mount();
    run(1, '南東へ全速で転舵', '米PT 航過！', true);
    expect([p.shown, ink().n > 3]).toEqual([true, true]);
    p.hide();
    expect([p.shown, ink().n, texts.some((t) => t.visible)]).toEqual([false, 0, false]);
  });
  it('「発見された！」: 誰にも見えなくなれば引っ込む。ただし 0.4 秒は出ている', () => {
    const long = mount();
    long.p.flash('発見された！', 1.2);
    long.run(1);
    expect(long.p.shown).toBe(true); // 見えている間は 1.2 秒
    const cut = mount();
    cut.p.flash('発見された！', 1.2);
    let shown = 0;
    for (let i = 0; i < 120; i++) {
      cut.p.endFlash();
      cut.run(DT);
      if (cut.texts[0]!.text !== '' && cut.p.shown && cut.texts[0]!.alpha > 0.9) shown += DT;
    }
    expect(shown).toBeGreaterThan(0.2);
    expect(cut.p.shown).toBe(false);
    const late = mount();
    late.p.flash('発見された！', 1.2);
    late.run(0.6);
    late.p.endFlash();
    late.run(0.5);
    expect(late.p.shown).toBe(false);
  });
  it('できた後（calm）は、わけの段が閉じ、赤い地が消えて紺に。字は描き直さない', () => {
    const { p, texts, ink, run } = mount();
    run(1, '南東へ全速で転舵', '米PT 航過！', true);
    const before = texts.map((t) => t.sets);
    expect(p.halfH * 2).toBe(PLATE.h2);
    run(0.4, '南東へ全速で転舵', '米PT 航過！', true, true);
    expect(texts.map((t) => t.sets)).toEqual(before);
    expect(texts[1]!.alpha).toBeLessThan(0.05);
    expect(texts[0]!.alpha).toBeCloseTo(0.7, 1);
    expect(ink().tints).toContain(0x0d1a2b);
    run(DT * 3, '南東へ全速で転舵', '米PT 航過！', true);
    expect(texts[0]!.sets).toBe(before[0]);
  });
  it('できた後の板は、自艇が動いても反対側へ跳ばず、その場で先に去る。また言われれば、空いた側に出る', () => {
    const { p, sea, run } = mount();
    const say = (s: number, calm: boolean): void => run(s, '南東へ全速で転舵', '米PT 航過！', true, calm);
    say(1.2, false);
    const y = p.midY;
    expect(y).toBeLessThan(sea.boatY);
    say(0.1, true);
    sea.boatY = 150; // 高い所へ動いた: 赤い板なら下へ移る
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      say(DT, true);
      if (p.shown) seen.push(p.midY);
    }
    expect(p.shown).toBe(false);
    expect(Math.max(...seen)).toBeLessThanOrEqual(y + 1); // 自艇の下へは出ない
    say(0.5, false); // 大きく外れた: また赤で、今の空いた側に
    expect([p.shown, p.midY > sea.boatY]).toEqual([true, true]);
  });
  it('落ちてくる爆弾の板（steady）: 自艇が高い所へ動いても、消えるまで同じ側。続けて落ちる次の板も、すぐなら同じ側をひいきする', () => {
    for (const steady of [false, true]) {
      const { p, sea, run } = mount();
      p.steady = steady;
      sea.boatY = 300;
      const seen = new Set<number>();
      for (let i = 0; i < 78; i++) {
        if (i === 40) sea.boatY = 225; // 舵を切ってカメラが動いた
        run(DT, '転舵！', '爆弾投下！', true);
        if (p.shown) seen.add(Math.sign(p.midY - sea.boatY));
      }
      expect([...seen]).toEqual(steady ? [-1] : [-1, 1]);
    }
  });
  it('字の描き直しは文が変わった時だけ・数字だけの違いは半秒に 1 回', () => {
    const { texts, run } = mount();
    for (let k = 0; k < 60; k++) run(DT, `浅瀬 ${300 - k} m 減速`);
    expect(texts[0]!.sets).toBeLessThanOrEqual(4);
    const n = texts[0]!.sets;
    run(2, '浅瀬 200 m 減速');
    expect(texts[0]!.sets).toBeLessThanOrEqual(n + 1);
  });
});
