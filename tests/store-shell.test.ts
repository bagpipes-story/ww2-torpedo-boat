// ストアの上の段と主ボタンの振る舞い（v0.13.7。ui/store-shell・ui/store-actions）を Phaser なしで動かす: 見た目ごとの字と押せるか・1 回目の押しの白い枠と縮む帯・取り消し・足りない時の割合の帯・
// 財布の下の一言（→ N 点・−N 点）と数の減り・保存できなかった一言。字（ui/store-label）と押す枠（ui/menu-ui）は偽物に替える（tests/store-raid-fx と同じ作法）。
import { afterEach, describe, expect, it, vi } from 'vitest';

interface FakeLabelT {
  text: string;
  shown: boolean;
  c: string;
  px: number;
  dead: boolean;
}
const labels: FakeLabelT[] = [];
interface FakeBtn {
  spec: { name?: string; bare?: boolean; title: string; skin: { stroke: number; subText?: string } };
  skin: { stroke: number };
  enabled: boolean;
  alpha: number;
  selected: boolean;
  onTap: () => void;
}
const buttons: FakeBtn[] = [];

vi.mock('../src/ui/store-label', () => ({
  StoreLabel: class {
    text = '';
    shown = true;
    width = 0;
    dead = false;
    constructor(_s: unknown, _x: number, _y: number, readonly px: number, public c: string) {
      labels.push(this);
    }
    set(s: string, _maxW?: number, _minK?: number, c?: string): number {
      this.text = s;
      if (c !== undefined) this.c = c;
      return (this.width = s.length * this.px * 0.6);
    }
    move(): this {
      return this;
    }
    color(c: string): this {
      this.c = c;
      return this;
    }
    show(v: boolean): this {
      this.shown = v;
      return this;
    }
    destroy(): void {
      this.dead = true;
    }
  },
}));
vi.mock('../src/ui/menu-ui', () => ({
  addBuildLabel: () => ({ width: 200, setScale: () => undefined, destroy: () => undefined }),
  MenuButton: class {
    enabled = true;
    alpha = 1;
    selected = false;
    skin: FakeBtn['skin'];
    constructor(_s: unknown, readonly spec: FakeBtn['spec'], readonly onTap: () => void) {
      this.skin = spec.skin;
      buttons.push(this);
    }
    setSkin(k: FakeBtn['skin']): void {
      this.skin = k;
    }
    setEnabled(v: boolean): void {
      this.enabled = v;
      this.alpha = v ? 1 : 0.45;
    }
    setAlpha(a: number): void {
      this.alpha = this.enabled ? a : a * 0.45;
    }
    setSelected(v: boolean): void {
      this.selected = v;
    }
    destroy(): void {}
  },
}));
vi.mock('../src/assets/trophy-art', () => ({ addTrophyImage: () => ({ visible: true, setVisible(v: boolean) { this.visible = v; return this; }, destroy: () => undefined }) }));

import type { StoreActionView } from '../src/ui/store-action-view';

interface Shell {
  tabs: unknown[];
  after(p: number | null): void;
  spend(from: number, price: number): void;
  notice(s: string): void;
  destroy(): void;
}
interface Actions {
  main: FakeBtn;
  alt: null;
  set(v: StoreActionView): void;
  confirm(t: string, s: string, ms: number, onLapse: () => void): void;
  destroy(): void;
}
const load = <T>(name: string): Promise<T> => import(/* @vite-ignore */ ['..', 'src', 'ui', name].join('/')) as Promise<T>;
const { StoreShell } = await load<{ StoreShell: new (scene: unknown, W: number, o: object, on: object) => Shell }>('store-shell');
const { StoreActions } = await load<{ StoreActions: new (scene: unknown, W: number, onTap: () => void) => Actions }>('store-actions');

