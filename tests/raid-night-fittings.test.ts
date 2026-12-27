// 殴り込みの友軍艦の追加装備（v0.13.9。ユーザーの要望 2026-12-24「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）の、
// 夜の見え方と知らせ: 大きさの倍（config/raid-art-config）・出来事の口（systems/raid-fx-bridge）・星弾と誘導の光（raid-star-view）・水中聴音の輪（raid-sonar-view）・VT 信管の炸裂（raid-vt-puffs）・
// 戦艦の両用砲の別の組と閃光の倍（raid-ships-view）。どれも見た目だけ＝世界は読むだけで、持っていない夜は何も作らない。
// 絵の持ち主は game-config（window を読む）を import するので、tests/raid-bomb-column と同じく計算したパスで読む（tsconfig.node.json の型検査が DOM の型を辿らない）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import {
  RAID_CALL_TINT, RAID_CAT_BOMB_REF_DAMAGE, RAID_SONAR_RINGS_PER_SHIP, RAID_SONAR_RING_LAG_S, RAID_SONAR_RING_S, RAID_STAR_TINT, RAID_VT_PUFFS_PER_PLANE, RAID_VT_PUFF_GAP_S, raidCatBombSize, raidFlashScale, raidWarheadSize,
} from '../src/config/raid-art-config';
import { RAID_SONAR_EVENT_GAP_S, RAID_STAR_EVENT_AFTER_S } from '../src/config/raid-hud-config';
import { applyRaidUpgrades } from '../src/config/raid-loadout';
import {
  RAID_EV_FLAG_CALL, RAID_EV_FLAG_HIT, RAID_EV_SONAR, RAID_EV_STAR, createRaidEventLog, raidEventIndex, type RaidEventLog,
} from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_DD } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge, type RaidFxOut } from '../src/systems/raid-fx-bridge';
import { RAID_GROUP_BATTERY, type RaidMuzzlePoint } from '../src/systems/raid-fx-ports';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { ALLIES, FIT_IDS } from './raid-class-kit';

const TIERS = { dd: RAID_TIER_DD, cl: RAID_TIER_CL, ca: RAID_TIER_CA, bb: RAID_TIER_BB, av: RAID_TIER_AV } as const;
/** 面 stage・友軍艦 tiers・持っている品 ups の夜（出来事の口と記録つき） */
function night(ups: readonly string[], stage: number, tiers: readonly number[], seed = 1): { w: RaidWorld; fx: RaidFxBridge; log: RaidEventLog } {
  const log = createRaidEventLog(64);
  const fx = new RaidFxBridge(log, 2);
  const w = createRaidWorld(buildRaidSetup(applyRaidUpgrades(gameData, ups), stage), raidForceOf(2, tiers.length, 'auto', tiers.map((_, i) => i + 1), tiers), seed, fx);
  fx.w = w;
  if (w.air !== null) w.air.fx = fx;
  return { w, fx, log };
}
const last = (log: RaidEventLog): [number, number, number] => {
  const i = raidEventIndex(log, log.seq);
  return [log.kind[i]!, log.a[i]!, log.b[i]!];
};
const kindsOf = (log: RaidEventLog): number[] => Array.from({ length: log.seq }, (_, i) => log.kind[raidEventIndex(log, i + 1)]!);
/** 絵の口の偽物（呼ばれた名と数を覚える） */
function fakeOut(calls: unknown[][]): RaidFxOut {
  const rec = (n: string) => (...a: unknown[]) => void calls.push([n, ...a]);
  return { muzzle: rec('muzzle'), splash: () => {}, torpedoHit: rec('hit'), unitSunk: () => {}, shotDown: () => {}, bigMuzzle: () => {}, bigSplash: () => {}, sonarTurn: rec('sonar'), starShell: rec('star'), flagCall: rec('call') };
}

