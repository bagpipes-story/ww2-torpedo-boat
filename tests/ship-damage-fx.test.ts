// v0.13.1 IP6（艦の傷みの 3 段階）: 絵の持ち主（systems/ship-damage-fx と煙の玉のプール systems/ship-smoke-fx）を偽の画面で動かす。段の規則と画素は tests/ship-damage。
// 見る物: 段ごとに出る物（小破＝焦げと煙だけ・中破＝炎 1 つと照り返し・大破＝炎 4 つ）・見えない艦は何も出さず煙もすぐ消える（隠れた敵の位置を指さない）・沈み始めたら段を保って船体と一緒に薄れる・
// 艦の多い夜も見えている玉を使い直さない（間隔を延ばす）・全部の艦に出る（前は炎の枠が 6 つで足りなかった）・輸送船の砲の傷・味方の輸送船・傷みのない世界は何も増えない。
// 見直しで見つけた 2 つ: 段が進む瞬間にもう燃えている炎が消えない（今の大きさから伸びる）・沈んだ艦の煙は寿命まで流れて薄れる（0.3 秒で消えない）。
// ship-damage-fx は game-config（window を読む）を import するので、tests/raid-ip3 と同じく計算したパスで読む。
import { describe, expect, it } from 'vitest';
import {
  SHIP_BURN_TEX_KEY, SHIP_DAMAGE_SPOTS, SHIP_FLAME_GROW_S, SHIP_HULL_TINT, SHIP_SMOKE_HIDE_S, SHIP_SMOKE_LIFE_S, SHIP_SMOKE_PUFFS_MAX, SHIP_SMOKE_PUFFS_PER_SHIP,
} from '../src/config/ship-damage-art-config';
import { FIRE_TEX_A, FIRE_TEX_B } from '../src/config/fire-art-config';

import { SeededRng } from '../src/core/rng';

class FakeImg {
  visible = true;
  alpha = 1;
  rotation = 0;
  scaleX = 1;
  scaleY = 1;
  tint = 0xffffff;
  frame: { name: string };
  destroyed = false;
  /** 見えている間に向きを替えられた回数（煙の玉では「まだ見えている玉を使い直した」の印） */
  reused = 0;
  constructor(public x: number, public y: number, readonly key: string, frame?: string, public displayWidth = 1, public displayHeight = 1) {
    this.frame = { name: frame ?? '__BASE' };
  }
  setPosition(x: number, y: number): this { this.x = x; this.y = y; return this; }
  setRotation(r: number): this { if (this.visible) this.reused++; this.rotation = r; return this; }
  setScale(x: number, y = x): this { this.scaleX = x; this.scaleY = y; return this; }
  setAlpha(a: number): this { this.alpha = a; return this; }
  setVisible(v: boolean): this { this.visible = v; return this; }
  setTint(c: number): this { this.tint = c; return this; }
  setFrame(n: string): this { this.frame = { name: n }; return this; }
  setOrigin(): this { return this; }
  setDepth(): this { return this; }
  setBlendMode(): this { return this; }
  setFlipX(): this { return this; }
  destroy(): void { this.destroyed = true; }
}
/** 火の絵の束（v0.13.16。assets/fire-atlas）の枠の名から、何の絵か（炎・煙）。照り返しと船体の光は、借りた光の枠（systems/light-fx）1 つを 1 枚の偽の絵で見る */
const SMOKE = 'smoke';
const GLOW = 'glow';
const FLAME = 'flame';
const kindOf = (key: string, frame?: string): string => (key === FIRE_TEX_A ? FLAME : key !== FIRE_TEX_B ? key : frame!.startsWith('s') ? SMOKE : FLAME);
class FakeScene {
  readonly made: FakeImg[] = [];
  readonly lights: FakeImg[] = [];
  readonly textures = { exists: (): boolean => true };
  readonly sys = { game: { renderer: { type: 2 } } };
  readonly add = { image: (x: number, y: number, key: string, frame?: string): FakeImg => { const i = new FakeImg(x, y, kindOf(key, frame), frame); this.made.push(i); return i; } };
  shown(key: string): FakeImg[] { return this.made.filter((i) => i.key === key && i.visible); }
}
interface Fx { update(dt: number): void; destroy(): void }
/** 火の道具箱の偽物: 光の枠を借りるたびに偽の絵を作り、burn の濃さと位置を写す（誘爆の火の玉は何もしない） */
const fakeKit = (scene: FakeScene): object => ({
  rng: new SeededRng(1),
  blast: () => {},
  view: { busy: false, count: () => true, worth: () => true },
  light: {
    borrow: (n: number) => { for (let i = 0; i < n; i++) { const g = new FakeImg(0, 0, GLOW); g.visible = false; scene.lights.push(g); scene.made.push(g); } return scene.lights.length - n; },
    burn: (k: number, x: number, y: number, _l: number, _s: number, _r: number, level: number) => { const g = scene.lights[k]!; g.x = x; g.y = y; g.alpha = level; g.visible = level > 0; },
    lampAt: () => { /* 船体を照らす灯の点（systems/hull-lights が読む） */ },
    flash: () => {},
  },
});
const { ShipDamageFx } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'ship-damage-fx'].join('/'))) as { ShipDamageFx: { of(scene: unknown, view: unknown, kit?: unknown): Fx | null } };

