// ストアの「艇の装備」のタブと流れ（v0.13.7。ui/store-gear-view・store-gear-strip・scenes/store-scene）を Phaser なしで動かす偽物: 出来事（on・off・emit）を持つ物とシーン・tween と時計。
// 知らない口（setDepth など）は自分を返すだけ。src の物は vi.mock の工場から読まれても回らないように import しない。
type Fn = (...a: never[]) => unknown;

export class Emitter {
  readonly map = new Map<string, { fn: Fn; ctx: unknown }[]>();
  on(ev: string, fn: Fn, ctx?: unknown): this {
    this.map.set(ev, [...(this.map.get(ev) ?? []), { fn, ctx }]);
    return this;
  }
  once(ev: string, fn: Fn, ctx?: unknown): this {
    const once = ((...a: never[]) => { this.off(ev, once, ctx); fn.apply(ctx, a); }) as Fn;
    return this.on(ev, once, ctx);
  }
  off(ev: string, fn: Fn, ctx?: unknown): this {
    this.map.set(ev, (this.map.get(ev) ?? []).filter((h) => !(h.fn === fn && (ctx === undefined || h.ctx === ctx))));
    return this;
  }
  emit(ev: string, ...a: unknown[]): void {
    for (const h of [...(this.map.get(ev) ?? [])]) (h.fn as (...x: unknown[]) => unknown).apply(h.ctx, a);
  }
  count(): number {
    return [...this.map.values()].reduce((n, l) => n + l.length, 0);
  }
}

/** 物 1 つ: 決まった欄（x・y・visible・alpha・name・dead）と出来事。ほかの口は自分を返す */
export interface Thing extends Emitter {
  kind: string;
  x: number;
  y: number;
  visible: boolean;
  alpha: number;
  name: string;
  dead: boolean;
  input: { enabled: boolean };
  [k: string]: unknown;
}
export function thing(kind: string, init: Record<string, unknown> = {}): Thing {
  const o = Object.assign(new Emitter(), { kind, x: 0, y: 0, visible: true, alpha: 1, name: '', dead: false, scaleX: 1, input: { enabled: true }, ...init }) as unknown as Thing;
  const set: Record<string, (...a: never[]) => void> = {
    setVisible: (v: boolean) => { o.visible = v; }, setAlpha: (a: number) => { o.alpha = a; }, setName: (n: string) => { o.name = n; }, setX: (x: number) => { o.x = x; }, setY: (y: number) => { o.y = y; },
    setPosition: (x: number, y: number) => { o.x = x; o.y = y; }, destroy: () => { o.dead = true; },
  };
  const p: Thing = new Proxy(o, {
    get: (t, k) => {
      if (typeof k !== 'string' || k in t) return Reflect.get(t, k) as unknown;
      const f = set[k];
      return (...a: never[]) => { f?.(...a); return p; };
    },
  });
  return p;
}

interface Tween {
  targets: Record<string, number>[];
  end: Record<string, number>;
  start: Record<string, number>[] | null;
  duration: number;
  delay: number;
  t: number;
  dead: boolean;
  c: { onUpdate?: Fn; onComplete?: Fn; callbackScope?: unknown };
}
const KEEP = new Set(['targets', 'duration', 'delay', 'ease', 'yoyo', 'repeat', 'onUpdate', 'onComplete', 'callbackScope']);

