// ストアの殴り込みのタブの左の列とドックの行（ui/store-raid-panel・store-track-row・store-dock）を Phaser なしで動かす小さな偽物（v0.13.1 IP3-4c。見直し「IP3-4b の動きはソースの pin だけで
// 振る舞いの試験が無い」）: 物の作り（rectangle・circle・text・image）と chain の setter・tween（線形・delay・yoyo の繰り返し・remove・killTweensOf）・delayedCall・registry。
// 押す枠（ui/menu-ui の MenuButton）は FakeButton で置き換える（tests/store-raid-fx が vi.mock で入れる）。src/ui は import しない（mock の工場から読まれる）。

/** 作った物 1 つ（Phaser の GameObject の、ストアの左の列とドックが使う所だけ） */
export class FakeObj {
  x: number;
  y: number;
  alpha = 1;
  visible = true;
  scale = 1;
  angle = 0;
  depth = 0;
  name = '';
  text = '';
  color = '';
  fill: number | undefined;
  fillAlpha = 1;
  stroke: number | undefined;
  tint: number | null = null;
  destroyed = false;
  constructor(
    readonly kind: 'rect' | 'circle' | 'text' | 'image',
    x: number,
    y: number,
    readonly w = 0,
    readonly h = 0,
    readonly key = '',
  ) {
    this.x = x;
    this.y = y;
  }
  setOrigin(): this {
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setName(n: string): this {
    this.name = n;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  setX(x: number): this {
    this.x = x;
    return this;
  }
  setY(y: number): this {
    this.y = y;
    return this;
  }
  setScale(s: number): this {
    this.scale = this.scaleX = s;
    return this;
  }
  /** 白い光の写し（ui/store-dock の glint）が読む所 */
  scaleX = 1;
  readonly originX = 0;
  get texture(): { readonly key: string } {
    return { key: this.tex || this.key };
  }
  setAngle(a: number): this {
    this.angle = a;
    return this;
  }
  // v0.13.8（殴り込みのタブの母港。ui/store-raid-view ほか）
  tex = '';
  width = 100;
  height = 50;
  flipX = false;
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setTexture(key: string): this {
    this.tex = key;
    return this;
  }
  setDisplaySize(w: number, h: number): this {
    this.width = w;
    this.height = h;
    return this;
  }
  setSize(w: number, h: number): this {
    return this.setDisplaySize(w, h);
  }
  setFlipX(v: boolean): this {
    this.flipX = v;
    return this;
  }
  setCrop(): this {
    return this;
  }
  setTint(c: number): this {
    this.tint = c;
    return this;
  }
  setStrokeStyle(_w?: number, c?: number): this {
    this.stroke = c;
    return this;
  }
  setFillStyle(c?: number, a = 1): this {
    this.fill = c;
    this.fillAlpha = a;
    return this;
  }
  setTintFill(c: number): this {
    this.tint = c;
    return this;
  }
  clearTint(): this {
    this.tint = null;
    return this;
  }
  setText(s: string): this {
    this.text = s;
    return this;
  }
  setColor(c: string): this {
    this.color = c;
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

/** ui/menu-ui の MenuButton の代わり（押すと onTap・選んだ枠） */
export class FakeButton {
  selected = false;
  destroyed = false;
  constructor(
    scene: { buttons?: FakeButton[] },
    readonly spec: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly name?: string; readonly title?: string },
    private readonly onTap: () => void,
  ) {
    scene.buttons?.push(this);
  }
  setSelected(v: boolean): void {
    this.selected = v;
  }
  /** 見た目の組（v0.13.8 の改装の道の札） */
  skin: unknown = null;
  setSkin(k: unknown): void {
    this.skin = k;
  }
  tap(): void {
    this.onTap();
  }
  destroy(): void {
    this.destroyed = true;
  }
}

interface TweenCfg {
  targets: object | object[];
  duration?: number;
  delay?: number;
  yoyo?: boolean;
  repeat?: number;
  onUpdate?: () => void;
  onComplete?: () => void;
  [prop: string]: unknown;
}
const RESERVED = new Set(['targets', 'duration', 'delay', 'ease', 'yoyo', 'repeat', 'onUpdate', 'onComplete']);

interface FakeTween {
  readonly targets: Record<string, number>[];
  readonly end: Record<string, number>;
  start: Record<string, number>[] | null;
  readonly duration: number;
  readonly delay: number;
  readonly loop: boolean;
  readonly onUpdate?: () => void;
  readonly onComplete?: () => void;
  t: number;
  dead: boolean;
}

/** tween（線形。yoyo と repeat −1 は行き来の繰り返し）と delayedCall の時計 */
export class FakeTweens {
  readonly list: FakeTween[] = [];
  add(cfg: TweenCfg): { remove(): void } {
    const end: Record<string, number> = {};
    for (const [k, v] of Object.entries(cfg)) if (!RESERVED.has(k) && typeof v === 'number') end[k] = v;
    const targets = (Array.isArray(cfg.targets) ? cfg.targets : [cfg.targets]) as Record<string, number>[];
    const tw: FakeTween = { targets, end, start: null, duration: cfg.duration ?? 0, delay: cfg.delay ?? 0, loop: cfg.repeat === -1, onUpdate: cfg.onUpdate, onComplete: cfg.onComplete, t: 0, dead: false };
    this.list.push(tw);
    return {
      remove: () => {
        tw.dead = true;
      },
    };
  }
  killTweensOf(target: object): void {
    for (const tw of this.list) if (tw.targets.includes(target as Record<string, number>)) tw.dead = true;
  }
  /** 生きている tween（loops は繰り返しだけ） */
  alive(loops = false): number {
    return this.list.filter((tw) => !tw.dead && (!loops || tw.loop)).length;
  }
  step(ms: number): void {
    const n = this.list.length;
    for (let i = 0; i < n; i++) {
      const tw = this.list[i]!;
      if (tw.dead) continue;
      tw.t += ms;
      if (tw.t < tw.delay) continue;
      if (tw.start === null) tw.start = tw.targets.map((o) => Object.fromEntries(Object.keys(tw.end).map((k) => [k, o[k]!])));
      const local = tw.t - tw.delay;
      const d = Math.max(1, tw.duration);
      let f: number;
      if (tw.loop) {
        const ph = (local % (2 * d)) / d;
        f = ph <= 1 ? ph : 2 - ph;
      } else f = Math.min(1, local / d);
      tw.targets.forEach((o, j) => {
        for (const k of Object.keys(tw.end)) o[k] = tw.start![j]![k]! + (tw.end[k]! - tw.start![j]![k]!) * f;
      });
      tw.onUpdate?.();
      if (!tw.loop && f >= 1) {
        tw.dead = true;
        tw.onComplete?.();
      }
    }
  }
}

/** シーンの代わり: add・tweens・time・registry と、作った物と押す枠の一覧 */
export class FakeScene {
  readonly objects: FakeObj[] = [];
  readonly buttons: FakeButton[] = [];
  readonly tweens = new FakeTweens();
  private readonly timers: { at: number; cb: () => void; done: boolean }[] = [];
  private now = 0;
  private readonly reg = new Map<string, unknown>();
  readonly registry = {
    get: (k: string): unknown => this.reg.get(k),
    set: (k: string, v: unknown): void => void this.reg.set(k, v),
    remove: (k: string): void => void this.reg.delete(k),
    has: (k: string): boolean => this.reg.has(k),
  };
  readonly time = {
    delayedCall: (ms: number, cb: () => void): void => void this.timers.push({ at: this.now + ms, cb, done: false }),
  };
  readonly add = {
    rectangle: (x: number, y: number, w: number, h: number, fill?: number, a?: number): FakeObj => this.put(new FakeObj('rect', x, y, w, h).setFillStyle(fill, a)),
    circle: (x: number, y: number, r: number, fill?: number, a?: number): FakeObj => this.put(new FakeObj('circle', x, y, 2 * r, 2 * r).setFillStyle(fill, a)),
    text: (x: number, y: number, s: string, style: { color?: string }): FakeObj => this.put(new FakeObj('text', x, y).setText(s).setColor(style.color ?? '')),
    image: (x: number, y: number, key: string): FakeObj => this.put(new FakeObj('image', x, y, 0, 0, key)),
  };
  /** 描けているテクスチャの鍵（v0.13.8。ui/store-pic が見る） */
  readonly keys = new Set<string>();
  readonly textures = { exists: (k: string): boolean => this.keys.has(k) };
  private put(o: FakeObj): FakeObj {
    this.objects.push(o);
    return o;
  }
  /** ms だけ進める（16 ms ずつ: tween と delayedCall） */
  advance(ms: number): void {
    for (let t = 0; t < ms; t += 16) {
      const dt = Math.min(16, ms - t);
      this.now += dt;
      this.tweens.step(dt);
      for (const tm of this.timers) {
        if (!tm.done && tm.at <= this.now) {
          tm.done = true;
          tm.cb();
        }
      }
    }
  }
  named(name: string): FakeObj | undefined {
    return this.objects.find((o) => o.name === name && !o.destroyed);
  }
}