const DT = 1 / 60;
interface Ship { sprite: FakeImg; hitsTaken: number; out: boolean; sinking: boolean; spec: { hitsToSink: number }; gunShare: number }
const ship = (x = 0, beam = 21.6, len = 236): Ship => ({ sprite: new FakeImg(x, 0, 'hull', undefined, beam, len), hitsTaken: 0, out: false, sinking: false, spec: { hitsToSink: 4 }, gunShare: 0 });
const fxOf = (ships: Ship[], more: object = {}): { fx: Fx; scene: FakeScene; run: (s: number) => void } => {
  const scene = new FakeScene();
  const fx = ShipDamageFx.of(scene, { destroyers: { ships }, ...more }, fakeKit(scene))!;
  return { fx, scene, run: (s) => { for (let i = 0; i < Math.round(s / DT); i++) fx.update(DT); } };
};

describe('段ごとに出る物', () => {
  it('傷みなし → 小破（焦げと煙・炎なし）→ 中破（炎 1・照り返し）→ 大破（炎 4）。船体の色は段が替わった時だけ', () => {
    const s = ship();
    const { scene, run } = fxOf([s]);
    const now = (): [number, string, number, number, number] => [
      scene.shown(SHIP_BURN_TEX_KEY).length, scene.shown(SHIP_BURN_TEX_KEY)[0]?.frame.name ?? '-', scene.shown(FLAME).length, scene.shown(GLOW).length, s.sprite.tint,
    ];
    run(3);
    expect(now()).toEqual([0, '-', 0, 0, 0xffffff]);
    expect(scene.shown(SMOKE)).toHaveLength(0);
    s.gunShare = 0.3;
    run(3);
    expect(now()).toEqual([1, 'p0', 0, 0, SHIP_HULL_TINT[1]]);
    const light = scene.shown(SMOKE).length;
    expect(light).toBeGreaterThan(3);
    s.gunShare = 0.55;
    run(6);
    expect(now()).toEqual([1, 'p1', 1, 1, SHIP_HULL_TINT[2]]);
    const medium = scene.shown(SMOKE).length;
    expect(medium).toBeGreaterThan(light);
    s.hitsTaken = 3;
    run(8);
    expect(now()).toEqual([1, 'p2', SHIP_DAMAGE_SPOTS.length, 1, SHIP_HULL_TINT[3]]);
    expect(scene.shown(SMOKE).length).toBeGreaterThan(medium);
  });
  it('魚雷 1 本でも当たれば小破（36 本で沈む旗艦でも印が残る）', () => {
    const s = ship();
    s.spec.hitsToSink = 36;
    s.hitsTaken = 1;
    const { scene, run } = fxOf([s]);
    run(1);
    expect(scene.shown(SHIP_BURN_TEX_KEY)[0]!.frame.name).toBe('p0');
  });
  it('焼け跡は船体の絵にぴったり重なり、炎は船体の内（大和型の大きさでも）', () => {
    const s = ship(500, 77.8, 526);
    s.gunShare = 0.9;
    s.sprite.rotation = 0.7;
    const { scene, run } = fxOf([s]);
    run(2);
    const burn = scene.shown(SHIP_BURN_TEX_KEY)[0]!;
    expect([burn.x, burn.y, burn.rotation]).toEqual([500, 0, 0.7]);
    expect(burn.scaleX * 96).toBeCloseTo(77.8, 6);
    expect(burn.scaleY * 768).toBeCloseTo(526, 6);
    for (const f of scene.shown(FLAME)) {
      const dx = f.x - 500;
      const along = Math.abs(dx * Math.sin(0.7) - f.y * Math.cos(0.7));
      const side = Math.abs(dx * Math.cos(0.7) + f.y * Math.sin(0.7));
      expect(along).toBeLessThan(526 * 0.4);
      expect(side).toBeLessThan(77.8 * 0.5);
    }
  });
});

