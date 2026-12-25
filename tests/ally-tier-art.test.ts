// v0.13.1 S2（殴り込みの友軍艦の改装の段。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」・決め U-A20「照明弾と嫌がらせ」）の絵:
// - 見分けの鍵（並び）: 軽巡 クリーブランド級＝6 インチ三連装 4＋中心線の 5 インチ連装 2＋舷の 5 インチ連装 4・艦尾のカタパルト 2、重巡 バルチモア級（v0.13.1 IP1 でニューオーリンズ級から）＝8 インチ三連装 3＋
//   中心線の 5 インチ連装 2＋舷の 5 インチ連装 4・艦尾のカタパルト 2、戦艦 ノースカロライナ級＝16 インチ三連装 3（26・35・77%）＋5 インチ連装 10、水上機母艦 カーチス＝5 インチ単装 4・煙突 1・格納庫・水上機の甲板。米の巡洋艦に発射管は無い。
// - 背負い式の決まり・塔の段（tests/raid-capital-art と同じ決まり）。置き方（船体の内・≥ 2 単位・単系統の色）は tests/destroyer-art、R22 の輪郭は tests/ship-art、砲座は tests/gun-mounts。
// - 絵の鍵と寸法: 段の絵は初めて使う時に 1 回（ストアのドック・殴り込みの戦闘の始めの tiers）。Boot は作らない。ブラックキャットの絵は翼幅 × 全長 × sprite_scale × 密度 2。
// - source の pin: ally-capital-art-config は型だけを import・乱数なし・300 行以下。ブラックキャットの絵の毎フレームは確保しない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hullTexSize } from '../src/assets/art-dims';
import { capitalPlan, isCapitalKind, pagodaTier } from '../src/assets/capital-plan';
import type { DestroyerPart } from '../src/assets/destroyer-plan';
import { ALLY_CAPITAL_ART, ALLY_TOWER_ROWS } from '../src/config/ally-capital-art-config';
import { ALLY_TIER_TEX, BLACK_CAT_LENGTH_M, BLACK_CAT_SPAN_M, BLACK_CAT_TEX, BLACK_CAT_TEX_DENSITY } from '../src/config/ally-tier-art-config';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { SHIP_ART_LAYOUTS, artTexDensity, shipArtKind } from '../src/config/ship-art-config';
import { raidSetup } from './raid-kit';

const SS = gameData.hitRateModel.world.sprite_scale as number;
const RF = getRaidRules(gameData).allies.refits;
const US = [['cleveland', RF.cl.enemyId, 'cl'], ['baltimore', RF.ca.enemyId, 'ca'], ['northcarolina', RF.bb.enemyId, 'bb'], ['curtiss', RF.av.enemyId, 'av']] as const;
type UsKind = (typeof US)[number][0];
const dims = (id: string): { L: number; B: number } => { const r = getEnemyRecord(gameData, id); return { L: r.length_m * SS, B: r.beam_m * SS }; };
type Gun = Extract<DestroyerPart, { t: 'gun' }>;
type Part<K extends DestroyerPart['t']> = Extract<DestroyerPart, { t: K }>;
const planOf = (kind: UsKind): { L: number; B: number; parts: readonly DestroyerPart[] } => {
  const { L, B } = dims(US.find(([k]) => k === kind)![1]);
  return { L, B, parts: capitalPlan(kind, L, B).parts };
};
/** 中心線の砲塔（主砲塔と中心線の副砲塔＝段 lift を持つ物）を艦首から */
const turrets = (parts: readonly DestroyerPart[], B: number): Gun[] =>
  parts.filter((p): p is Gun => p.t === 'gun' && p.lift !== undefined && Math.abs(p.cx - B / 2) < 1e-9).sort((a, b) => a.cy - b.cy);
