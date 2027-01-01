// 上の 1 行の譲り方（ui/info-line。v0.13.20）: 出たばかりの出来事は 1.5 秒は譲らない。悪い知らせはふつうの出来事を待たない。画面が別の隊へ動いた訳（LINE_URGENT）だけは、悪い知らせも待たない。
import { describe, expect, it, vi } from 'vitest';
import { LINE_EVENT, LINE_GUIDE, LINE_NONE, LINE_URGENT, TONE_BAD, TONE_PLAIN } from '../src/ui/line-level';

vi.mock('phaser', () => ({ default: { Scale: {}, Physics: {} } }));
/** 字の絵は作らず、出した文だけを覚える */
vi.mock('../src/ui/rich-text', () => ({
  RichText: class {
    text = '';
    visible = false;
    alpha = 1;
    readonly measure = (t: string, px: number): number => t.length * px;
    setDepth(): this { return this; }
    setVisible(v: boolean): this { this.visible = v; return this; }
    setAlpha(a: number): this { this.alpha = a; return this; }
    show(t: string): void { this.text = t; }
    place(): void {}
  },
}));
interface Line { readonly full: string; update(want: string, kind: number, tone: number, dt: number): void }
const { InfoLine } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'info-line'].join('/'))) as { InfoLine: new (scene: unknown, pen: unknown) => Line };

const DT = 1 / 60;
const mount = (): { l: Line; say: (s: number, want: string, kind?: number, tone?: number) => string } => {
  const l = new InfoLine({}, { frameOf: () => ({ w: 10, h: 10 }) });
  return { l, say: (s, want, kind = LINE_EVENT, tone = TONE_BAD) => { for (let i = 0; i < Math.round(s / DT); i++) l.update(want, want === '' ? LINE_NONE : kind, tone, DT); return l.full; } };
};

describe('出来事の行の譲り方', () => {
  it('悪い知らせの後の悪い知らせは 1.5 秒待つ。画面が別の隊へ動いた訳だけは待たない', () => {
    const a = mount();
    a.say(0.5, '第 1 隊の艇が沈没（残り 1 隻）');
    expect(a.say(0.5, '駆逐艦が沈没')).toBe('第 1 隊の艇が沈没（残り 1 隻）');
    expect(a.say(0.6, '駆逐艦が沈没')).toBe('駆逐艦が沈没');
    const b = mount();
    b.say(0.5, '第 1 隊の艇が沈没（残り 1 隻）');
    expect(b.say(DT * 2, '第 1 隊 全滅 ・ 第 2 隊に乗った', LINE_URGENT)).toBe('第 1 隊 全滅 ・ 第 2 隊に乗った');
    expect(b.say(0.5, '案内', LINE_GUIDE, TONE_PLAIN)).toBe('第 1 隊 全滅 ・ 第 2 隊に乗った'); // 出た後は、ほかの出来事と同じに 1.5 秒は譲らない
  });
});