describe('絵の大きさの倍（config/raid-art-config。夜の設定の値から＝ストアの段を読まない）', () => {
  it('持っていなければちょうど 1・段が上がるほど大きい（小さい）。仕様の値（約 1.2・1.27・1.35／0.7・0.5・0.35／1.15・1.3・1.45）', () => {
    expect([raidWarheadSize(1), raidFlashScale(1), raidCatBombSize(100)]).toEqual([1, 1, 1]);
    const v = (kind: string, f: (e: Record<string, unknown>) => number): number[] => ALLIES.filter((a) => a.effect?.kind === kind).map((a) => f(a.effect as unknown as Record<string, unknown>));
    const warhead = v('ally_warhead', (e) => raidWarheadSize(e['factor'] as number));
    const flash = v('ally_flashless', (e) => raidFlashScale(e['factor'] as number));
    const bomb = v('ally_cat_bomb', (e) => raidCatBombSize(e['damage'] as number));
    [1.2, 1.27, 1.35].forEach((x, i) => expect(Math.abs(warhead[i]! - x)).toBeLessThan(0.02));
    [0.7, 0.5, 0.35].forEach((x, i) => expect(Math.abs(flash[i]! - x)).toBeLessThan(0.04));
    [1.15, 1.3, 1.45].forEach((x, i) => expect(bomb[i]).toBeCloseTo(x, 9));
    expect([warhead.length, flash.length, bomb.length]).toEqual([3, 3, 3]);
  });
  it('爆弾の 1 倍の基準は data の買っていない爆弾の被害と同じ', () => {
    expect(RAID_CAT_BOMB_REF_DAMAGE).toBe(buildRaidSetup(gameData, 1).blackCat.bombDamage);
  });
});