/** 舷の副砲（段なし） */
const sideGuns = (parts: readonly DestroyerPart[]): Gun[] => parts.filter((p): p is Gun => p.t === 'gun' && p.lift === undefined);
const ofType = <K extends DestroyerPart['t']>(parts: readonly DestroyerPart[], t: K): Part<K>[] => parts.filter((p): p is Part<K> => p.t === t).sort((a, b) => a.cy - b.cy);
const front = (p: { cy: number; len: number }): number => p.cy - p.len / 2;
const back = (p: { cy: number; len: number }): number => p.cy + p.len / 2;
const towerOf = (parts: readonly DestroyerPart[], style: string): Part<'pagoda'> => ofType(parts, 'pagoda').find((p) => p.style === style)!;

describe('鍵と形（v0.13.1 S2）', () => {
  it('段の鍵 → 形（cl クリーブランド級・ca バルチモア級・bb ノースカロライナ級・av カーチス）。駆逐艦の段は今の青いフレッチャー級の鍵。密度 2・戦艦と巡洋艦の描き方', () => {
    expect(ALLY_TIER_TEX.dd).toBe('tex-destroyer-ally-us');
    for (const [kind, , tier] of US) {
      expect(shipArtKind(ALLY_TIER_TEX[tier]), tier).toBe(kind);
      expect(artTexDensity(ALLY_TIER_TEX[tier]), tier).toBe(2);
      expect(isCapitalKind(kind), kind).toBe(true);
    }
    expect(Object.keys(ALLY_CAPITAL_ART).sort()).toEqual(['baltimore', 'cleveland', 'curtiss', 'northcarolina']);
    expect([dims(RF.cl.enemyId), dims(RF.ca.enemyId), dims(RF.bb.enemyId), dims(RF.av.enemyId)]).toEqual([
      { L: 371.8, B: 40.4 }, { L: 410.6, B: 43.2 }, { L: 444.2, B: 66 }, { L: 321.4, B: 42.2 },
    ]);
  });
});