describe('段が進む瞬間（見直しで見つけた: 中破 → 大破でもう燃えている炎が 1 度消えた）', () => {
  it('もう燃えている炎と照り返しは今の大きさから伸びる。新しい炎だけが 0 から育つ', () => {
    const s = ship(0, 60, 400);
    s.gunShare = 0.6;
    const { scene, run } = fxOf([s]);
    run(3);
    const flames = scene.made.filter((i) => i.key === FLAME);
    const glow = scene.made.find((i) => i.key === GLOW)!;
    const size0 = flames[0]!.scaleX;
    const glow0 = glow.alpha;
    s.gunShare = 0.8;
    let least = Infinity;
    let leastGlow = Infinity;
    run(DT);
    expect(flames[1]!.scaleX).toBeLessThan(size0 * 0.2);
    for (let t = 0; t < SHIP_FLAME_GROW_S + 0.3; t += DT) {
      least = Math.min(least, flames[0]!.scaleX);
      leastGlow = Math.min(leastGlow, glow.alpha);
      run(DT);
    }
    expect(least).toBeGreaterThan(size0 * 0.7); // ちらつきの振れの内
    expect(leastGlow).toBeGreaterThan(glow0 * 0.6);
    expect(flames[2]!.scaleX).toBeGreaterThan(size0 * 0.5); // 4 つの炎は大きさが不揃い（3 つ目は 0 番の 0.6 倍の体）
  });
  it('暗い間に段が進んだ艦は、見えた時にはもう燃え盛っている（育つ所を見せない）', () => {
    const s = ship();
    const { scene, run } = fxOf([s]);
    s.sprite.visible = false;
    s.gunShare = 0.9;
    run(2);
    s.sprite.visible = true;
    run(DT);
    const first = scene.shown(FLAME).map((f) => f.scaleX);
    run(2);
    const later = scene.shown(FLAME).map((f) => f.scaleX);
    expect(first).toHaveLength(4);
    first.forEach((v, k) => expect(v).toBeGreaterThan(later[k]! * 0.6));
  });
});

describe('段が戻る（v0.13.9。殴り込みの重巡の追加装備「排水ポンプ」が船体を戻す）', () => {
  it('大破 → 中破 → 小破 → 傷みなし: 炎と照り返しは 1 フレームで消えず縮んで消える。船体の色と焼け跡は段の物に戻り、煙は出なくなって流れて消える', () => {
    const s = ship(0, 60, 400);
    s.gunShare = 0.8;
    const { scene, run } = fxOf([s]);
    run(4);
    const flames = scene.made.filter((i) => i.key === FLAME);
    const glow = scene.made.find((i) => i.key === GLOW)!;
    const size1 = flames[1]!.scaleX;
    const glow0 = glow.alpha;
    s.gunShare = 0.74;
    run(DT);
    expect(scene.shown(FLAME)).toHaveLength(SHIP_DAMAGE_SPOTS.length); // まだ見えている
    expect(flames[1]!.scaleX).toBeGreaterThan(size1 * 0.6);
    expect(glow.alpha).toBeGreaterThan(glow0 * 0.6);
    expect([s.sprite.tint, scene.shown(SHIP_BURN_TEX_KEY)[0]!.frame.name]).toEqual([SHIP_HULL_TINT[2], 'p1']);
    run(SHIP_FLAME_GROW_S / 2);
    expect(flames[1]!.scaleX).toBeLessThan(size1 * 0.75); // ちらつきの振れ込みで縮んでいる途中
    run(SHIP_FLAME_GROW_S);
    expect(scene.shown(FLAME)).toHaveLength(1); // 中破は炎 1 つ
    s.gunShare = 0.3;
    run(SHIP_FLAME_GROW_S + 0.3);
    expect(scene.shown(FLAME)).toHaveLength(0);
    expect(scene.shown(GLOW)).toHaveLength(0);
    s.gunShare = 0.1;
    run(SHIP_SMOKE_LIFE_S[3]! + 0.5);
    expect([scene.shown(SHIP_BURN_TEX_KEY).length, scene.shown(SMOKE).length, s.sprite.tint]).toEqual([0, 0, 0xffffff]);
  });
});

