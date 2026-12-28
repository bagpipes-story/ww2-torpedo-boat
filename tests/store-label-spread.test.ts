// 編成の画面とストアを初めて開く時の字の分け描き（v0.13.16。ui/store-label の spreadLabels）を、偽の Text で動かす: 寸法はその場で決まる・絵は何コマかに分けて残らず描く・描くまでは出さない・
// 2 回目からと、ほかの画面では今までどおり同じコマに全部（交換の後の作り直しでちらつかない）。
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Emitter } from './store-gear-kit';

const drawn: string[] = [];
interface FakeTextT { text: string; width: number; visible: boolean; willRender(cam: unknown): boolean }
const made: FakeTextT[] = [];
vi.mock('phaser', () => {
  class Text {
    width = 0;
    height = 0;
    visible = true;
    padding = {};
    lineSpacing = 0;
    scaleX = 1;
    canvas = {};
    context = {};
    text = '';
    scene: unknown;
    style = { color: '', align: '', syncFont: () => undefined, getTextMetrics: () => ({ ascent: 10, descent: 4, fontSize: 14 }) };
    constructor(scene: unknown) { this.scene = scene; made.push(this as unknown as FakeTextT); }
    updateText(): this { drawn.push(this.text); this.width = this.text.length * 10 + 12; this.height = 26; return this; }
    updateDisplayOrigin(): this { return this; }
    setText(t: string): this { this.text = t; return this.updateText(); }
    setColor(): this { return this.updateText(); }
    setVisible(v: boolean): this { this.visible = v; return this; }
    willRender(): boolean { return this.visible; }
    setDepth(): this { return this; }
    setAlpha(): this { return this; }
    setName(): this { return this; }
    setScale(): this { return this; }
    setOrigin(): this { return this; }
    setPosition(): this { return this; }
    destroy(): void { this.scene = undefined; }
  }
  return { default: { GameObjects: { Text, GetTextSize: (_t: unknown, _m: unknown, l: string[]) => ({ width: Math.max(...l.map((s) => s.length)) * 10, height: 14 * l.length }) } } };
});
vi.mock('../src/config/game-config', () => ({ RENDER_SCALE: 1, DEPTH: { hud: 1000 } }));
vi.mock('../src/config/ui-config', () => ({ hudTextStyle: () => ({}) }));

interface Label { width: number; set(t: string): number; destroy(): void }
interface Mod { spreadLabels(scene: unknown, name: string): void; StoreLabel: new (scene: unknown, x: number, y: number, px: number, c: string) => Label }
let M: Mod;
beforeAll(async () => { M = (await import(['..', 'src', 'ui', 'store-label'].join('/'))) as Mod; }); // DOM の型を読まないように計算したパスで
/** 分け描きの途中か（preupdate を聞いているか） */
const busy = (e: Emitter): boolean => (e.map.get('preupdate') ?? []).length > 0;
const sceneOf = (): { events: Emitter; add: { existing: (t: unknown) => unknown } } => ({ events: new Emitter(), add: { existing: (t) => t } });
const open = (name: string, n: number) => {
  drawn.length = made.length = 0;
  const scene = sceneOf();
  M.spreadLabels(scene, name);
  const labels = Array.from({ length: n }, (_, i) => { const l = new M.StoreLabel(scene, 0, 0, 20, '#fff'); l.set(`t${String(i).padStart(2, '0')}`); return l; });
  return { scene, labels };
};

describe('字の分け描き（spreadLabels）', () => {
  it('初めて開く画面: 幅は全部その場で決まり、絵は次のコマから分けて 1 回ずつ。描くまでは出さず、描き終えたら聞くのをやめる', () => {
    const { scene, labels } = open('a', 40);
    expect(labels.every((l) => l.width === 30)).toBe(true);
    const first = drawn.length;
    expect(first).toBeLessThan(12);
    expect(made.filter((t) => t.willRender(null))).toHaveLength(first);
    labels[39]!.set('new!'); // 描く前に替わった字は、替わった後の 1 回だけ
    expect([labels[39]!.width, drawn.length]).toEqual([40, first]);
    labels[38]!.destroy(); // 描く前に消えた字は描かない
    scene.events.emit('preupdate'); // 作ったコマ
    expect(drawn.length).toBe(first);
    let frames = 0;
    while (busy(scene.events) && frames < 20) { const n = drawn.length; scene.events.emit('preupdate'); frames++; expect(drawn.length - n).toBeLessThan(16); }
    expect(frames).toBeLessThanOrEqual(5);
    expect([...drawn].sort()).toEqual([...Array.from({ length: 38 }, (_, i) => `t${String(i).padStart(2, '0')}`), 'new!'].sort());
    expect(made.filter((t) => t.willRender(null))).toHaveLength(39); // 消えた 1 つのほかはみな出る
  });
  it('2 回目からと、途中で閉じた後の別の画面は、同じコマに全部描く', () => {
    open('a', 40);
    expect(drawn).toHaveLength(40);
    const b = open('b', 40);
    expect(drawn.length).toBeLessThan(12);
    b.scene.events.emit('shutdown');
    expect(busy(b.scene.events)).toBe(false);
    open('b', 40);
    expect(drawn).toHaveLength(40);
  });
});