/** 線と四角と時計だけのシーン（graphics は描いた四角の数を覚える） */
class Scene {
  rects: { visible: boolean; scaleX: number }[] = [];
  graphics: { fills: number; clears: number }[] = [];
  timers: { at: number; cb: () => void; dead: boolean; every: number; left: number }[] = [];
  now = 0;
  tweening = new Set<object>();
  /** 主ボタンの帯（線形に 1 → 0。最後の値を書いた同じコマで onComplete） */
  bars: { targets: { scaleX: number }; duration: number; onComplete: () => void; at: number }[] = [];
  add = {
    graphics: () => {
      const g = { fills: 0, clears: 0 } as Record<string, unknown> & { fills: number; clears: number };
      for (const k of ['setDepth', 'fillStyle', 'fillGradientStyle', 'lineStyle', 'strokeRect', 'lineBetween']) g[k] = () => g;
      g['fillRect'] = () => { g.fills++; return g; };
      g['clear'] = () => { g.fills = 0; g.clears++; return g; };
      g['destroy'] = () => undefined;
      this.graphics.push(g);
      return g;
    },
    rectangle: () => {
      const r = { visible: true, scaleX: 1 } as Record<string, unknown> & { visible: boolean; scaleX: number };
      for (const k of ['setOrigin', 'setDepth', 'setName']) r[k] = () => r;
      r['setVisible'] = (v: boolean) => { r.visible = v; return r; };
      r['setScale'] = (x: number) => { r.scaleX = x; return r; };
      r['destroy'] = () => undefined;
      this.rects.push(r);
      return r;
    },
  };
  tweens = {
    add: (c: { targets: { scaleX: number }; duration: number; onComplete: () => void }) => {
      const b = { ...c, at: this.now };
      this.tweening.add(c.targets);
      this.bars.push(b);
      return { remove: () => { this.tweening.delete(c.targets); this.bars = this.bars.filter((x) => x !== b); } };
    },
  };
  time = {
    addEvent: (c: { delay: number; repeat: number; callback: () => void }) => this.timer(c.delay, c.repeat + 1, c.callback),
    delayedCall: (ms: number, cb: () => void) => this.timer(ms, 1, cb),
  };
  private timer(every: number, left: number, cb: () => void): { remove: () => void } {
    const t = { at: this.now + every, cb, dead: false, every, left };
    this.timers.push(t);
    return { remove: () => void (t.dead = true) };
  }
  run(ms: number): void {
    for (let i = 0; i < ms; i += 10) {
      this.now += 10;
      for (const b of [...this.bars]) {
        b.targets.scaleX = Math.max(0, 1 - (this.now - b.at) / b.duration);
        if (b.targets.scaleX > 0) continue;
        this.bars = this.bars.filter((x) => x !== b);
        this.tweening.delete(b.targets);
        b.onComplete();
      }
      for (const t of this.timers) while (!t.dead && t.at <= this.now) { t.cb(); t.at += t.every; if (--t.left <= 0) t.dead = true; }
    }
  }
}
const seen = (): string[] => labels.filter((l) => l.shown && !l.dead && l.text !== '').map((l) => l.text);
afterEach(() => { labels.length = 0; buttons.length = 0; });

describe('主ボタン', () => {
  const v = (o: Partial<StoreActionView>): StoreActionView => ({ title: '交換する', sub: '6,000 点', enabled: true, act: 'buy', look: 'gold', ...o });
  it('見た目ごとに題と 2 行目だけが見え、押せない時も薄くしない（1 つの枠のまま）', () => {
    const sc = new Scene();
    let taps = 0;
    const a = new StoreActions(sc, 1560, () => taps++);
    a.set(v({}));
    expect(seen()).toEqual(['交換する', '6,000 点']);
    a.set(v({ sub: 'あと 2,000 点', enabled: false, act: 'none', look: 'short', ratio: 0.5 }));
    expect(seen()).toEqual(['交換する', 'あと 2,000 点']);
    expect([a.main.enabled, a.main.alpha]).toEqual([false, 1]);
    expect(sc.graphics[0]!.fills).toBe(3); // 暖かい地・帯の地・帯
    a.set(v({ title: '外す', sub: '今は装着中', act: 'toggle', look: 'glass' }));
    expect(seen()).toEqual(['外す', '今は装着中']);
    expect(sc.graphics[0]!.fills).toBe(0);
    expect(a.main.enabled).toBe(true);
    a.set(v({ title: 'ご褒美', sub: 'ハード史実デフォルト 6/13', enabled: false, act: 'none', look: 'reward' }));
    expect(seen()).toEqual(['ご褒美', 'ハード史実デフォルト 6/13']);
    expect(buttons).toHaveLength(1);
    expect(a.alt).toBeNull();
    buttons[0]!.onTap();
    expect(taps).toBe(1);
  });
  it('1 回目の押し: 白い枠と縮む帯・取り消し（set）で戻る', () => {
    const sc = new Scene();
    const a = new StoreActions(sc, 1560, () => undefined);
    a.set(v({}));
    expect(sc.rects.map((r) => r.visible)).toEqual([false, false]);
    a.confirm('本当に交換', '6,000 点 ・ もう一度押す', 3000, () => undefined);
    expect(seen()).toEqual(['本当に交換', '6,000 点 ・ もう一度押す']);
    expect(a.main.selected).toBe(true);
    expect(sc.rects.map((r) => r.visible)).toEqual([true, true]);
    expect(sc.tweening.size).toBe(1);
    a.set(v({}));
    expect([a.main.selected, sc.tweening.size, ...sc.rects.map((r) => r.visible)]).toEqual([false, 0, false, false]);
    expect(seen()).toEqual(['交換する', '6,000 点']);
  });
  it('待つ時計は帯 1 つ: 帯が見えて長さのある間だけ待ち、縮み切った同じコマで取り消しを呼ぶ。止めた帯は後から呼ばない', () => {
    const sc = new Scene();
    const a = new StoreActions(sc, 1560, () => undefined);
    const got: number[] = [];
    const lapse = (): void => {
      got.push(sc.now);
      a.set(v({})); // シーンの resetAction と同じ
    };
    a.set(v({}));
    a.confirm('本当に交換', '', 3000, lapse);
    sc.run(2990);
    expect([got, a.main.selected, sc.rects[1]!.visible, sc.rects[1]!.scaleX > 0]).toEqual([[], true, true, true]);
    sc.run(10);
    expect([got, a.main.selected, sc.rects[1]!.visible]).toEqual([[3000], false, false]);
    a.confirm('本当に交換', '', 3000, lapse);
    expect(sc.rects[1]!.scaleX).toBe(1);
    sc.run(1000);
    a.set(v({ title: '外す' })); // 別の札を選んだ
    a.confirm('本当に交換', '', 3000, lapse);
    sc.run(500);
    a.destroy(); // 作り直し・出る
    sc.run(9000);
    expect(got).toEqual([3000]);
  });
});

