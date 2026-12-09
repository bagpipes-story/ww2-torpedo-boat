// v0.10.4 S1（殴り込みの新しい艦の絵。S0 は扶桑型・最上・駆逐艦の絵で代用）: 戦艦 金剛型・大和型、重巡 妙高型、軽巡 長良型の絵（新しい形 'kongo'・'yamato'・'myoko'・'nagara'。
// 細部は config/raid-capital-art-config、骨組みは ship-art-config の SHIP_ART_LAYOUTS、描き方は 13 任務の扶桑型・最上と同じ assets/capital-*）。ここは:
// - 13 任務の艦の絵は 1 本の線も変わらない: 描く呼び出し（塗り・線・道・グラデーションの止めと値の全部）の指紋が v0.10.4 S0 と同じ（扶桑型・最上・駆逐艦 4 形・輸送船の形）。
// - 絵の鍵と寸法: 殴り込みの戦闘の始め（assets/raid-ship-art の ensureRaidTextures）に、面の艦の記録から新しい鍵を 1 回ずつ（記録 × sprite_scale × 密度 2＝当たりと同じ大きさ）。
//   Boot は作らない（generateColumnTextures は今の 2 枚だけ）。
// - 見分けの鍵（1944 年の並び）・背負い式の決まり・source の pin。置き方の決まり（船体の内・≥ 2 単位・単系統の色）は tests/destroyer-art、砲座は tests/gun-mounts、R22 の輪郭は tests/ship-art。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hullTexSize } from '../src/assets/art-dims';
import { capitalPlan, isCapitalKind } from '../src/assets/capital-plan';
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
const RAID_SHIPS = [['kongo', 'ijn_battleship_kongo'], ['yamato', 'ijn_battleship_yamato'], ['myoko', 'ijn_cruiser_myoko'], ['nagara', 'ijn_cruiser_nagara']] as const;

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
  // 指紋は v0.10.4 S0（d78e444）の描き方で取った値。新しい形のために描き方を広げても（三連装の砲身・台なしの煙突・塔の段の表の読み口）、今の形の呼び出しは同じ
  it.each([
    ['kagero', 'ijn_destroyer', PALETTE_ENEMY.deck, 1062, '4e629f1c115f2315'],
    ['fletcher', 'us_destroyer', PALETTE_ENEMY.deck, 1086, 'dc196cadfb390d4f'],
    ['mutsuki', 'ijn_destroyer_mutsuki_enemy', PALETTE_ENEMY.deck, 908, '5b682d2369b6d52f'],
    ['mutsuki', 'ijn_destroyer_mutsuki_enemy', PALETTE_ALLY.deck, 908, '2770b598f37421ba'],
    ['subchaser', 'ijn_subchaser', PALETTE_ENEMY.deck, 566, '87166efcafecbec0'],
    ['fuso', 'ijn_battleship_fuso', PALETTE_ENEMY.deck, 5188, 'ddc124b65b576c49'],
    ['mogami', 'ijn_cruiser_mogami', PALETTE_ENEMY.deck, 3816, 'abc61e7e2a20f054'],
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
  it('13 任務の細部の表は扶桑型・最上だけのまま（殴り込みの 4 艦は raid-capital-art-config）', () => {
    expect(Object.keys(CAPITAL_DETAILS).sort()).toEqual(['fuso', 'mogami']);
    expect(Object.keys(RAID_CAPITAL_ART).sort()).toEqual(['kongo', 'myoko', 'nagara', 'yamato']);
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
  it('10 面（大和型・金剛型 2・妙高型 2・長良型・駆逐艦 4）: 新しい鍵を 1 回ずつ（同じ形の 2 隻は 1 枚）。画素は hullTexSize(記録 × sprite_scale) × 密度 2', () => {
    const made: { key: string; w: number; h: number; scale: number[]; calls: number }[] = [];
    expect(ensureRaidTextures(fakeScene(made, BOOT_KEYS), gameData, raidSetup(10))).toBe(4);
    expect(made.map((m) => m.key)).toEqual(['tex-battleship-yamato', 'tex-battleship-kongo', 'tex-cruiser-myoko', 'tex-cruiser-nagara']);
    const ids: Record<string, string> = { 'tex-battleship-yamato': 'ijn_battleship_yamato', 'tex-battleship-kongo': 'ijn_battleship_kongo', 'tex-cruiser-myoko': 'ijn_cruiser_myoko', 'tex-cruiser-nagara': 'ijn_cruiser_nagara' };
    for (const m of made) {
      const S = artTexDensity(m.key);
      const k = m.scale[0]! / S; // node の RENDER_SCALE（window なし）
      const { L, B } = dims(ids[m.key]!);
      const t = hullTexSize(L, B, k);
      expect(S, m.key).toBe(2);
      expect([m.w, m.h], m.key).toEqual([t.w * S, t.h * S]);
      expect(m.calls, m.key).toBeGreaterThan(1000); // 細部まで描いた（戦艦・巡洋艦の描き方）
    }
    expect([dims('ijn_battleship_yamato'), dims('ijn_battleship_kongo'), dims('ijn_cruiser_myoko'), dims('ijn_cruiser_nagara')]).toEqual([
      { L: 526, B: 77.8 }, { L: 444, B: 62 }, { L: 407.6, B: 41.4 }, { L: 324.2, B: 28.4 },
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
    for (const k of ['kongo', 'yamato', 'myoko', 'nagara']) expect(boot).not.toContain(k);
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

/** 中心線の砲（主砲塔・大和型の副砲塔・長良型の艦尾の高角砲） */
export const centerGuns = (parts: readonly DestroyerPart[], B: number): Extract<DestroyerPart, { t: 'gun' }>[] =>
  parts.filter((p): p is Extract<DestroyerPart, { t: 'gun' }> => p.t === 'gun' && Math.abs(p.cx - B / 2) < 1e-9);
