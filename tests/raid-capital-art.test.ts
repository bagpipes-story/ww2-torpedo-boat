// v0.10.4 S1（殴り込みの新しい艦の絵。S0 は扶桑型・最上・駆逐艦の絵で代用）: 戦艦 金剛型・大和型、重巡 妙高型、軽巡 長良型の絵（新しい形 'kongo'・'yamato'・'myoko'・'nagara'。S2c で水上機母艦 日進の 'nisshin'。
// 細部は config/raid-capital-art-config、骨組みは ship-art-config の SHIP_ART_LAYOUTS、描き方は 13 任務の扶桑型・最上と同じ assets/capital-*）。ここは:
// - 13 任務の艦の絵は 1 本の線も変わらない: 描く呼び出し（塗り・線・道・グラデーションの止めと値の全部）の指紋が v0.10.4 S0 と同じ（扶桑型・最上・駆逐艦 4 形・輸送船の形。扶桑型は IP1・最上は IP2 で平面形を実艦に寄せた値）。
// - 絵の鍵と寸法: 殴り込みの戦闘の始め（assets/raid-ship-art の ensureRaidTextures）に、面の艦の記録から新しい鍵を 1 回ずつ（記録 × sprite_scale × 密度 2＝当たりと同じ大きさ）。
//   Boot は作らない（generateColumnTextures は今の 2 枚だけ）。
// - 見分けの鍵（1944 年の並び）・背負い式の決まり・source の pin。置き方の決まり（船体の内・≥ 2 単位・単系統の色）は tests/destroyer-art、砲座は tests/gun-mounts、R22 の輪郭は tests/ship-art。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hullTexSize } from '../src/assets/art-dims';
import { hullHalfWidthAt } from '../src/assets/boat-shape';
import { capitalPlan, isCapitalKind, pagodaTier } from '../src/assets/capital-plan';
import { destroyerPlan, type DestroyerPart } from '../src/assets/destroyer-plan';
import { paintDestroyer, type PaintCtx } from '../src/assets/destroyer-paint';
import { shipShape } from '../src/assets/ship-shape';
import { PALETTE_ALLY, PALETTE_ENEMY } from '../src/config/boat-art-config';
import { CAPITAL_DETAILS } from '../src/config/capital-layout-config';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { RAID_CAPITAL_ART } from '../src/config/raid-capital-art-config';
import { SHIP_ART_LAYOUTS, artTexDensity, shipArtKey, shipArtKind } from '../src/config/ship-art-config';
import { raidSetup } from './raid-kit';

const SS = gameData.hitRateModel.world.sprite_scale as number;
const dims = (id: string): { L: number; B: number } => { const r = getEnemyRecord(gameData, id); return { L: r.length_m * SS, B: r.beam_m * SS }; };
const RAID_SHIPS = [['kongo', 'ijn_battleship_kongo'], ['yamato', 'ijn_battleship_yamato'], ['myoko', 'ijn_cruiser_myoko'], ['nagara', 'ijn_cruiser_nagara'], ['nisshin', 'ijn_seaplane_tender_nisshin']] as const; // 日進は v0.10.4 S2c

/** 描く呼び出しを全部記録する ctx（メソッド名と引数・代入した値。数は 15 桁） */
function recorder(): { ctx: PaintCtx; log: string[] } {
  const log: string[] = [];
  const fmt = (v: unknown): string => (typeof v === 'number' ? v.toPrecision(15) : typeof v === 'object' && v !== null ? '[obj]' : String(v));
  const grad = (name: string, args: unknown[]): unknown => ({ addColorStop: (t: number, c: string) => log.push(`${name}.stop ${fmt(t)} ${c}`), __id: `${name}(${args.map(fmt).join(',')})` });
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get: (_t, k) => {
      if (typeof k !== 'string') return undefined;
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return (...a: unknown[]) => { log.push(`${k}(${a.map(fmt).join(',')})`); return grad(k, a); };
      if (k in target) return target[k];
      return (...a: unknown[]) => { log.push(`${k}(${a.map(fmt).join(',')})`); };
    },
    set: (_t, k, v) => { log.push(`${String(k)}=${typeof v === 'object' && v !== null ? (v as { __id?: string }).__id ?? '[obj]' : fmt(v)}`); target[String(k)] = v; return true; },
  });
  return { ctx: ctx as unknown as PaintCtx, log };
}
const sha = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);