describe('出来事の口（systems/raid-fx-bridge）', () => {
  it('旗艦への命中: 数えた本数 hits を足して知らせ（沈む本数を超えない）、水柱は power で大きく。省けば今までどおり + 1・1 倍', () => {
    const { w, fx, log } = night([], 1, [RAID_TIER_DD]);
    const calls: unknown[][] = [];
    fx.out = fakeOut(calls);
    const flag = w.ships[RAID_FLAGSHIP]!;
    const n = flag.kit.hitsToSink;
    flag.hitsTaken = 4;
    fx.onTorpedoHit(RAID_FLAGSHIP, 1, 2, false);
    expect(last(log)).toEqual([RAID_EV_FLAG_HIT, 5, n]);
    fx.onTorpedoHit(RAID_FLAGSHIP, 1, 2, false, 2, 1.5);
    expect(last(log)).toEqual([RAID_EV_FLAG_HIT, 6, n]);
    flag.hitsTaken = n - 1;
    fx.onTorpedoHit(RAID_FLAGSHIP, 1, 2, false, 2, 2);
    expect(last(log)).toEqual([RAID_EV_FLAG_HIT, n, n]);
    expect(calls).toEqual([['hit', 1, 2, false, 1], ['hit', 1, 2, false, raidWarheadSize(1.5)], ['hit', 1, 2, false, raidWarheadSize(2)]]);
  });
  it('水中聴音: 輪は毎回・知らせは同じ艦で 10 秒に 1 回（ほかの艦は別に数える）。a はドックの番号 − 1', () => {
    const { w, fx, log } = night([], 1, [RAID_TIER_DD, RAID_TIER_DD]);
    const calls: unknown[][] = [];
    fx.out = fakeOut(calls);
    w.nowS = 30;
    fx.onSonarTurn(1);
    expect(last(log)).toEqual([RAID_EV_SONAR, 1, 0]);
    w.nowS += RAID_SONAR_EVENT_GAP_S - 0.1;
    fx.onSonarTurn(1);
    fx.onSonarTurn(0);
    w.nowS += 0.2;
    fx.onSonarTurn(1);
    expect(kindsOf(log)).toEqual([RAID_EV_SONAR, RAID_EV_SONAR, RAID_EV_SONAR]);
    expect(calls.map((c) => c.join(' '))).toEqual(['sonar 1', 'sonar 1', 'sonar 0', 'sonar 1']);
    expect(RAID_SONAR_EVENT_GAP_S).toBe(10);
  });
  it('星弾: 光は毎回・知らせは夜に 1 回（撃ち合いの始まりの一瞬は雷撃の知らせに埋もれるので次の星弾で）。旗艦を照らした知らせは求めのたび', () => {
    const { w, fx, log } = night([], 1, [RAID_TIER_CL]);
    const calls: unknown[][] = [];
    fx.out = fakeOut(calls);
    const open = w.setup.rules.enemy.openFireS;
    w.nowS = open;
    fx.onStarShell(0, 2);
    expect(log.seq).toBe(0);
    w.nowS = open + RAID_STAR_EVENT_AFTER_S;
    fx.onStarShell(0, 2);
    fx.onStarShell(0, 3);
    expect(kindsOf(log)).toEqual([RAID_EV_STAR]);
    fx.onFlagCall(0);
    fx.onFlagCall(1);
    expect(kindsOf(log)).toEqual([RAID_EV_STAR, RAID_EV_FLAG_CALL, RAID_EV_FLAG_CALL]);
    expect(calls.map((c) => c[0])).toEqual(['star', 'star', 'star', 'call', 'call']);
  });
  it('砲口: 閃光の倍は撃った艦の物・両用砲の別の組は敵の艦の後ろに味方の艦を続けた番号で砲座を聞き、倍は 1', () => {
    const { w, fx } = night([], 1, [RAID_TIER_BB, RAID_TIER_CL]);
    const calls: unknown[][] = [];
    fx.out = fakeOut(calls);
    fx.onShellFire(5, 6); // 絵を作る途中（aim が無い）
    const asked: number[][] = [];
    fx.aim = {
      muzzleOf: (x: number, y: number, out: RaidMuzzlePoint) => Object.assign(out, { x: x + 1, y: y + 1, flash: 0.35 }),
      muzzleOfGroup: (ship: number, group: number, x: number, y: number, out: { x: number; y: number }) => { asked.push([ship, group]); return Object.assign(out, { x: x + 2, y: y + 2 }); },
    };
    fx.onShellFire(5, 6);
    fx.onAllyBatteryFire(1, 5, 6);
    expect(calls.map((c) => c.slice(0, 4))).toEqual([['muzzle', 5, 6, 1], ['muzzle', 6, 7, 0.35], ['muzzle', 7, 8, 1]]); // v0.13.16: 後ろに撃つ向きと口径が続く
    expect(asked).toEqual([[w.ships.length + 1, RAID_GROUP_BATTERY]]);
  });
  it('口は世界を変えない: 15 品を全部持つ夜は、口があっても無くても同じ', () => {
    const run = (withFx: boolean): string => {
      const { w, fx } = night(FIT_IDS, 10, [TIERS.dd, TIERS.cl, TIERS.ca, TIERS.bb]);
      if (withFx) fx.out = fakeOut([]);
      const v = withFx ? w : createRaidWorld(w.setup, w.force, 1);
      for (let i = 0; i < 60 * 60; i++) if (stepRaidWorld(v) !== RAID_END_NONE) break;
      return JSON.stringify([v.ships.map((s) => [s.state.x, s.state.y, s.hitsTaken, s.hullHp]), v.allies.map((a) => [a.state.x, a.state.y, a.hp]), v.boats.map((b) => [b.state.x, b.state.y]), v.starShells, v.sonarTurns]);
    };
    expect(run(true)).toBe(run(false));
  }, 60_000);
});

