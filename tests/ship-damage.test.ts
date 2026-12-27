// v0.13.1 IP6（ユーザーの要望 2026-12-22「艦の耐久の幅が出てきたため、ダメージのグラフィック表現を現在の一種類から小破、中破、大破の3段階でダメージを表現してください」）: 艦の傷みの段。
// ここは段の規則（core/ship-damage を本当の記録と面の本数で）・段ごとの絵の値の並び（config/ship-damage-art-config）・焼け跡の画素（assets/ship-damage-shape。どの艦形の甲板からもはみ出さない）・
// 殴り込みの読み口（systems/raid-art-views: 前は出ていなかった敵の護衛の砲の傷と味方の艦の傷）・作法（乱数なし・確保しない）。持ち主の振る舞いは tests/ship-damage-fx。
import { describe, expect, it } from 'vitest';
import { hullHalfWidthAt } from '../src/assets/boat-shape';
import { shipBurnMask, shipBurnPixels, shipGlowPixels, shipSmokePixels } from '../src/assets/ship-damage-shape';
import { gameData } from '../src/config/game-data';
import { SHIP_ART_LAYOUTS } from '../src/config/ship-art-config';
import {
  SHIP_BURN_ALPHA, SHIP_BURN_FRAMES, SHIP_BURN_PLANS, SHIP_DAMAGE_HEAVY_FROM, SHIP_DAMAGE_LIGHT_FROM, SHIP_DAMAGE_MEDIUM_FROM, SHIP_DAMAGE_SIZE_MAX, SHIP_DAMAGE_SPOTS, SHIP_EMBER_INTERVAL_S,
  SHIP_FLAME_M, SHIP_FLAME_SPOT_SCALE, SHIP_FLAMES, SHIP_GLOW_ALPHA, SHIP_HULL_TINT, SHIP_SMOKE_ALPHA, SHIP_SMOKE_INTERVAL_S, SHIP_SMOKE_LIFE_S, SHIP_SMOKE_PUFFS_PER_SHIP, SHIP_SMOKE_R1_M, SHIP_SMOKE_TINTS,
} from '../src/config/ship-damage-art-config';
import { createRaidWorld } from '../src/core/raid-world';
import { SHIP_DAMAGE_HEAVY, SHIP_DAMAGE_LIGHT, SHIP_DAMAGE_MEDIUM, SHIP_DAMAGE_NONE, lostShare, shipDamageShare, shipDamageSize, shipDamageStage } from '../src/core/ship-damage';
import { transportGunfireParamsFromData } from '../src/core/transport-gunfire';
import { raidForceOf } from '../src/systems/raid-setup';
import { ALLOC_PATTERNS, code, scanAllocations } from './core-rules-kit';
import { RAID_RULES, raidSetup } from './raid-kit';

// systems/raid-art-views は絵の層の型（DOM）を辿るので、tests/raid-ip3 と同じく計算したパスで読む（tsconfig.node.json の型検査に入れない）
interface DamageProbe { readonly hitsTaken: number; readonly out: boolean; readonly gunShare?: number; readonly spec: { readonly hitsToSink: number } }
const { buildRaidArtViews } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'raid-art-views'].join('/'))) as {
  buildRaidArtViews(w: unknown, hulls: readonly unknown[], allies: readonly unknown[], boats: readonly unknown[], splashes: unknown): { shipDamage: { destroyers: { ships: readonly DamageProbe[] } } };
};

type Rec = Record<string, unknown>;
const rec = (id: string): Rec => gameData.enemies.enemies.find((e) => e.id === id) as unknown as Rec;
/** クラスのメソッドの本体（中かっこを数えて取り出す。宣言の行＝引数の後が「: 型 {」） */
function methodBody(src: string, name: string): string {
  const m = new RegExp(`\\n  (?:private )?${name}\\([^)]*\\): [\\w<>[\\]]+ \\{`).exec(src);
  if (!m) return '';
  const from = m.index + m[0].length;
  let i = from;
  for (let d = 1; d > 0 && i < src.length; i++) d += src[i] === '{' ? 1 : src[i] === '}' ? -1 : 0;
  return src.slice(from, i - 1);
}
/** 魚雷を 1 本ずつ当てた時の段（0 本〜沈む 1 本前） */
const torpedoStages = (hits: number): number[] => Array.from({ length: hits }, (_, h) => shipDamageStage(h, hits, 0));