describe('13 任務の艦の絵は 1 本の線も変わらない（v0.10.4 S0 の描く呼び出しの指紋）', () => {
  // 指紋は v0.10.4 S0（d78e444）の描き方で取った値。新しい形のために描き方を広げても（三連装の砲身・台なしの煙突・塔の段の表の読み口・甲板の縁）、今の形の呼び出しは同じ。
  // 扶桑型だけは v0.10.4 IP1 で平面形を実艦に寄せた（ユーザーの実機の感想「艦のフォルムが…デフォルメしすぎて見分けにくい」。us_05 の絵も変わる・世界は同じ）＝IP1 の指紋。
  // 最上は v0.10.4 IP2 で同じく（ユーザーの要望「重巡（最上・妙高型）と軽巡も同じく実艦に近づけてください」。us_05 の絵も変わる・世界は同じ）、IP3 で艦首の先にごくわずかな丸み＝IP3 の指紋
  it.each([
    ['kagero', 'ijn_destroyer', PALETTE_ENEMY.deck, 1062, '4e629f1c115f2315'],
    ['fletcher', 'us_destroyer', PALETTE_ENEMY.deck, 1086, 'dc196cadfb390d4f'],
    ['mutsuki', 'ijn_destroyer_mutsuki_enemy', PALETTE_ENEMY.deck, 908, '5b682d2369b6d52f'],
    ['mutsuki', 'ijn_destroyer_mutsuki_enemy', PALETTE_ALLY.deck, 908, '2770b598f37421ba'],
    ['subchaser', 'ijn_subchaser', PALETTE_ENEMY.deck, 566, '87166efcafecbec0'],
    ['fuso', 'ijn_battleship_fuso', PALETTE_ENEMY.deck, 5344, '9a8f114a6aa91db0'], // v0.10.4 IP1（S0 は 5188・ddc124b65b576c49）
    ['mogami', 'ijn_cruiser_mogami', PALETTE_ENEMY.deck, 4264, '1d1b838cbb6e3ef9'], // v0.10.4 IP3（IP2 は 4130・149b9809d36cd753、S0 は 3816・abc61e7e2a20f054）
    ['fletcher', 'us_destroyer', PALETTE_ALLY.deck, 1086, '912741c8776737f2'],
  ] as const)('%s（%s・地の色 %d）: 呼び出し %d 回・指紋 %s', (kind, id, base, n, hash) => {
    const { L, B } = dims(id);
    const { ctx, log } = recorder();
    paintDestroyer(ctx, isCapitalKind(kind) ? capitalPlan(kind, L, B) : destroyerPlan(kind, L, B), base);
    expect([log.length, sha(log.join('\n'))]).toEqual([n, hash]);
  });
  it('輸送船の形（ship-shape）も同じ', () => {
    const { L, B } = dims('ijn_transport');
    expect(sha(JSON.stringify(shipShape(SHIP_ART_LAYOUTS.transport, L, B)))).toBe('03dc1920a32de0e9');
  });
  it('13 任務の細部の表は扶桑型・最上だけのまま（殴り込みの 4 艦と S2c の日進は raid-capital-art-config）', () => {
    expect(Object.keys(CAPITAL_DETAILS).sort()).toEqual(['fuso', 'mogami']);
    expect(Object.keys(RAID_CAPITAL_ART).sort()).toEqual(['kongo', 'myoko', 'nagara', 'nisshin', 'yamato']);
    for (const [kind, id] of RAID_SHIPS) {
      expect(isCapitalKind(kind)).toBe(true);
      expect(shipArtKind(shipArtKey(id))).toBe(kind);
    }
  });
});

/** 描いた物を数える偽の場面（paintCanvas の口: textures.exists・createCanvas・get。ctx は何でも受ける）。have は初めからある鍵（Boot が作る物） */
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
type Ensure = (scene: unknown, data: typeof gameData, setup: ReturnType<typeof raidSetup>) => number;
const { ensureRaidTextures } = (await import(/* @vite-ignore */ ['..', 'src', 'assets', 'raid-ship-art'].join('/'))) as { ensureRaidTextures: Ensure };
/** Boot が作る鍵（殴り込みが使う物: 艇・扶桑型・最上・陽炎型・味方のフレッチャー級） */
const BOOT_KEYS = ['tex-boat-us_elco80', 'tex-battleship-fuso', 'tex-cruiser-mogami', 'tex-destroyer', 'tex-destroyer-ally-us'];