/** 位置・色・見えるかを覚える Image の偽物 */
class FakeImg {
  visible = true;
  x = 0;
  y = 0;
  alpha = 1;
  tint = 0xffffff;
  scaleX = 1;
  displayWidth = 40;
  displayHeight = 300;
  destroyed = false;
  readonly texture: { key: string };
  constructor(key: string) { this.texture = { key }; }
  setPosition(x: number, y: number): this { this.x = x; this.y = y; return this; }
  setScale(s: number): this { this.scaleX = s; return this; }
  setPipeline(): this { return this; }
  setAlpha(a: number): this { this.alpha = a; return this; }
  setVisible(v: boolean): this { this.visible = v; return this; }
  setTint(t: number): this { this.tint = t; return this; }
  setTexture(k: string): this { this.texture.key = k; return this; }
  setFrame(): this { return this; }
  setDepth(): this { return this; }
  setAngle(): this { return this; }
  setRotation(): this { return this; }
  setOrigin(): this { return this; }
  setBlendMode(): this { return this; }
  destroy(): void { this.destroyed = true; }
}
interface FakeScene { imgs: FakeImg[]; add: unknown; textures: unknown; sys: unknown }
function fakeScene(): FakeScene {
  const imgs: FakeImg[] = [];
  return { imgs, add: { image: (_x: number, _y: number, key: string) => { const g = new FakeImg(key); imgs.push(g); return g; } }, textures: { exists: () => true }, sys: { game: { renderer: { type: 2 } } } };
}
const load = async <T>(name: string): Promise<T> => (await import(/* @vite-ignore */ ['..', 'src', 'systems', name].join('/'))) as T;
interface StarView { open(ally: number, ship: number): void; flagCall(): void; update(dt: number): void; destroy(): void }
interface SonarView { ping(ally: number): void; update(dt: number): void; destroy(): void }
interface VtPuffs { plane(sortie: number, x: number, y: number): void; update(): void; destroy(): void }
interface ShipsView { muzzleOf(x: number, y: number, out: RaidMuzzlePoint): RaidMuzzlePoint; muzzleOfGroup(ship: number, group: number, x: number, y: number, out: { x: number; y: number }): { x: number; y: number }; update(dt: number): void; destroy(): void }
const { RaidStarView } = await load<{ RaidStarView: { of(s: unknown, w: RaidWorld): StarView | null } }>('raid-star-view');
const { RaidSonarView } = await load<{ RaidSonarView: { of(s: unknown, w: RaidWorld): SonarView | null } }>('raid-sonar-view');
const { RaidVtPuffs } = await load<{ RaidVtPuffs: { of(s: unknown, w: RaidWorld): VtPuffs | null } }>('raid-vt-puffs');
const { RaidShipsView } = await load<{ RaidShipsView: new (s: unknown, w: RaidWorld) => ShipsView }>('raid-ships-view');
const shown = (s: FakeScene): FakeImg[] => s.imgs.filter((g) => g.visible);