describe('段の規則（沈むまでに失った割合。小破 1/4・中破 1/2・大破 3/4）', () => {
  it('砲で失った船体: 1/4 までは傷みなし・そこから小破・半分から中破（ユーザーの前の決め「HPが半分になった段階で煙を上げる」）・3/4 から大破', () => {
    expect([SHIP_DAMAGE_LIGHT_FROM, SHIP_DAMAGE_MEDIUM_FROM, SHIP_DAMAGE_HEAVY_FROM]).toEqual([0.25, 0.5, 0.75]);
    expect([0, 0.1, 0.249, 0.25, 0.4, 0.499, 0.5, 0.7, 0.749, 0.75, 0.9, 1].map((g) => shipDamageStage(0, 2, g))).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  });
  it('魚雷と砲は進んでいる方を見る（足さない）・0〜1 に収める', () => {
    expect(shipDamageShare(1, 4, 0.6)).toBe(0.6);
    expect(shipDamageShare(3, 4, 0.6)).toBe(0.75);
    expect([shipDamageShare(9, 4, 0), shipDamageShare(0, 0, -1), shipDamageShare(0, 0, 2)]).toEqual([1, 0, 1]);
    expect([lostShare(75, 100), lostShare(120, 100), lostShare(-5, 100), lostShare(1, 0)]).toEqual([0.25, 0, 1, 0]);
  });
  it('本当の記録の沈む本数: 駆逐艦 2 本・最上 3 本・扶桑型 6 本。魚雷は 1 本でも小破から・3 本で沈む艦は小破→中破・6 本なら 3 段階とも出る', () => {
    const hits = (id: string): number => rec(id)['torpedo_hits_to_sink'] as number;
    expect(torpedoStages(hits('ijn_destroyer'))).toEqual([0, 2]);
    expect(torpedoStages(hits('ijn_cruiser_mogami'))).toEqual([0, 1, 2]);
    expect(torpedoStages(hits('ijn_battleship_fuso'))).toEqual([0, 1, 1, 2, 2, 3]);
  });
  it('殴り込みの 1〜20 面の旗艦: 命中ごとに段は戻らず、小破・中破・大破が必ず順に出てから沈む（36 本で沈む旗艦も 1 本目から印が残る）', () => {
    for (let n = 1; n <= 20; n++) {
      const st = torpedoStages(raidSetup(n).stage.kits[0]!.hitsToSink);
      expect(st[0], `${n} 面`).toBe(SHIP_DAMAGE_NONE);
      expect(st[1], `${n} 面`).toBe(SHIP_DAMAGE_LIGHT);
      expect(st[st.length - 1], `${n} 面`).toBe(SHIP_DAMAGE_HEAVY);
      expect([...new Set(st)], `${n} 面`).toEqual([0, 1, 2, 3]);
      expect(st, `${n} 面`).toEqual([...st].sort((a, b) => a - b));
    }
  });
  it('輸送船の炎上（37mm・40mm の溜まりが沈む溜まりの半分）は中破の始まりと同じ点', () => {
    const p = transportGunfireParamsFromData(rec('ijn_transport')['gun_sinking'], 'ijn_transport')!;
    expect(p.fireDamage / p.sinkDamage).toBe(SHIP_DAMAGE_MEDIUM_FROM);
  });
  it('味方の艦: 小さい砲だけでは小破まで（船体の 6 割より下へ削れない）＝中破と大破は戦艦・重巡の主砲か九三式を受けた印', () => {
    expect(shipDamageStage(0, 1, lostShare(RAID_RULES.enemy.shipFire.allyFloorRatio, 1))).toBe(SHIP_DAMAGE_LIGHT);
  });
  it('炎と煙の大きさの倍: 駆逐艦の絵が 1・大きい艦ほど大きく上限まで', () => {
    const beam = (id: string): number => (rec(id)['beam_m'] as number) * (gameData.hitRateModel.world.sprite_scale as number);
    expect(shipDamageSize(beam('ijn_destroyer'))).toBeCloseTo(1, 1);
    const order = ['ijn_destroyer', 'ijn_cruiser_nagara', 'ijn_cruiser_mogami', 'ijn_battleship_kongo', 'ijn_battleship_yamato'].map((id) => shipDamageSize(beam(id)));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
    expect(shipDamageSize(1e6)).toBe(SHIP_DAMAGE_SIZE_MAX);
  });
});