export class KitScene {
  readonly things: Thing[] = [];
  readonly input = new Emitter();
  readonly events = new Emitter();
  private readonly tw: Tween[] = [];
  private readonly timers: { at: number; cb: () => void; dead: boolean }[] = [];
  now = 0;
  private readonly reg = new Map<string, unknown>();
  readonly registry = { get: (k: string) => this.reg.get(k), set: (k: string, v: unknown) => void this.reg.set(k, v), remove: (k: string) => void this.reg.delete(k) };
  readonly textures = { exists: (): boolean => true, get: () => ({}), getFrame: () => ({ width: 340, height: 200 }) };
  readonly add: Record<string, (...a: unknown[]) => Thing> = Object.fromEntries(
    ['image', 'rectangle', 'graphics', 'zone', 'circle', 'container', 'text'].map((k) => [k, (x: unknown, y: unknown) => {
      const t = thing(k, { x: typeof x === 'number' ? x : 0, y: typeof y === 'number' ? y : 0 });
      this.things.push(t);
      return t;
    }]),
  );
  readonly time = {
    delayedCall: (ms: number, cb: () => void) => {
      const t = { at: this.now + ms, cb, dead: false };
      this.timers.push(t);
      return { remove: () => void (t.dead = true) };
    },
  };
  readonly tweens = {
    add: (c: Record<string, unknown>) => {
      const end: Record<string, number> = {};
      for (const [k, v] of Object.entries(c)) if (!KEEP.has(k) && typeof v === 'number') end[k] = v;
      this.tw.push({ targets: [c['targets']].flat() as Record<string, number>[], end, start: null, duration: Number(c['duration'] ?? 0), delay: Number(c['delay'] ?? 0), t: 0, dead: false, c });
    },
    killTweensOf: (t: unknown) => {
      for (const w of this.tw) if ([t].flat().some((x) => w.targets.includes(x as Record<string, number>))) w.dead = true;
    },
  };
  run(ms: number): void {
    for (let i = 0; i < ms; i += 10) {
      this.now += 10;
      for (const w of [...this.tw]) {
        if (w.dead || (w.t += 10) < w.delay) continue;
        w.start ??= w.targets.map((o) => ({ ...Object.fromEntries(Object.keys(w.end).map((k) => [k, o[k]!])) }));
        const f = Math.min(1, (w.t - w.delay) / Math.max(1, w.duration));
        w.targets.forEach((o, j) => { for (const k of Object.keys(w.end)) o[k] = w.start![j]![k]! + (w.end[k]! - w.start![j]![k]!) * f; });
        w.c.onUpdate?.call(w.c.callbackScope as never);
        if (f >= 1) {
          w.dead = true;
          w.c.onComplete?.call(w.c.callbackScope as never);
        }
      }
      for (const t of [...this.timers]) if (!t.dead && t.at <= this.now) { t.dead = true; t.cb(); }
    }
  }
}

/** ui/store-label の代わり */
export class KitLabel {
  static all: KitLabel[] = [];
  text = '';
  shown = true;
  width = 0;
  dead = false;
  constructor(_s: unknown, public x: number, public y: number, readonly px: number, public c: string) {
    KitLabel.all.push(this);
  }
  set(s: string, _maxW?: number, _minK?: number, c?: string): number {
    this.text = s;
    if (c !== undefined) this.c = c;
    return (this.width = [...s].length * this.px * 0.6);
  }
  move(x: number, y?: number): this {
    this.x = x;
    if (y !== undefined) this.y = y;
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
}
export class KitNextTag {
  readonly width = 30;
  place(): this { return this; }
  show(): this { return this; }
  destroy(): void {}
}
/** ui/menu-ui の MenuButton の代わり */
export class KitButton {
  static all: KitButton[] = [];
  selected = false;
  dead = false;
  constructor(_s: unknown, readonly spec: { readonly name?: string; readonly title: string }, readonly tap: () => void) {
    KitButton.all.push(this);
  }
  setSelected(v: boolean): void { this.selected = v; }
  destroy(): void { this.dead = true; }
}
/** 絵の列の代わり: すぐ描けている（show(false)） */
export class KitQueue {
  static wants: string[] = [];
  want(p: { key: string } | readonly { key: string }[], show: (fresh: boolean) => void): void {
    KitQueue.wants.push([p].flat().map((x) => (x as { key: string }).key).join('+'));
    show(false);
  }
  destroy(): void {}
}
/** Phaser の、この画面が値として使う所 */
export const PHASER = {
  default: {
    BlendModes: { ADD: 1 },
    Scenes: { Events: { UPDATE: 'update', SHUTDOWN: 'shutdown' } },
    Input: { Events: { POINTER_DOWN: 'pointerdown', POINTER_MOVE: 'pointermove', POINTER_UP: 'pointerup', POINTER_UP_OUTSIDE: 'pointerupoutside', GAMEOBJECT_POINTER_DOWN: 'pointerdown', GAMEOBJECT_POINTER_UP: 'pointerup' } },
    Scene: class {},
  },
};
/** src の module を変数の名で読む（DOM の型を引く module を tsconfig.node の網へ入れない＝tests/store-shell と同じ） */
export const load = <T>(...path: string[]): Promise<T> => import(/* @vite-ignore */ ['..', 'src', ...path].join('/')) as Promise<T>;