describe('夜の絵（持っている夜だけ作る・世界は読むだけ）', () => {
  const FLEET = [RAID_TIER_CL, RAID_TIER_AV, RAID_TIER_CL, RAID_TIER_DD];
  it('持っていない夜・その艦級のいない夜は何も作らない', () => {
    const s = fakeScene();
    const bare = night([], 10, FLEET).w;
    const wrong = night(FIT_IDS, 10, [RAID_TIER_BB, RAID_TIER_BB]).w;
    for (const w of [bare, wrong]) expect([RaidStarView.of(s, w), RaidSonarView.of(s, w), RaidVtPuffs.of(s, w)]).toEqual([null, null, null]);
    expect(RaidVtPuffs.of(s, night(FIT_IDS, 9, [RAID_TIER_CA]).w)).toBeNull(); // 水上機のいない面
    expect(s.imgs).toHaveLength(0);
  });
  it('星弾: 軽巡 1 隻に 1 組（光と芯）＋誘導に 1 組。照らした艦に付いて動き、starUntilS で消える。誘導の光は金色で旗艦に distract の間', () => {
    const s = fakeScene();
    const { w } = night(FIT_IDS, 10, FLEET);
    const v = RaidStarView.of(s, w)!;
    expect(s.imgs).toHaveLength(2 * (2 + 1));
    expect(shown(s)).toHaveLength(0);
    w.nowS = 20;
    w.ships[3]!.starUntilS = 35;
    v.open(2, 3);
    v.open(1, 3); // 星弾を持たない艦は何もしない
    v.update(0.5);
    expect(shown(s)).toHaveLength(2);
    const glow = shown(s)[0]!;
    expect([glow.x, glow.y, glow.tint]).toEqual([w.ships[3]!.state.x, w.ships[3]!.state.y, RAID_STAR_TINT]);
    w.ships[3]!.state.x += 200;
    const a0 = glow.alpha;
    w.nowS = 34;
    v.update(0.5);
    expect(glow.x).toBe(w.ships[3]!.state.x);
    expect(glow.alpha).toBeLessThan(a0);
    w.ships[RAID_FLAGSHIP]!.distractUntilS = 34 + w.setup.blackCat.distractS;
    v.flagCall();
    const gold = shown(s).filter((g) => g.tint === RAID_CALL_TINT);
    expect(gold).toHaveLength(2);
    expect([gold[0]!.x, gold[0]!.y]).toEqual([w.ships[RAID_FLAGSHIP]!.state.x, w.ships[RAID_FLAGSHIP]!.state.y]);
    w.nowS = 35;
    v.update(0.5);
    expect(shown(s).map((g) => g.tint)).toEqual([RAID_CALL_TINT, RAID_CALL_TINT]);
    w.nowS = 60;
    v.update(0.5);
    expect(shown(s)).toHaveLength(0);
    v.destroy();
    expect(s.imgs.every((g) => g.destroyed)).toBe(true);
  });
  it('水中聴音: 舵を切った艦から輪が 2 つ続けて広がり、寿命で消える', () => {
    const s = fakeScene();
    const { w } = night(FIT_IDS, 1, [RAID_TIER_CL, RAID_TIER_DD]);
    const v = RaidSonarView.of(s, w)!;
    expect(s.imgs).toHaveLength(2 * RAID_SONAR_RINGS_PER_SHIP);
    v.ping(1);
    v.update(0.1);
    expect(shown(s)).toHaveLength(1);
    const r0 = shown(s)[0]!;
    expect([r0.x, r0.y]).toEqual([w.allies[1]!.state.x, w.allies[1]!.state.y]);
    const sc = r0.scaleX;
    v.update(RAID_SONAR_RING_LAG_S);
    expect(shown(s)).toHaveLength(2);
    expect(r0.scaleX).toBeGreaterThan(sc);
    v.update(RAID_SONAR_RING_S + RAID_SONAR_RING_LAG_S);
    expect(shown(s)).toHaveLength(0);
  });
  it('VT 信管: 重巡の射程の内・撃ち合いの始まりの後の機の近くだけ。1 機に同時に 3 つまで・時間で消える・沈んだ重巡は撃たない', () => {
    const s = fakeScene();
    const { w } = night(FIT_IDS, 10, [RAID_TIER_CA]);
    const v = RaidVtPuffs.of(s, w)!;
    expect(s.imgs).toHaveLength(w.air!.setup.airborneMax * RAID_VT_PUFFS_PER_PLANE);
    const c = w.allies[0]!;
    const r = w.setup.allyTiers[RAID_TIER_CA]!.fit.aaRangeM;
    v.plane(0, c.state.x + r / 2, c.state.y); // まだ開戦の前
    expect(shown(s)).toHaveLength(0);
    w.nowS = w.setup.rules.enemy.openFireS + 1;
    v.plane(0, c.state.x + r + 1, c.state.y); // 射程の外
    expect(shown(s)).toHaveLength(0);
    let most = 0;
    for (let i = 0; i < 600; i++) {
      v.plane(0, c.state.x + r / 2, c.state.y);
      v.update();
      most = Math.max(most, shown(s).length);
      for (const g of shown(s)) expect(Math.hypot(g.x - c.state.x - r / 2, g.y - c.state.y)).toBeLessThan(80);
      w.nowS += 1 / 60;
    }
    expect(most).toBe(RAID_VT_PUFFS_PER_PLANE);
    c.afloat = false;
    w.nowS += 5;
    v.plane(0, c.state.x + r / 2, c.state.y);
    v.update();
    expect(shown(s)).toHaveLength(0);
    expect(RAID_VT_PUFF_GAP_S).toBeGreaterThan(0);
  });
  it('戦艦の両用砲: 持っている夜だけ弾の絵をもう 1 組（弾のプールの数）・砲口は艦の絵の砲座から。軽巡の閃光の倍は当たる長さの倍から', () => {
    const tiers = [RAID_TIER_BB, RAID_TIER_CL];
    const s0 = fakeScene();
    const s1 = fakeScene();
    const w0 = night([], 1, tiers).w;
    const w1 = night(FIT_IDS, 1, tiers).w;
    const v0 = new RaidShipsView(s0, w0);
    const v1 = new RaidShipsView(s1, w1);
    expect(s1.imgs.length - s0.imgs.length).toBe(w1.allies[0]!.battery!.state.shells.length);
    const out: RaidMuzzlePoint = { x: 0, y: 0, flash: 9 };
    const cl = w1.allies[1]!;
    expect(v1.muzzleOf(cl.state.x, cl.state.y, out).flash).toBe(raidFlashScale(w1.setup.allyTiers[RAID_TIER_CL]!.fit.hitLength));
    expect(v1.muzzleOf(w1.allies[0]!.state.x, w1.allies[0]!.state.y, out).flash).toBe(1);
    expect(v0.muzzleOf(w0.allies[1]!.state.x, w0.allies[1]!.state.y, out).flash).toBe(1);
    expect(v1.muzzleOf(-5, -5, out)).toEqual({ x: -5, y: -5, flash: 1, deg: NaN, cal: 0 }); // 向きと口径は分からない
    // 別の組の弾が飛び始めれば、砲口は船体の中心ではない
    const bb = w1.allies[0]!;
    const sh = bb.battery!.state.shells[0]!;
    Object.assign(sh, { active: true, x: bb.state.x, y: bb.state.y, impactX: bb.state.x + 900, impactY: bb.state.y, leftS: 1, gunIndex: 0 });
    const p = v1.muzzleOfGroup(w1.ships.length, RAID_GROUP_BATTERY, bb.state.x, bb.state.y, { x: 0, y: 0 });
    expect(Math.hypot(p.x - bb.state.x, p.y - bb.state.y)).toBeGreaterThan(1);
    v1.update(0.016);
    const n = shown(s1).length;
    bb.afloat = false; // 沈み始めたら、飛んだまま止まる弾を隠す（船体の絵はまだ見えている）
    v1.update(0.016);
    expect(shown(s1).length).toBe(n - 1);
  });
});