describe('段ごとの絵の値（config/ship-damage-art-config）', () => {
  it('段が上がるほど炎・照り返し・煙・焼け跡・船体の暗さが増す（小破は炎なし・大破は傷の場所の全部が燃える）', () => {
    for (const [name, a] of Object.entries({ SHIP_FLAME_M, SHIP_GLOW_ALPHA, SHIP_SMOKE_ALPHA, SHIP_SMOKE_R1_M, SHIP_SMOKE_LIFE_S, SHIP_BURN_ALPHA })) {
      expect(a, name).toHaveLength(4);
      expect(a[0], name).toBe(0);
      expect(a[3], name).toBeGreaterThan(a[2]);
      expect(a[2], name).toBeGreaterThan(a[1]);
    }
    expect(SHIP_FLAMES).toEqual([0, 0, 1, SHIP_DAMAGE_SPOTS.length]);
    expect(SHIP_FLAME_SPOT_SCALE).toHaveLength(SHIP_DAMAGE_SPOTS.length);
    expect(SHIP_EMBER_INTERVAL_S[3]).toBeLessThan(SHIP_EMBER_INTERVAL_S[2]);
    expect(SHIP_SMOKE_INTERVAL_S[1]).toBeGreaterThan(SHIP_SMOKE_INTERVAL_S[2]);
    expect(SHIP_SMOKE_INTERVAL_S[2]).toBeGreaterThan(SHIP_SMOKE_INTERVAL_S[3]);
    const lum = SHIP_HULL_TINT.map((c) => (c >> 16) + ((c >> 8) & 255) + (c & 255));
    expect(lum[0]).toBe(765);
    expect(lum).toEqual([...lum].sort((a, b) => b - a));
  });
  it('煙: 1 隻ぶんの玉の枠が大破の見えている数（寿命 ÷ 間隔）に足りる・色は段ごとに 1 つ以上', () => {
    for (const st of [1, 2, 3]) {
      expect(SHIP_SMOKE_LIFE_S[st]! / SHIP_SMOKE_INTERVAL_S[st]!).toBeLessThanOrEqual(SHIP_SMOKE_PUFFS_PER_SHIP + 1e-9);
      expect(SHIP_SMOKE_TINTS[st]!.length).toBeGreaterThan(0);
    }
  });
  it('焼け跡の穴は傷の場所の点（炎と煙の出る所と同じ。位置＝0.5 − 艦首への割合）', () => {
    expect(SHIP_BURN_PLANS).toHaveLength(SHIP_BURN_FRAMES);
    for (const plan of SHIP_BURN_PLANS) for (const [v, u] of plan.holes) expect(SHIP_DAMAGE_SPOTS.some(([a, s]) => Math.abs(0.5 - a - v) < 1e-9 && Math.abs(s - u) < 1e-9)).toBe(true);
    expect(SHIP_BURN_PLANS.map((p) => p.holes.length)).toEqual([0, 1, SHIP_DAMAGE_SPOTS.length]);
  });
});