describe('絵の鍵と寸法（殴り込みの戦闘の始めに 1 回）', () => {
  it('10 面（大和型・金剛型 2・妙高型 2・長良型・駆逐艦 4・S2c の水上機母艦 日進）: 新しい鍵を 1 回ずつ（同じ形の 2 隻は 1 枚）。画素は hullTexSize(記録 × sprite_scale) × 密度 2', () => {
    const made: { key: string; w: number; h: number; scale: number[]; calls: number }[] = [];
    expect(ensureRaidTextures(fakeScene(made, BOOT_KEYS), gameData, raidSetup(10))).toBe(5);
    expect(made.map((m) => m.key)).toEqual(['tex-battleship-yamato', 'tex-battleship-kongo', 'tex-cruiser-myoko', 'tex-cruiser-nagara', 'tex-tender-nisshin']);
    const ids: Record<string, string> = { 'tex-battleship-yamato': 'ijn_battleship_yamato', 'tex-battleship-kongo': 'ijn_battleship_kongo', 'tex-cruiser-myoko': 'ijn_cruiser_myoko', 'tex-cruiser-nagara': 'ijn_cruiser_nagara', 'tex-tender-nisshin': 'ijn_seaplane_tender_nisshin' };
    for (const m of made) {
      const S = artTexDensity(m.key);
      const k = m.scale[0]! / S; // node の RENDER_SCALE（window なし）
      const { L, B } = dims(ids[m.key]!);
      const t = hullTexSize(L, B, k);
      expect(S, m.key).toBe(2);
      expect([m.w, m.h], m.key).toEqual([t.w * S, t.h * S]);
      expect(m.calls, m.key).toBeGreaterThan(1000); // 細部まで描いた（戦艦・巡洋艦の描き方）
    }
    expect([dims('ijn_battleship_yamato'), dims('ijn_battleship_kongo'), dims('ijn_cruiser_myoko'), dims('ijn_cruiser_nagara'), dims('ijn_seaplane_tender_nisshin')]).toEqual([
      { L: 526, B: 77.8 }, { L: 444, B: 62 }, { L: 407.6, B: 41.4 }, { L: 324.2, B: 28.4 }, { L: 385, B: 39.4 },
    ]);
  });
  it('1〜5 面と 7 面（扶桑型・最上・駆逐艦だけ）は新しい鍵を作らない（Boot の絵のまま）。6・8・9 面はその面の新しい艦だけ', () => {
    const newKeys = (stage: number): string[] => {
      const made: { key: string; w: number; h: number; scale: number[]; calls: number }[] = [];
      ensureRaidTextures(fakeScene(made, BOOT_KEYS), gameData, raidSetup(stage));
      return made.map((m) => m.key);
    };
    for (const st of [1, 2, 3, 4, 5, 7]) expect(newKeys(st), `${st} 面`).toEqual([]);
    expect(newKeys(6)).toEqual(['tex-battleship-kongo', 'tex-cruiser-nagara']);
    expect(newKeys(8)).toEqual(['tex-cruiser-myoko', 'tex-cruiser-nagara']);
    expect(newKeys(9)).toEqual(['tex-battleship-kongo', 'tex-cruiser-myoko', 'tex-cruiser-nagara']);
  });
  it('Boot は新しい鍵を作らない（generateColumnTextures は us_05 の列の 2 枚だけ・Boot の行は今のまま）', () => {
    const boot = readFileSync('src/scenes/boot-scene.ts', 'utf8');
    for (const k of ['kongo', 'yamato', 'myoko', 'nagara', 'nisshin']) expect(boot).not.toContain(k);
    expect(readFileSync('src/assets/raid-ship-art.ts', 'utf8')).toContain('generateDestroyerTexture(scene, { lengthUnits: r.length_m * k, beamUnits: r.beam_m * k }, key);');
  });
});

describe('source の pin（§7・§8）', () => {
  const lines = (f: string): number => readFileSync(f, 'utf8').split('\n').length - 1;
  it('raid-capital-art-config は型だけを import する（実行時は何も import しない）・乱数なし・300 行以下。capital-kinds は 60 行以下', () => {
    const cfg = readFileSync('src/config/raid-capital-art-config.ts', 'utf8');
    for (const l of cfg.split('\n').filter((x) => x.startsWith('import '))) expect(l).toMatch(/^import type /);
    expect(cfg).not.toMatch(/Math\.random|SeededRng|SEED/);
    expect(lines('src/config/raid-capital-art-config.ts')).toBeLessThanOrEqual(300);
    expect(lines('src/assets/capital-kinds.ts')).toBeLessThanOrEqual(60);
    expect(readFileSync('src/assets/capital-kinds.ts', 'utf8')).not.toMatch(/Math\.random|SeededRng/);
  });
});

type Gun = Extract<DestroyerPart, { t: 'gun' }>;
type Part<K extends DestroyerPart['t']> = Extract<DestroyerPart, { t: K }>;
/** 中心線の砲塔（主砲塔・大和型の副砲塔。段 lift を持つ物＝高角砲は除く）を艦首から */
const turrets = (parts: readonly DestroyerPart[], B: number): Gun[] =>
  parts.filter((p): p is Gun => p.t === 'gun' && p.lift !== undefined && Math.abs(p.cx - B / 2) < 1e-9).sort((a, b) => a.cy - b.cy);