describe('source の pin', () => {
  const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  it('新しい絵の持ち主: 乱数なし・300 行以下・音は raid-art の口だけ', () => {
    for (const f of ['src/systems/raid-star-view.ts', 'src/systems/raid-sonar-view.ts', 'src/systems/raid-vt-puffs.ts', 'src/systems/raid-fx-ports.ts', 'src/systems/raid-fx-bridge.ts', 'src/systems/raid-art.ts']) {
      expect(code(f), f).not.toMatch(/Math\.random|SeededRng/);
      expect(readFileSync(f, 'utf8').split('\n').length, f).toBeLessThanOrEqual(301);
      if (!f.endsWith('raid-art.ts')) expect(code(f), f).not.toMatch(/sfx/);
    }
  });
  it('水柱の枠は（砲口の火は v0.13.16 から火の道具箱の 1 つのプール）、両用砲の別の組を持つ戦艦のいる夜だけ足す（買っていない夜の枠は前と同じ）', () => {
    const art = code('src/systems/raid-art.ts');
    expect(art).toContain('for (const a of w.allies) if (a.battery !== null) batteries++;');
    expect(art).toContain('new SplashPool(scene, RAID_SPLASH_POOL + batteries * RAID_BATTERY_SPLASH_ADD, SPLASH_SCALE_MISS)');
  });
});