describe('見えない艦・去った艦・沈む艦', () => {
  it('見えない艦（探照灯の外の敵）は何も出さず、出ていた煙も 0.3 秒で消える。また見えれば出る', () => {
    const s = ship();
    s.gunShare = 0.9;
    const { scene, run } = fxOf([s]);
    run(4);
    expect(scene.shown(SMOKE).length).toBeGreaterThan(5);
    s.sprite.visible = false;
    run(SHIP_SMOKE_HIDE_S + 2 * DT);
    expect(scene.made.filter((i) => i.visible)).toHaveLength(0);
    s.sprite.visible = true;
    run(0.5);
    expect(scene.shown(FLAME)).toHaveLength(4);
  });
  it('沈み始めたら段を保ち、焼け跡・炎・照り返しは沈む船体の写し（systems/sink-hull）へ譲ってすぐ隠し、煙だけ船体が薄れるまで出す（中破から一気に沈んだ艦も中破のまま）', () => {
    const s = ship();
    s.gunShare = 0.6;
    const { scene, run } = fxOf([s]);
    run(2);
    expect(scene.shown(SHIP_BURN_TEX_KEY)).toHaveLength(1);
    s.gunShare = 1.2;
    s.hitsTaken = 4;
    s.out = true;
    s.sinking = true;
    s.sprite.alpha = 0.5;
    run(DT);
    expect(scene.made.filter((i) => i.visible && i.key !== SMOKE)).toHaveLength(0);
    expect(s.sprite.tint).toBe(SHIP_HULL_TINT[2]); // 段は中破のまま
    const puffs = scene.shown(SMOKE).length;
    run(1);
    expect(scene.shown(SMOKE).length).toBeGreaterThan(puffs); // 船体が薄れるまで煙は続く
    s.sprite.alpha = 0.05;
    run(DT);
    expect(scene.made.filter((i) => i.visible && i.key !== SMOKE)).toHaveLength(0);
  });
  it('沈んだ艦の煙は寿命まで流れて薄れる（見直しで見つけた: 船体が薄れた所で 0.3 秒で消えた）。退いた・海域の外の艦の煙は 0.3 秒で消える', () => {
    const smokeAfter = (sinking: boolean): number[] => {
      const s = ship();
      s.gunShare = 0.9;
      const { scene, run } = fxOf([s]);
      run(9);
      s.out = true;
      s.sinking = sinking;
      if (sinking) s.sprite.alpha = 0.05;
      else s.sprite.visible = false;
      const n = [scene.shown(SMOKE).length];
      for (const wait of [1, 9, SHIP_SMOKE_LIFE_S[3] - 10 + 0.1]) {
        run(wait);
        n.push(scene.shown(SMOKE).length);
      }
      return n;
    };
    const sunk = smokeAfter(true);
    expect(sunk[0]).toBeGreaterThan(20);
    expect(sunk[1]!).toBeGreaterThan(sunk[0]! * 0.7);
    expect(sunk[2]!).toBeGreaterThan(5);
    expect(sunk[2]!).toBeLessThan(sunk[1]!);
    expect(sunk[3]).toBe(0);
    expect(smokeAfter(false).slice(1)).toEqual([0, 0, 0]);
  });
  it('無傷から 1 撃で沈んだ艦はこの層から何も出さない（沈没の絵だけ）・海域の外から戻った艦は傷みを保つ', () => {
    const a = ship(0);
    const b = ship(400);
    b.gunShare = 0.55;
    const { scene, run } = fxOf([a, b]);
    run(1);
    a.hitsTaken = 4;
    a.out = true;
    a.sinking = true;
    b.out = true;
    b.sprite.visible = false;
    run(1);
    expect(scene.made.filter((i) => i.visible)).toHaveLength(0);
    b.out = false;
    b.sprite.visible = true;
    run(DT);
    expect(scene.shown(SHIP_BURN_TEX_KEY).map((i) => [i.x, i.frame.name])).toEqual([[400, 'p1']]);
  });
});