describe('見分けの鍵（並びは資料・位置は推定＝CHANGELOG の v0.13.1 S2）', () => {
  it('軽巡 クリーブランド級: 6 インチ三連装 4（2・3 番が背負い式）と中心線の 5 インチ連装 2（前は 2 番の上・後ろは 3 番の上）・舷の 5 インチ連装 片舷 2・台なしの煙突 2・艦尾の両舷のカタパルト 2 と水上機 1・艦尾のクレーン・発射管なし', () => {
    const { L, B, parts } = planOf('cleveland');
    expect(turrets(parts, B).map((p) => [p.style, p.dir, p.lift])).toEqual([['triple', 1, 0], ['triple', 1, 1], ['twin', 1, 2], ['twin', -1, 2], ['triple', -1, 1], ['triple', -1, 0]]);
    const side = sideGuns(parts);
    expect(side.map((p) => [p.style, Math.sign(p.cx - B / 2)])).toEqual([['twin', 1], ['twin', -1], ['twin', 1], ['twin', -1]]);
    expect([ofType(parts, 'funnel').length, ofType(parts, 'stack').length, ofType(parts, 'tubes').length, ofType(parts, 'casemate').length]).toEqual([2, 0, 0, 0]);
    const cats = ofType(parts, 'catapult');
    expect(cats.map((p) => [Math.sign(p.cx - B / 2), Math.sign(p.ang), p.cy > 0.85 * L])).toEqual([[1, 1, true], [-1, -1, true]]);
    const g = turrets(parts, B);
    for (const c of cats) expect(front(c)).toBeGreaterThan(back(g[5]!) + g[5]!.barrel - 1e-9); // カタパルトは 4 番の砲身の後ろ
    expect(ofType(parts, 'plane').map((p) => p.bi)).toEqual([true]);
    expect(ofType(parts, 'crane').map((p) => p.y0 / L > 0.95)).toEqual([true]);
    const tower = towerOf(parts, 'cleveland');
    expect(back(g[2]!)).toBeLessThanOrEqual(front(tower) + 1e-9); // 前の 5 インチ連装は艦橋の前
    expect(SHIP_ART_LAYOUTS.cleveland.hull.at(-1)![1]).toBeGreaterThan(0.6); // 幅の広いトランサムの艦尾
  });
  it('重巡 バルチモア級（v0.13.1 IP1）: 8 インチ三連装 3（2 番が背負い式・3 番は後ろ向き）と中心線の 5 インチ連装 2（前は 2 番の上・後ろは 3 番の上）・舷の 5 インチ連装 片舷 2・煙突 2・艦尾の両舷のカタパルト 2 と水上機 1・艦尾のクレーン・発射管なし', () => {
    const { L, B, parts } = planOf('baltimore');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['triple', 1, 0], ['triple', 1, 1], ['twin', 1, 2], ['twin', -1, 2], ['triple', -1, 0]]);
    const side = sideGuns(parts);
    expect(side.map((p) => [p.style, Math.sign(p.cx - B / 2)])).toEqual([['twin', 1], ['twin', -1], ['twin', 1], ['twin', -1]]);
    expect([ofType(parts, 'funnel').length, ofType(parts, 'tubes').length]).toEqual([2, 0]);
    const cats = ofType(parts, 'catapult');
    expect(cats.map((p) => [Math.sign(p.cx - B / 2), p.cy > 0.85 * L])).toEqual([[1, true], [-1, true]]);
    for (const c of cats) expect(front(c)).toBeGreaterThan(back(g[4]!) + g[4]!.barrel - 1e-9); // カタパルトは 3 番の砲身の後ろ
    expect(ofType(parts, 'plane').map((p) => p.bi)).toEqual([true]);
    expect(ofType(parts, 'crane').map((p) => p.y0 / L > 0.95)).toEqual([true]);
    expect(back(g[2]!)).toBeLessThanOrEqual(front(towerOf(parts, 'baltimore')) + 1e-9); // 前の 5 インチ連装は艦橋の前
    expect(g[0]!.w).toBeGreaterThan(turrets(planOf('cleveland').parts, dims(RF.cl.enemyId).B)[0]!.w); // 8 インチの砲塔は軽巡の 6 インチより大きい
    expect(L / B).toBeGreaterThan(9); // 205.3 × 21.6 m
  });
  it('戦艦 ノースカロライナ級: 16 インチ三連装 3（長さの 26・35・77%。2 番が背負い式）・5 インチ連装 片舷 5・煙突 2・塔の艦橋は 2 番の後ろ・艦尾の両舷のカタパルト 2 と水上機 1（単葉）・艦尾のクレーン', () => {
    const { L, B, parts } = planOf('northcarolina');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['triple', 1, 0], ['triple', 1, 1], ['triple', -1, 0]]);
    g.forEach((p, i) => expect(p.cy / L).toBeCloseTo([0.26, 0.35, 0.77][i]!, 9));
    for (const m of g) expect(m.w).toBeGreaterThanOrEqual(0.4 * B);
    const side = sideGuns(parts);
    expect(side.filter((p) => p.cx > B / 2 && p.style === 'twin')).toHaveLength(5);
    expect(side).toHaveLength(10);
    expect(ofType(parts, 'funnel')).toHaveLength(2);
    expect(back(g[1]!)).toBeLessThan(front(towerOf(parts, 'northcarolina')));
    const cats = ofType(parts, 'catapult');
    expect(cats.map((p) => [Math.sign(p.cx - B / 2), p.cy > 0.85 * L])).toEqual([[1, true], [-1, true]]);
    expect(ofType(parts, 'plane').map((p) => p.bi)).toEqual([false]);
    expect(ofType(parts, 'crane').map((p) => p.y0 / L > 0.95)).toEqual([true]);
    expect(L / B).toBeLessThan(7); // 222.1 × 33.0 m（巡洋艦より太い）
  });
  it('水上機母艦 カーチス: 5 インチ単装 4（前 2・後ろ 2。2・3 番が高い台）・大きな煙突 1・中央の格納庫（煙突と後ろの砲の間）とクレーン 3・艦尾の水上機の甲板に機 1・カタパルト・発射管・副砲なし', () => {
    const { B, parts } = planOf('curtiss');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['single5', 1, 0], ['single5', 1, 1], ['single5', -1, 1], ['single5', -1, 0]]);
    const [funnel] = ofType(parts, 'funnel');
    const hangar = towerOf(parts, 'curtissHangar');
    expect(ofType(parts, 'funnel')).toHaveLength(1);
    expect(back(funnel!) < front(hangar) && back(hangar) < front(g[2]!)).toBe(true);
    expect(ofType(parts, 'crane')).toHaveLength(3);
    const [deck] = ofType(parts, 'deck');
    expect(front(deck!)).toBeGreaterThan(back(g[3]!));
    expect(ofType(parts, 'plane').filter((p) => p.cy > front(deck!) && p.cy < back(deck!))).toHaveLength(1);
    expect([ofType(parts, 'catapult').length, ofType(parts, 'tubes').length, sideGuns(parts).length]).toEqual([0, 0, 0]);
  });
  it('大きさの順（記録の寸法。v0.13.1 IP1 のユーザーの感想「重巡が軽巡より小さいんだけど仕様？」でバルチモア級へ）: 戦艦 ＞ 重巡 ＞ 軽巡 ＞ 水上機母艦の長さ・戦艦がいちばん幅広い（改装で艦が大きくなる＝ドックは同じ縮尺）', () => {
    const [cl, ca, bb, av] = US.map(([, id]) => dims(id));
    expect(bb!.L > ca!.L && ca!.L > cl!.L && cl!.L > av!.L).toBe(true);
    expect(bb!.B).toBeGreaterThan(Math.max(cl!.B, ca!.B, av!.B));
    expect(cl!.L).toBeGreaterThan(dims(getRaidRules(gameData).allies.enemyId).L);
  });
});