describe('上の段', () => {
  const make = (sc: Scene, o: object = {}): { shell: Shell; got: string[] } => {
    const got: string[] = [];
    const shell = new StoreShell(sc, 1560, { tab: 'gear', tabs: true, subs: ['交換できる 5', '6 隊 ・ 4 隻'], hot: [true, false], points: 21400, back: '← 任務一覧', note: '点はここだけに保存（別のアプリは別）', ...o }, { tab: (t: string) => got.push(t), back: () => got.push('back') });
    return { shell, got };
  };
  it('タブ 2 つ（交換できる方は琥珀）と戻る・保存の一言は括弧の前で 2 行・閉じていれば題', () => {
    const { got } = make(new Scene());
    // 字はボタンの題でなく StoreLabel（画素に合う字）。枠だけのボタン
    expect(buttons.map((b) => [b.spec.name, b.spec.title, b.spec.bare])).toEqual([['store-tab-gear', '', true], ['store-tab-ally', '', true], ['store-back', '', true]]);
    expect([buttons[0]!.selected, buttons[1]!.selected]).toEqual([true, false]);
    const color = (t: string): string => labels.find((l) => l.text === t)!.c;
    expect(color('交換できる 5')).toBe('#ffc66b');
    expect(color('6 隊 ・ 4 隻')).not.toBe('#ffc66b');
    buttons.forEach((b) => b.onTap());
    expect(got).toEqual(['gear', 'ally', 'back']);
    expect(seen()).toEqual(['艇の装備', '交換できる 5', '殴り込み', '6 隊 ・ 4 隻', '← 任務一覧', '点はここだけに保存', '（別のアプリは別）', '点', '所持', '21,400', '任務と殴り込みで貯まる']);
    labels.length = 0;
    buttons.length = 0;
    const closed = make(new Scene(), { tabs: false });
    expect(closed.shell.tabs).toHaveLength(0);
    expect(seen()).toContain('ストア');
    expect(seen()).toContain('任務の得点が貯まる');
  });
  it('1 回目の押しの「→ N 点」は取り消しで元の一言へ・交換の後は数が減り「−N 点」が少しの間出る', () => {
    const sc = new Scene();
    const { shell } = make(sc, { points: 11400 });
    shell.after(5400);
    expect(seen().slice(-1)).toEqual(['→ 5,400 点']);
    expect(seen()).not.toContain('任務と殴り込みで貯まる');
    shell.after(null);
    expect(seen()).toContain('任務と殴り込みで貯まる');
    shell.spend(21400, 10000);
    expect(seen()).toContain('21,400');
    expect(seen()).toContain('−10,000 点');
    sc.run(300);
    expect(seen()).toContain('16,400');
    sc.run(300);
    expect(seen()).toContain('11,400');
    sc.run(1300);
    expect(seen()).toContain('11,400');
    expect(seen()).not.toContain('−10,000 点');
    expect(seen()).toContain('任務と殴り込みで貯まる');
  });
  it('保存できなかった一言は 2 行で出て、消せる・片付けると時計が残らない', () => {
    const sc = new Scene();
    const { shell } = make(sc);
    shell.notice('保存できなかった（容量）。交換していない');
    expect(seen().slice(-2)).toEqual(['保存できなかった（容量）。', '交換していない']);
    shell.notice('');
    expect(seen()).not.toContain('交換していない');
    shell.spend(21400, 1000);
    shell.destroy();
    expect(sc.timers.every((t) => t.dead)).toBe(true);
    expect(seen()).toEqual([]);
  });
});