describe('艦の多い夜', () => {
  it('敵 16 隻と味方 4 隻がみな大破でも、全部の艦に炎が 4 つ・煙はプールの内で、まだ見えている玉を使い直さない', () => {
    const ships = Array.from({ length: 20 }, (_, i) => ship(i * 400));
    for (const s of ships) s.gunShare = 0.9;
    const { scene, run } = fxOf(ships);
    run(25);
    expect(scene.shown(FLAME)).toHaveLength(80);
    const puffs = scene.made.filter((i) => i.key === SMOKE);
    expect(puffs).toHaveLength(SHIP_SMOKE_PUFFS_MAX);
    for (const s of ships) expect(puffs.filter((p) => p.visible && Math.abs(p.x - s.sprite.x) < 200).length, `x ${s.sprite.x}`).toBeGreaterThan(4);
    expect(puffs.reduce((n, p) => n + p.reused, 0)).toBe(0);
  });
  it('段が替わる艦が混ざっても使い直しは起きない・物は作る時だけ増える', () => {
    const ships = Array.from({ length: 12 }, (_, i) => ship(i * 400));
    const { scene, run } = fxOf(ships);
    const n0 = scene.made.length;
    for (let k = 0; k < 12; k++) {
      ships[k]!.gunShare = 0.3 + 0.06 * k;
      if (k > 5) ships[k - 6]!.gunShare = 0.95;
      run(3);
    }
    expect(scene.made).toHaveLength(n0);
    expect(scene.made.filter((i) => i.key === SMOKE).reduce((n, p) => n + p.reused, 0)).toBe(0);
  });
});

describe('13 任務の艦', () => {
  it('砲で撃てる輸送船は 37mm・40mm の溜まりの割合・味方の輸送船（jp_04）は被雷の本数。艦のいない世界は何も作らない', () => {
    const ships = [ship(0), ship(400)];
    const tgun = { index: 1, state: { damage: 0 }, p: { sinkDamage: 960 } };
    const hull = new FakeImg(900, 0, 'hull', undefined, 36, 236);
    const landing = { hull, state: { hits: 0, sinking: false }, p: { hitsToSink: 2 } };
    const { scene, run } = fxOf(ships, { arms: { tgun }, landing });
    tgun.state.damage = 500;
    landing.state.hits = 1;
    run(1);
    const at = scene.shown(SHIP_BURN_TEX_KEY).map((b) => [b.x, b.frame.name]);
    expect(at).toEqual([[400, 'p1'], [900, 'p1']]);
    const empty = new FakeScene();
    expect(ShipDamageFx.of(empty, { destroyers: null, arms: null, landing: null })).toBeNull();
    expect(empty.made).toHaveLength(0);
  });
  it('破棄すると全部の絵を消す・煙の枠は艦の数 × 1 隻ぶん', () => {
    const { fx, scene } = fxOf([ship()]);
    expect(scene.made.filter((i) => i.key === SMOKE)).toHaveLength(SHIP_SMOKE_PUFFS_PER_SHIP);
    fx.destroy();
    expect(scene.made.filter((i) => i.key !== GLOW).every((i) => i.destroyed)).toBe(true); // 光の枠は systems/light-fx の持ち物（kit と一緒に消える）
  });
});