describe('焼け跡・煙・照り返しの画素（assets/ship-damage-shape）', () => {
  it('焼け跡の覆いは 16 の艦形のどれの甲板の縁（張り出しの内）よりも内＝海の上に煤を描かない', () => {
    for (const [kind, lay] of Object.entries(SHIP_ART_LAYOUTS)) {
      for (let i = 1; i < 200; i++) {
        const v = i / 200;
        const deck = hullHalfWidthAt(lay.deckEdge ?? lay.hull, v, 1);
        expect(shipBurnMask(deck, v), `${kind} ${v}`).toBeLessThan(0.02);
        expect(shipBurnMask(-deck, v), `${kind} ${v}`).toBeLessThan(0.02);
      }
    }
    expect([shipBurnMask(0, 0), shipBurnMask(0, 1), shipBurnMask(0, 0.5)]).toEqual([0, 0, 1]);
  });
  it('段が上がるほど焼けた面積が増え、燃え残りの赤は中破から。同じ値なら同じ絵（乱数なし）', () => {
    const W = 32;
    const H = 256;
    const px = shipBurnPixels(W, H);
    expect(px).toEqual(shipBurnPixels(W, H));
    const sum = [0, 0, 0];
    const red = [0, 0, 0];
    const dark = [0, 0, 0]; // 濃い煤と穴（下の甲板が見えない濃さ）の画素
    for (let i = 0; i < W * H * SHIP_BURN_FRAMES; i++) {
      const f = Math.floor(i / (W * H));
      sum[f]! += px[i * 4 + 3]!;
      if (px[i * 4 + 3]! > 60 && px[i * 4]! > 120) red[f]!++;
      if (px[i * 4 + 3]! > 200 && px[i * 4]! < 60) dark[f]!++;
    }
    expect(sum[1]!).toBeGreaterThan(sum[0]! * 2);
    expect(sum[2]!).toBeGreaterThan(sum[1]! * 1.25); // 前は 2 倍（大破は甲板全体が黒かった。ユーザーの言葉 2026-12-22「大破が黒焦げすぎる」で抑えた）
    expect(red[0]).toBe(0);
    expect(red[1]!).toBeGreaterThan(0);
    expect(red[2]!).toBeGreaterThan(red[1]!);
    expect(dark[1]!).toBeGreaterThan(dark[0]!);
    expect(dark[2]!).toBeGreaterThan(dark[1]!);
  });
  it('大破の焦げは抑えめ: 濃い煤は絵の 12% まで（前は 2 割＝甲板の黒い塗り）・船体の色は中破より暗いが赤と青が読める明るさ', () => {
    const W = 32;
    const H = 256;
    const px = shipBurnPixels(W, H);
    let dark = 0;
    for (let i = W * H * 2; i < W * H * 3; i++) if (px[i * 4 + 3]! > 200 && px[i * 4]! < 60) dark++;
    expect(dark / (W * H)).toBeLessThan(0.12);
    expect(SHIP_BURN_PLANS[2]!.wash).toBeLessThanOrEqual(0.2);
    for (const [, , r] of SHIP_BURN_PLANS[2]!.soot) expect(r).toBeLessThanOrEqual(0.55); // 塊は船幅の内（甲板の幅いっぱいに塗らない）
    const ch = (c: number): number[] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    for (let k = 0; k < 3; k++) {
      for (let st = 1; st <= 3; st++) expect(ch(SHIP_HULL_TINT[st]!)[k]!).toBeLessThan(ch(SHIP_HULL_TINT[st - 1]!)[k]!);
      expect(ch(SHIP_HULL_TINT[3]!)[k]!).toBeGreaterThanOrEqual(0xb4);
    }
  });
  it('煙の玉と照り返しは縁で 0（四角い切れ目が出ない）・中が濃い', () => {
    for (const px of [shipSmokePixels(64), shipGlowPixels(64)]) {
      for (let i = 0; i < 64; i++) for (const k of [i, 63 * 64 + i, i * 64, i * 64 + 63]) expect(px[k * 4 + 3]).toBeLessThanOrEqual(1);
      expect(px[(32 * 64 + 32) * 4 + 3]).toBeGreaterThan(110);
    }
  });
});