describe('背負い式と塔（tests/raid-capital-art と同じ決まり）', () => {
  it.each(US.map(([k]) => k))('%s: 砲塔どうしは重ならず、砲身が別の砲塔に掛かるのは高い砲塔が後で描かれる時だけ。塔・煙突・マスト・クレーンは砲塔の後', (kind) => {
    const { B, parts } = planOf(kind);
    const g = turrets(parts, B);
    const body = (p: Gun): [number, number] => [front(p), back(p)];
    const barrel = (p: Gun): [number, number] => (p.dir === 1 ? [front(p) - p.barrel, front(p)] : [back(p), back(p) + p.barrel]);
    const hit = (a: [number, number], b: [number, number]): boolean => a[0] < b[1] - 1e-9 && b[0] < a[1] - 1e-9;
    const over: number[][] = [];
    for (const a of g) {
      for (const b of g) {
        if (a === b) continue;
        expect(hit(body(a), body(b))).toBe(false);
        if (!hit(barrel(a), body(b))) continue;
        expect(a.lift!).toBeGreaterThan(b.lift!);
        expect(parts.indexOf(a)).toBeGreaterThan(parts.indexOf(b));
        over.push([g.indexOf(a), g.indexOf(b)]);
      }
    }
    const want: Record<UsKind, number[][]> = { cleveland: [[1, 0], [2, 1], [3, 4], [4, 5]], baltimore: [[1, 0], [2, 1]], northcarolina: [[1, 0]], curtiss: [] };
    expect(over).toEqual(want[kind]);
    const last = Math.max(...g.map((p) => parts.indexOf(p)));
    for (const p of parts) if (p.t === 'pagoda' || p.t === 'stack' || p.t === 'funnel' || p.t === 'mast' || p.t === 'crane') expect(parts.indexOf(p), p.t).toBeGreaterThan(last);
  });
  it.each(US.map(([k]) => k))('%s: 塔の段はどれも部品の箱の内・2 単位以上・最上段がいちばん小さい・米の艦橋は 5 段以下（日本の塔より低い）', (kind) => {
    const { parts } = planOf(kind);
    for (const p of ofType(parts, 'pagoda')) {
      const areas: number[] = [];
      expect(p.tiers, p.style).toBeLessThanOrEqual(5);
      for (let k = 0; k < p.tiers; k++) {
        const [x, y, w, h] = pagodaTier(p, k);
        expect(x, `${p.style} ${k}`).toBeGreaterThanOrEqual(p.cx - p.w / 2 - 1e-9);
        expect(x + w, `${p.style} ${k}`).toBeLessThanOrEqual(p.cx + p.w / 2 + 1e-9);
        expect(y, `${p.style} ${k}`).toBeGreaterThanOrEqual(front(p) - 1e-9);
        expect(y + h, `${p.style} ${k}`).toBeLessThanOrEqual(back(p) + 1e-9);
        expect(Math.min(w, h), `${p.style} ${k}`).toBeGreaterThanOrEqual(2);
        areas.push(w * h);
      }
      expect(Math.min(...areas)).toBe(areas[areas.length - 1]);
    }
    expect(Object.keys(ALLY_TOWER_ROWS)).toHaveLength(8);
  });
});