const ofType = <K extends DestroyerPart['t']>(parts: readonly DestroyerPart[], t: K): Part<K>[] => parts.filter((p): p is Part<K> => p.t === t).sort((a, b) => a.cy - b.cy);
const front = (p: { cy: number; len: number }): number => p.cy - p.len / 2;
const back = (p: { cy: number; len: number }): number => p.cy + p.len / 2;
const planOf = (kind: (typeof RAID_SHIPS)[number][0]): { L: number; B: number; parts: readonly DestroyerPart[] } => {
  const id = RAID_SHIPS.find(([k]) => k === kind)![1];
  const { L, B } = dims(id);
  return { L, B, parts: capitalPlan(kind, L, B).parts };
};
const towerOf = (parts: readonly DestroyerPart[], style: string): Part<'pagoda'> => ofType(parts, 'pagoda').find((p) => p.style === style)!;
/** 高角砲（中心線の外の連装・段なし） */
const haOf = (parts: readonly DestroyerPart[]): Gun[] => parts.filter((p): p is Gun => p.t === 'gun' && p.lift === undefined && p.style === 'twin');

describe('見分けの鍵（1944 年の並び。資料は CHANGELOG の v0.10.4 S1）', () => {
  it('金剛型: 連装の主砲塔 4＝1・2（塔の前・前向き。2 は背負い式）・3（煙突と後檣と後ろの射撃指揮所の後ろ・後ろ向き・甲板の高さ）・4（後ろ向き）、煙突 2（台つき）、中心線のカタパルトは 3・4 番の間で零観の形 1 機、舷側の砲郭 片舷 4・高角砲 6', () => {
    const { L, B, parts } = planOf('kongo');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['twin', 1, 0], ['twin', 1, 1], ['twin', -1, 0], ['twin', -1, 0]]);
    const [tower, aft] = [towerOf(parts, 'kongo'), towerOf(parts, 'kongoAft')];
    const stacks = ofType(parts, 'stack');
    expect(stacks.map((p) => p.trunk)).toEqual([false, false]);
    expect(stacks[0]!.fw).toBeGreaterThan(stacks[1]!.fw); // 前の煙突が太い（第一次改装で前の煙突を除き 2 番目を太くした）
    expect(back(g[1]!)).toBeLessThan(front(tower));
    expect(back(tower) <= front(stacks[0]!) && back(stacks[1]!) < front(aft)).toBe(true);
    const mast = ofType(parts, 'mast');
    expect(mast).toHaveLength(1);
    expect(mast[0]!.cy > back(stacks[1]!) && mast[0]!.cy < front(aft)).toBe(true);
    expect(front(g[2]!)).toBeGreaterThan(back(aft));
    const [cat] = ofType(parts, 'catapult');
    expect(ofType(parts, 'catapult')).toHaveLength(1);
    expect([cat!.cx, cat!.ang]).toEqual([B / 2, 0]);
    expect(front(cat!) > back(g[2]!) && back(cat!) < front(g[3]!)).toBe(true);
    const planes = ofType(parts, 'plane');
    expect(planes.map((p) => [p.bi, Math.abs(p.cy - cat!.cy) < 1e-9])).toEqual([[true, true]]);
    expect(ofType(parts, 'casemate').map((p) => [p.side, p.n])).toEqual([[1, 4], [-1, 4]]);
    expect(haOf(parts)).toHaveLength(6);
    expect([3, 1].map((n) => parts.filter((p) => p.t === 'aa' && p.n === n).length)).toEqual([10, 10]);
    expect(SHIP_ART_LAYOUTS.kongo.forecastle).toEqual([0.565, 'line']); // 長い船首楼は 3 番の前で一段下がる
    expect(g[2]!.cy / L).toBeGreaterThan(0.565);
  });
  it('大和: 三連装の主砲塔 3＝1・2（前向き。2 は背負い式）・3（後ろ向き）と中心線の 15.5 cm 三連装 2（前は 2 番の上・後ろは 3 番の上）、塔の艦橋・台つきの煙突 1・後檣・後ろの射撃指揮所の並び、高角砲 片舷 6、艦尾の両舷のカタパルト 2 と水上機 2・艦尾のクレーン、甲板に短艇なし', () => {
    const { L, B, parts } = planOf('yamato');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['triple', 1, 0], ['triple', 1, 1], ['triple', 1, 2], ['triple', -1, 1], ['triple', -1, 0]]);
    const [m1, m2, s1, s2, m3] = g as [Gun, Gun, Gun, Gun, Gun];
    for (const m of [m1, m2, m3]) expect(m.w).toBeGreaterThanOrEqual(0.45 * B);
    for (const s of [s1, s2]) expect(s.w).toBeLessThan(0.3 * B);
    const [tower, aft] = [towerOf(parts, 'yamato'), towerOf(parts, 'yamatoAft')];
    const stacks = ofType(parts, 'stack');
    expect(stacks.map((p) => p.trunk)).toEqual([false]);
    const [mast] = ofType(parts, 'mast');
    expect(back(s1) <= front(tower) + 1e-9 && back(tower) <= front(stacks[0]!) + 1e-9).toBe(true);
    expect(back(stacks[0]!) < mast!.cy && mast!.cy < front(aft) && back(aft) < front(s2)).toBe(true);
    expect([m1.cy / L, m3.cy / L]).toEqual([0.28, 0.72]); // 1 番から 3 番まで 0.44 L（約 116 m。138 m の集中防御の区画の内）
    expect(haOf(parts).filter((p) => p.cx > B / 2)).toHaveLength(6);
    expect(haOf(parts)).toHaveLength(12);
    const cats = ofType(parts, 'catapult');
    expect(cats.map((p) => [Math.sign(p.cx - B / 2), Math.sign(p.ang), p.cy > 0.85 * L])).toEqual([[1, 1, true], [-1, -1, true]]);
    expect(ofType(parts, 'plane').map((p) => p.bi).sort()).toEqual([false, true]);
    const [crane] = ofType(parts, 'crane');
    expect(crane!.y0 / L).toBeGreaterThan(0.95);
    expect([ofType(parts, 'boat').length, ofType(parts, 'casemate').length, ofType(parts, 'deck').length]).toEqual([0, 0, 0]);
    expect(SHIP_ART_LAYOUTS.yamato.forecastle).toEqual([0.755, 'line']); // 3 番の後ろから一段低い航空機の甲板
  });
  it('妙高型: 連装の主砲塔 5＝1・2（前向き。2 は背負い式）・3（艦橋へ向く後ろ向き）・4（後ろ向き・背負い式）・5（後ろ向き）、太い前の煙突（二つの煙路）と台つきの後ろの煙突、航空機の甲板と両舷の四連装の発射管 片舷 2・カタパルト 2', () => {
    const { L, B, parts } = planOf('myoko');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['twin', 1, 0], ['twin', 1, 1], ['twin', -1, 0], ['twin', -1, 1], ['twin', -1, 0]]);
    const tower = towerOf(parts, 'myoko');
    // 3 番の砲身は艦橋へ向く（砲塔の後ろから艦橋の前の縁へ）
    expect(back(g[2]!)).toBeLessThan(front(tower));
    expect(back(g[2]!) + g[2]!.barrel).toBeGreaterThan(front(tower));
    expect(ofType(parts, 'stack').map((p) => p.trunk)).toEqual([true, false]);
    const [deck] = ofType(parts, 'deck');
    const stacks = ofType(parts, 'stack');
    expect(front(deck!)).toBeGreaterThan(back(stacks[1]!) - 1e-9);
    expect(back(deck!)).toBeLessThan(front(g[3]!));
    const tubes = ofType(parts, 'tubes');
    expect(tubes.map((p) => [Math.sign(p.cx - B / 2), p.n])).toEqual([[1, 4], [-1, 4], [1, 4], [-1, 4]]);
    for (const t of tubes) expect(t.cy > front(deck!) && t.cy < back(deck!)).toBe(true);
    const cats = ofType(parts, 'catapult');
    expect(cats.map((p) => [Math.sign(p.cx - B / 2), Math.sign(p.ang)])).toEqual([[1, 1], [-1, -1]]);
    expect(ofType(parts, 'plane').map((p) => [p.bi, Math.sign(p.cx - B / 2)])).toEqual([[true, 1]]);
    expect(haOf(parts)).toHaveLength(4);
    expect((g[3]!.cy - g[2]!.cy) / L).toBeGreaterThan(0.45); // 前後の砲塔の組の長い間（高雄型で 8.5 m 縮めた妙高型の見分け）
  });
  it('長良型（阿武隈）: 単装 14 cm の 1・2（前向き。2 は艦橋の前の高い台）・艦橋の両舷の 3・4 番・6 番（後ろ向き・高い台）、台なしの煙突 3、四連装の発射管 片舷 1、艦尾の連装の高角砲、5 番とカタパルトは無い（1943・1944 年に撤去）', () => {
    const { B, parts } = planOf('nagara');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['single12', 1, 0], ['single12', 1, 1], ['single12', -1, 1]]);
    const tower = towerOf(parts, 'nagara');
    expect(back(g[1]!)).toBeLessThan(front(tower));
    const wings = parts.filter((p): p is Gun => p.t === 'gun' && p.style === 'single12' && Math.abs(p.cx - B / 2) > 1e-9);
    expect(wings.map((p) => [Math.sign(p.cx - B / 2), p.dir, p.lift])).toEqual([[1, 1, 0], [-1, 1, 0]]);
    for (const w of wings) expect(w.cy > tower.cy && front(w) < back(tower) + w.len).toBe(true); // 艦橋の両舷（後ろ寄り）
    expect([ofType(parts, 'funnel').length, ofType(parts, 'stack').length]).toEqual([3, 0]);
    expect(ofType(parts, 'tubes').map((p) => [Math.sign(p.cx - B / 2), p.n])).toEqual([[1, 4], [-1, 4]]);
    const ha = haOf(parts);
    expect(ha.map((p) => [p.cx === B / 2, p.dir, p.cy > g[2]!.cy])).toEqual([[true, -1, true]]);
    expect([ofType(parts, 'catapult').length, ofType(parts, 'plane').length, ofType(parts, 'deck').length]).toEqual([0, 0, 0]);
    expect(SHIP_ART_LAYOUTS.nagara.forecastle).toEqual([0.27, 'notch']); // 前の発射管の跡の切れ込み
  });
  it('v0.10.4 S2c 水上機母艦 日進（1942 年の竣工時）: 連装の 14 cm 3 基はみな艦橋より前（前向き。3 番は背負い式）・煙突なし（ディーゼル）・高角砲と発射管と砲郭なし・中央のガントリー（艦橋の後ろ）と 4 本のクレーン・後部の航空機の甲板に水上機 3 機・艦尾の両舷のカタパルト 2', () => {
    const { L, B, parts } = planOf('nisshin');
    const g = turrets(parts, B);
    expect(g.map((p) => [p.style, p.dir, p.lift])).toEqual([['twin', 1, 0], ['twin', 1, 0], ['twin', 1, 1]]);
    const [tower, gantry] = [towerOf(parts, 'nisshin'), towerOf(parts, 'nisshinGantry')];
    expect(back(g[2]!)).toBeLessThan(front(tower));
    expect(back(tower)).toBeLessThan(front(gantry));
    expect([ofType(parts, 'funnel').length, ofType(parts, 'stack').length, haOf(parts).length, ofType(parts, 'tubes').length, ofType(parts, 'casemate').length]).toEqual([0, 0, 0, 0, 0]);
    const cranes = ofType(parts, 'crane');
    expect(cranes).toHaveLength(4);
    for (const c of cranes) expect(Math.abs(c.cy - gantry.cy)).toBeLessThan(gantry.len); // ガントリーの四隅（瑞穂からの類推＝設計の既定）
    const [deck] = ofType(parts, 'deck');
    expect(front(deck!)).toBeGreaterThan(back(gantry));
    expect(ofType(parts, 'plane').filter((p) => p.cy > front(deck!) && p.cy < back(deck!))).toHaveLength(3);
    const cats = ofType(parts, 'catapult');
    expect(cats.map((p) => Math.sign(p.cx - B / 2)).sort()).toEqual([-1, 1]);
    for (const c of cats) expect(c.cy).toBeGreaterThan(back(deck!));
    expect(ofType(parts, 'plane').filter((p) => p.cy > back(deck!))).toHaveLength(0); // カタパルトに機は載せない（艦尾の細りで翼が船体の外へ出る）
    expect(L / B).toBeGreaterThan(9); // 192.5 × 19.7 m
  });
  it.each(RAID_SHIPS.map(([k]) => k))('%s: 背負い式＝砲塔どうしは重ならず、砲身が別の砲塔に掛かるのは高い砲塔が後で描かれる時だけ。塔・煙突・マスト・クレーンは砲塔の後', (kind) => {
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
    const want: Record<string, number[][]> = { kongo: [[1, 0]], yamato: [[1, 0], [2, 1], [3, 4]], myoko: [[1, 0], [3, 4]], nagara: [[1, 0]], nisshin: [] }; // 日進（S2c）は最上と同じ間（0.075）で、14 cm の砲塔と砲身が最上より短いので、砲身は前の砲塔に掛からない
    expect(over).toEqual(want[kind]);
    const last = Math.max(...g.map((p) => parts.indexOf(p)));
    for (const p of parts) if (p.t === 'pagoda' || p.t === 'stack' || p.t === 'funnel' || p.t === 'mast' || p.t === 'crane') expect(parts.indexOf(p), p.t).toBeGreaterThan(last);
  });
  it.each(RAID_SHIPS.map(([k]) => k))('%s: 塔の段はどれも部品の箱の内・2 単位以上・最上段がいちばん小さい', (kind) => {
    const { parts } = planOf(kind);
    for (const p of ofType(parts, 'pagoda')) {
      const areas: number[] = [];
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
  });
  it('平面形（v0.10.4 IP1。ユーザーの実機の感想「艦のフォルムが大和型、金剛型、扶桑型ともにデフォルメしすぎて見分けにくい」）: 扶桑型と金剛型は甲板の縁が改装前の船幅（張り出しの帯が中央部の外）・大和型は甲板の縁＝外の輪郭。艦首の太さは大和型＞扶桑型＞金剛型・艦尾の端の幅も同じ順', () => {
    const L_ = SHIP_ART_LAYOUTS;
    const half = (h: readonly (readonly [number, number])[], f: number): number => hullHalfWidthAt(h, f, 2);
    expect(L_.yamato.deckEdge).toBeUndefined();
    for (const [k, share] of [['fuso', 28.65 / 33.1], ['kongo', 28.04 / 31.02]] as const) {
      const deck = L_[k].deckEdge!;
      expect(half(deck, 0.5)).toBeCloseTo(share, 2); // 改装前の船幅（張り出しを含む船幅＝当たりの幅の 87%・90%）
      expect(half(L_[k].hull, 0.5)).toBe(1);
      for (let f = 0; f <= 1 + 1e-9; f += 0.01) expect(half(deck, f), `${k} ${f.toFixed(2)}`).toBeLessThanOrEqual(half(L_[k].hull, f) + 1e-9);
      for (const f of [0.05, 0.15, 0.9, 0.97]) expect(half(deck, f), `${k} ${f}`).toBeCloseTo(half(L_[k].hull, f), 9); // 艦首と艦尾は張り出しが無い
      const plan = capitalPlan(k, ...(Object.values(dims(k === 'fuso' ? 'ijn_battleship_fuso' : 'ijn_battleship_kongo')) as [number, number]));
      expect(plan.deckEdge).toBe(L_[k].deckEdge);
    }
    for (const f of [0.05, 0.1, 0.15]) {
      expect(half(L_.yamato.hull, f), `${f}`).toBeGreaterThan(half(L_.fuso.hull, f) * 1.2);
      expect(half(L_.fuso.hull, f), `${f}`).toBeGreaterThan(half(L_.kongo.hull, f) * 1.15);
    }
    expect(half(L_.yamato.hull, 1) > half(L_.fuso.hull, 1) && half(L_.fuso.hull, 1) > half(L_.kongo.hull, 1)).toBe(true);
    // 甲板の縁の上の縦横比（上から見た細さ）: 金剛型 ＞ 扶桑型 ＞ 大和型（S0 の絵は張り出しを含む船幅で甲板を描き、扶桑型が大和型より太く見えた）
    const slender = (k: 'fuso' | 'kongo' | 'yamato', id: string): number => { const { L, B } = dims(id); return L / (B * half(L_[k].deckEdge ?? L_[k].hull, 0.5)); };
    expect(slender('kongo', 'ijn_battleship_kongo')).toBeGreaterThan(slender('fuso', 'ijn_battleship_fuso'));
    expect(slender('fuso', 'ijn_battleship_fuso')).toBeGreaterThan(slender('yamato', 'ijn_battleship_yamato') * 1.08);
  });
  it('平面形（v0.10.4 IP2。ユーザーの要望「重巡（最上・妙高型）と軽巡も同じく実艦に近づけてください」）: 最上と妙高型は甲板の縁が張り出しの無い頃の船幅（張り出しの帯が中央部の外）・長良型は張り出しが無い。艦尾の端は最上が幅広く（新しい重巡）、妙高型と長良型は細い。上から見た細さは巡洋艦が戦艦より細い', () => {
    const L_ = SHIP_ART_LAYOUTS;
    const half = (h: readonly (readonly [number, number])[], f: number): number => hullHalfWidthAt(h, f, 2);
    expect(L_.nagara.deckEdge).toBeUndefined();
    for (const [k, id, share] of [['mogami', 'ijn_cruiser_mogami', 18.0 / 20.2], ['myoko', 'ijn_cruiser_myoko', 19.0 / 20.73]] as const) {
      const deck = L_[k].deckEdge!;
      expect(half(deck, 0.5)).toBeCloseTo(share, 2); // 最上は竣工時の 18.0 m（張り出しを含む 20.2 m）・妙高型は竣工時の 19.0 m（20.73 m）
      expect(half(L_[k].hull, 0.5)).toBe(1);
      for (let f = 0; f <= 1 + 1e-9; f += 0.01) expect(half(deck, f), `${k} ${f.toFixed(2)}`).toBeLessThanOrEqual(half(L_[k].hull, f) + 1e-9);
      for (const f of [0.05, 0.15, 0.9, 0.97]) expect(half(deck, f), `${k} ${f}`).toBeCloseTo(half(L_[k].hull, f), 9); // 艦首と艦尾は張り出しが無い
      const { L, B } = dims(id);
      expect(capitalPlan(k, L, B).deckEdge).toBe(deck);
    }
    // 艦尾の端の幅: 最上（ONI の 1943 年の識別の資料「幅の広い艦尾は近年の日本の重巡の特徴」・後部の飛行甲板）は妙高型と長良型の 2 倍より広い
    expect(half(L_.mogami.hull, 1)).toBeGreaterThan(2 * Math.max(half(L_.myoko.hull, 1), half(L_.nagara.hull, 1)));
    // 艦首は細い: 長さの 0.1 で船幅の半分ほど（S1 の箱型は 0.66〜0.75）
    for (const k of ['mogami', 'myoko', 'nagara'] as const) expect(half(L_[k].hull, 0.1), k).toBeLessThan(0.55);
    // 上から見た細さ（甲板の縁の上の縦横比）: 巡洋艦は 10 より細く、戦艦（いちばん細い金剛型 7.9）より 1.3 倍以上細い
    const slender = (k: 'kongo' | 'mogami' | 'myoko' | 'nagara', id: string): number => { const { L, B } = dims(id); return L / (B * half(L_[k].deckEdge ?? L_[k].hull, 0.5)); };
    for (const [k, id] of [['mogami', 'ijn_cruiser_mogami'], ['myoko', 'ijn_cruiser_myoko'], ['nagara', 'ijn_cruiser_nagara']] as const) {
      expect(slender(k, id), k).toBeGreaterThan(10);
      expect(slender(k, id), k).toBeGreaterThan(1.3 * slender('kongo', 'ijn_battleship_kongo'));
    }
  });
  it('艦首の先の丸み（v0.10.4 IP3。ユーザーの実機の感想「艦首って流石にそこまで尖ってないよね？若干丸みを帯びてる…金剛型と扶桑は尖ってるように見える…最上型は微妙」）: 長さの 0.5% と 2% の半幅の比（直線の V なら 0.25）は大和型と妙高型が丸い（0.36 より上）・最上は間（0.28〜0.34）・金剛型・扶桑型・長良型は尖った V（0.27 より下）', () => {
    const L_ = SHIP_ART_LAYOUTS;
    const half = (h: readonly (readonly [number, number])[], f: number): number => hullHalfWidthAt(h, f, 2);
    const round = (k: 'yamato' | 'myoko' | 'mogami' | 'kongo' | 'fuso' | 'nagara'): number => half(L_[k].hull, 0.005) / half(L_[k].hull, 0.02);
    for (const k of ['kongo', 'fuso', 'nagara'] as const) expect(round(k), k).toBeLessThan(0.27);
    expect(round('mogami')).toBeGreaterThan(0.28);
    expect(round('mogami')).toBeLessThan(0.34);
    for (const k of ['yamato', 'myoko'] as const) expect(round(k), k).toBeGreaterThan(0.36);
    // 丸めた艦首は先の近く（長さの 2% まで）に点を細かく取る（輪郭は点を直線でつなぐので、点が粗いと丸みが V に見える）
    for (const k of ['yamato', 'myoko', 'mogami'] as const) expect(L_[k].hull.filter(([f]) => f > 0 && f <= 0.02).length, k).toBeGreaterThanOrEqual(6);
  });
  it('大きさでも見分く（記録の寸法）: 大和型は扶桑型より 1.2 倍長く・幅広い、金剛型は扶桑型より長く細い、妙高型は最上とほぼ同じ長さ、長良型は陽炎型の 1.37 倍の長さ', () => {
    const [Y, K, F, M, Mo, N, D] = ['ijn_battleship_yamato', 'ijn_battleship_kongo', 'ijn_battleship_fuso', 'ijn_cruiser_myoko', 'ijn_cruiser_mogami', 'ijn_cruiser_nagara', 'ijn_destroyer'].map(dims) as { L: number; B: number }[];
    expect(Y!.L / F!.L).toBeGreaterThan(1.2);
    expect(Y!.B).toBeGreaterThan(F!.B);
    expect(K!.L > F!.L && K!.B < F!.B).toBe(true);
    expect(Math.abs(M!.L / Mo!.L - 1)).toBeLessThan(0.02);
    expect(N!.L / D!.L).toBeGreaterThan(1.37);
  });
});