describe('殴り込みの読み口（systems/raid-art-views）', () => {
  const setup = raidSetup(10);
  const w = createRaidWorld(setup, raidForceOf(1, 4, 'auto', undefined, [0, 1, 3, 4]), 1);
  const img = (): object => ({ visible: true, alpha: 1, x: 0, y: 0, rotation: 0, displayWidth: 20, displayHeight: 200 });
  const v = buildRaidArtViews(w, w.ships.map(img), w.allies.map(img), w.boats.map(img), { splash: () => {} });
  const ships = v.shipDamage.destroyers.ships;
  const stage = (i: number): number => shipDamageStage(ships[i]!.hitsTaken, ships[i]!.spec.hitsToSink, ships[i]!.gunShare ?? 0);
  it('敵の艦の全部と味方の艦の全部が入る（前は味方の艦に傷が出ず、敵の護衛の砲の傷も出なかった）', () => {
    expect(ships).toHaveLength(w.ships.length + w.allies.length);
    expect(ships.map((_, i) => stage(i))).toEqual(ships.map(() => SHIP_DAMAGE_NONE));
  });
  it('敵の護衛は砲と爆弾で失った船体・旗艦は命中の本数（砲の「魚雷 1 本ぶん」も本数に入る）', () => {
    const e = w.ships[5]!;
    e.hullHp = e.kit.hullHp * 0.45;
    expect(stage(5)).toBe(SHIP_DAMAGE_MEDIUM);
    e.hullHp = e.kit.hullHp * 0.2;
    expect(stage(5)).toBe(SHIP_DAMAGE_HEAVY);
    w.ships[0]!.hitsTaken = 1;
    expect(stage(0)).toBe(SHIP_DAMAGE_LIGHT);
    w.ships[0]!.hitsTaken = Math.ceil(w.ships[0]!.kit.hitsToSink * 0.75);
    expect(stage(0)).toBe(SHIP_DAMAGE_HEAVY);
  });
  it('味方の艦は失った船体（応急修理で延びた船体の割合）と九三式の本数（段ごとの沈む本数。戦艦は 3 本で沈む＝1 本で小破・2 本で中破）', () => {
    const k = w.ships.length;
    w.allies[0]!.hp = w.allies[0]!.maxHp * 0.7;
    expect(stage(k)).toBe(SHIP_DAMAGE_LIGHT);
    const bb = setup.allyTiers[3]!.torpedoHitsToSink;
    expect(bb).toBe(3);
    w.allies[2]!.torpedoHitsTaken = 1;
    expect(stage(k + 2)).toBe(SHIP_DAMAGE_LIGHT);
    w.allies[2]!.torpedoHitsTaken = 2;
    expect(stage(k + 2)).toBe(SHIP_DAMAGE_MEDIUM);
    expect(ships[k + 2]!.out).toBe(false);
  });
});

describe('作法', () => {
  it('絵だけ: 乱数を引かず、毎フレームの口で確保しない。値の config は何も import しない', () => {
    for (const f of ['src/core/ship-damage.ts', 'src/core/damage-smoke.ts', 'src/assets/ship-damage-shape.ts', 'src/assets/ship-damage-art.ts', 'src/systems/ship-damage-fx.ts', 'src/systems/ship-smoke-fx.ts']) {
      expect(code(f), f).not.toMatch(/Math\.random|SeededRng/);
    }
    expect(scanAllocations('src/core/ship-damage.ts', []).bad).toEqual([]);
    expect(scanAllocations('src/core/damage-smoke.ts', []).bad).toEqual([]);
    // クラスのメソッドは名で本体を取り出して見る（scanAllocations は関数だけを見る＝メソッドの検査が空だった。見直しで見つけた）
    const methods: Record<string, string[]> = { 'src/systems/ship-damage-fx.ts': ['update', 'hide', 'flameTarget', 'spotAt', 'updateShip', 'updateGlow'], 'src/systems/ship-smoke-fx.ts': ['emit', 'update'] };
    for (const [f, names] of Object.entries(methods)) {
      for (const n of names) {
        const body = methodBody(code(f), n);
        expect(body.length, `${f} ${n}`).toBeGreaterThan(40);
        for (const re of ALLOC_PATTERNS) expect(body, `${f} ${n} ${re}`).not.toMatch(re);
      }
    }
    expect(scanAllocations('src/systems/ship-damage-fx.ts', ['gunnedShip', 'landingShip']).bad).toEqual([]);
    expect(code('src/config/ship-damage-art-config.ts')).not.toMatch(/^import /m);
  });
  it('世界の絵の持ち主は 13 任務も殴り込みも同じ物を作る。火災の層（systems/fire-fx）は艦の炎を持たない（二重に燃えない）', () => {
    expect(code('src/systems/world-art.ts')).toContain('ShipDamageFx.of(scene, w, this.sparks.kit)');
    expect(code('src/systems/raid-art.ts')).toContain('ShipDamageFx.of(scene, this.views.shipDamage, this.sparks.kit)');
    expect(code('src/systems/fire-fx.ts')).not.toMatch(/hitsTaken > 0 \|\||tgun/);
    expect(code('src/systems/fire-fx.ts')).toContain('set(p, false, s.sinking, shown(s.sprite), s.state, s.sprite)');
  });
  it('煙と焼け跡の絵は固定の画素（描画倍率 RENDER_SCALE で割らない＝iPhone で小さくならない。前の中破の煙は割っていた）', () => {
    for (const f of ['src/systems/ship-damage-fx.ts', 'src/systems/ship-smoke-fx.ts', 'src/assets/ship-damage-art.ts']) expect(code(f), f).not.toContain('RENDER_SCALE');
  });
});