/** 描いた物を数える偽の場面（paintCanvas の口: textures.exists・createCanvas・get。ctx は何でも受ける）。have は初めからある鍵 */
function fakeScene(made: { key: string; w: number; h: number; scale: number[]; calls: number }[], have: readonly string[]): unknown {
  const grad = { addColorStop: () => undefined };
  const ctxOf = (rec: { scale: number[]; calls: number }): unknown => new Proxy({}, {
    get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : k === 'scale' ? (x: number, y: number) => void rec.scale.push(x, y) : () => void rec.calls++),
    set: () => true,
  });
  const custom: Record<string, Record<string, unknown>> = {};
  return {
    textures: {
      exists: (key: string) => have.includes(key) || made.some((m) => m.key === key),
      createCanvas: (key: string, w: number, h: number) => { const rec = { key, w, h, scale: [] as number[], calls: 0 }; made.push(rec); return { context: ctxOf(rec), add: () => undefined, refresh: () => undefined }; },
      get: (key: string) => ({ customData: (custom[key] ??= {}) }),
    },
  };
}
type Made = { key: string; w: number; h: number; scale: number[]; calls: number }[];
const art = (await import(/* @vite-ignore */ ['..', 'src', 'assets', 'ally-tier-art'].join('/'))) as {
  ensureAllyTierTextures: (scene: unknown, data: typeof gameData, tiers?: readonly string[]) => number;
  ensureBlackCatTexture: (scene: unknown, spriteScale: number) => void;
};
const { ensureRaidTextures } = (await import(/* @vite-ignore */ ['..', 'src', 'assets', 'raid-ship-art'].join('/'))) as {
  ensureRaidTextures: (scene: unknown, data: typeof gameData, setup: ReturnType<typeof raidSetup>, tiers?: readonly number[]) => number;
};
const BOOT_KEYS = ['tex-boat-us_elco80', 'tex-battleship-fuso', 'tex-cruiser-mogami', 'tex-destroyer', 'tex-destroyer-ally-us'];

describe('絵の鍵と寸法（初めて使う時に 1 回）', () => {
  it('段の絵: 使う段だけ 1 回ずつ（同じ段は 1 枚・駆逐艦の段は Boot の絵のまま）。画素は hullTexSize(記録 × sprite_scale) × 密度 2・味方の青で細部まで', () => {
    const made: Made = [];
    expect(art.ensureAllyTierTextures(fakeScene(made, BOOT_KEYS), gameData, ['dd', 'cl', 'ca', 'bb', 'av', 'cl'])).toBe(4);
    expect(made.map((m) => m.key)).toEqual(['tex-ally-cruiser-cleveland', 'tex-ally-cruiser-baltimore', 'tex-ally-battleship-north-carolina', 'tex-ally-tender-curtiss']);
    for (const m of made) {
      const [, id] = US.find(([k]) => shipArtKind(m.key) === k)!;
      const { L, B } = dims(id);
      const k = m.scale[0]! / 2;
      const t = hullTexSize(L, B, k);
      expect([m.w, m.h], m.key).toEqual([t.w * 2, t.h * 2]);
      expect(m.calls, m.key).toBeGreaterThan(800);
    }
    const again: Made = [];
    expect(art.ensureAllyTierTextures(fakeScene(again, [...BOOT_KEYS, ...made.map((m) => m.key)]), gameData, ['cl', 'bb'])).toBe(0);
  });
  it('殴り込みの戦闘の始め: 出撃の段（tiers）があれば駆逐艦でない段の絵も（段の番号の重なりは 1 枚）。tiers の無い夜は今までどおり', () => {
    const made: Made = [];
    expect(ensureRaidTextures(fakeScene(made, BOOT_KEYS), gameData, raidSetup(1), [0, 2, 4, 2])).toBe(2);
    expect(made.map((m) => m.key)).toEqual(['tex-ally-cruiser-baltimore', 'tex-ally-tender-curtiss']);
    const none: Made = [];
    expect(ensureRaidTextures(fakeScene(none, BOOT_KEYS), gameData, raidSetup(1))).toBe(0);
    expect(ensureRaidTextures(fakeScene(none, BOOT_KEYS), gameData, raidSetup(1), [0, 0, 0, 0])).toBe(0);
  });
  it('ブラックキャットの絵: 翼幅 31.7 m × 全長 19.5 m × sprite_scale を密度 2 で 1 回（2 回目は作らない）', () => {
    const made: Made = [];
    const scene = fakeScene(made, []);
    art.ensureBlackCatTexture(scene, SS);
    art.ensureBlackCatTexture(scene, SS);
    expect(made.map((m) => m.key)).toEqual([BLACK_CAT_TEX]);
    const s = made[0]!.scale[0]!;
    expect(s / BLACK_CAT_TEX_DENSITY).toBeGreaterThan(0);
    expect([made[0]!.w, made[0]!.h]).toEqual([Math.ceil(BLACK_CAT_SPAN_M * SS * s), Math.ceil(BLACK_CAT_LENGTH_M * SS * s)]);
    expect(made[0]!.calls).toBeGreaterThan(30);
  });
  it('Boot は段の絵とブラックキャットの絵を作らない（ストアのドックと殴り込みの戦闘の始めだけ）', () => {
    const boot = readFileSync('src/scenes/boot-scene.ts', 'utf8');
    for (const k of ['ally-tier-art', 'cleveland', 'curtiss', 'BLACK_CAT']) expect(boot).not.toContain(k);
    // v0.13.8: ストアの母港は段ごとに 1 コマで描き（元の絵）、ドックと札の大きさに縮めた絵を作る（assets/store-path-paint）
    expect(readFileSync('src/assets/store-path-paint.ts', 'utf8')).toContain('jobs: scene.textures.exists(key) ? [] : [() => void ensureAllyTierTextures(scene, data, [t])]');
    expect(readFileSync('src/scenes/raid-scene.ts', 'utf8')).toContain('ensureRaidTextures(this, data, setup, s.tiers);');
  });
});

describe('source の pin（§7・§8）', () => {
  const lines = (f: string): number => readFileSync(f, 'utf8').split('\n').length - 1;
  it('ally-capital-art-config は型だけを import する・乱数なし・300 行以下。ブラックキャットの絵の毎フレーム（update）は確保しない', () => {
    const cfg = readFileSync('src/config/ally-capital-art-config.ts', 'utf8');
    for (const l of cfg.split('\n').filter((x) => x.startsWith('import '))) expect(l).toMatch(/^import type /);
    expect(cfg).not.toMatch(/Math\.random|SeededRng|SEED/);
    expect(lines('src/config/ally-capital-art-config.ts')).toBeLessThanOrEqual(300);
    expect(readFileSync('src/config/ally-tier-art-config.ts', 'utf8')).not.toMatch(/^import /m);
    const view = readFileSync('src/systems/raid-cat-view.ts', 'utf8');
    const update = view.slice(view.indexOf('  update(): void {'), view.indexOf('  destroy(): void {'));
    expect(update.length).toBeGreaterThan(100);
    expect(update).not.toMatch(/new |\.map\(|\.filter\(|=> |\[\]/);
    expect(view).not.toMatch(/Math\.random|SeededRng/);
  });
});
