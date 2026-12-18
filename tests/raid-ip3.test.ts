// 殴り込みモード（v0.10.1 IP3）: 扶桑型・最上の主砲の着弾の絵。ユーザーの要望（2026-12-06）「戦艦の主砲の水柱はもっと大きく差別化してください。」
// 外れ弾は魚雷の命中と同じ高い水柱（systems/torpedo-column-fx）を砲ごとの大きさで・直撃は爆発の大きい版を砲ごとの大きさで（config/raid-art-config の RAID_MAIN_SHELL_ART）。
// - 表: 記録の主砲（enemies.json の ship_guns）の id はみな表にある・35.6 cm ＞ 20.3 cm・魚雷の命中の柱より小さい・任務の外れの水柱より十分大きく長い・枠は倍速でも足りる。
// - 口: 主砲の着弾は撃った艦の主砲の id を絵へ（core/raid-enemy の RaidShipEvents → systems/raid-fx-bridge）。副砲の組は今の小さい水柱。
// - 柱: size は柱の長さだけに掛かる（α と時刻は同じ）・枠の数は作る時に選べる・任務の既定（枠 3・水滴 28）は今のまま。
// - 世界: 絵の口が有っても無くても同じ夜（口は読むだけ）。
// ui-config と systems/torpedo-column-fx は game-config（window を読む）を import するので、tests/capital-art と同じく計算したパスで読む（tsconfig.node.json の型検査が DOM の型を辿らない）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXPLOSION_RING_RADIUS_UNITS } from '../src/assets/art-dims';
import { COLUMN_BLOB_R_TOP_M, COLUMN_FALL_END_S, COLUMN_HEIGHT_M, COLUMN_MISTS, COLUMN_PARTS, COLUMN_RAIN_POOL, COLUMN_SKIRTS, COLUMN_BLOBS, COLUMN_SLOTS, COLUMN_SLOT_S } from '../src/config/column-art-config';
import { TIME_BOOST_FACTOR } from '../src/config/control-toggle-config';
import { gameData, getEnemyShipGuns } from '../src/config/game-data';
import { RAID_MAIN_COLUMN_SLOTS, RAID_MAIN_SHELL_ART, RAID_MAIN_SHELL_ART_FALLBACK } from '../src/config/raid-art-config';
import { createRaidEventLog } from '../src/core/raid-events';
import { RAID_END_NONE, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge, type RaidFxOut } from '../src/systems/raid-fx-bridge';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, RAID_SETUP, raidSetup, raidWorld } from './raid-kit';

const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\/[^\n]*/g, '');

const { SPLASH_LIFETIME_S, SPLASH_SCALE_MISS } = (await import(/* @vite-ignore */ ['..', 'src', 'config', 'ui-config'].join('/'))) as { SPLASH_LIFETIME_S: number; SPLASH_SCALE_MISS: number };
/** systems/torpedo-column-fx の TorpedoColumnFx（使う口だけの形） */
interface ColumnFx {
  play(x: number, y: number, size?: number): void;
  update(realDt: number): void;
}
type ColumnFxCtor = new (scene: unknown, slots?: number) => ColumnFx;
const { TorpedoColumnFx } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'torpedo-column-fx'].join('/'))) as { TorpedoColumnFx: ColumnFxCtor };

/** 記録の主砲（ship_guns を持つ艦の砲） */
function shipGuns(): { enemyId: string; id: string; intervalS: number }[] {
  const out: { enemyId: string; id: string; intervalS: number }[] = [];
  for (const e of gameData.enemies.enemies) {
    for (const g of getEnemyShipGuns(gameData, e.id)) out.push({ enemyId: e.id, id: g.id, intervalS: 60 / (g.roundsPerMinPerGun * g.count) });
  }
  return out;
}

describe('主砲の着弾の絵の表（config/raid-art-config）', () => {
  it('記録の主砲の id はみな表にある（扶桑型と金剛型 main_356mm・最上と妙高型 main_203mm・大和型 main_460mm〔v0.10.4 S0〕）・表に無い id は小さい方', () => {
    const guns = shipGuns();
    expect([...new Set(guns.map((g) => g.id))].sort()).toEqual(['main_203mm', 'main_356mm', 'main_460mm']);
    for (const g of guns) expect(RAID_MAIN_SHELL_ART[g.id], g.id).toBeDefined();
    expect(RAID_MAIN_SHELL_ART_FALLBACK).toEqual(RAID_MAIN_SHELL_ART['main_203mm']);
  });
  it('46 cm ＞ 35.6 cm ＞ 20.3 cm（水柱も直撃も）・魚雷の命中の柱（190 m）より小さい', () => {
    const huge = RAID_MAIN_SHELL_ART['main_460mm']!;
    const big = RAID_MAIN_SHELL_ART['main_356mm']!;
    const mid = RAID_MAIN_SHELL_ART['main_203mm']!;
    expect(huge.column).toBeGreaterThan(big.column);
    expect(huge.blast).toBeGreaterThan(big.blast);
    expect(big.column).toBeGreaterThan(mid.column);
    expect(big.blast).toBeGreaterThan(mid.blast);
    for (const a of [huge, big, mid]) {
      expect(a.column).toBeLessThan(1);
      expect(a.blast).toBeLessThan(1);
      expect(a.column).toBeGreaterThan(0);
      expect(a.blast).toBeGreaterThan(0);
    }
  });
  it('差別化: 任務の外れの水柱（半径 18 m・0.7 秒）より 35.6 cm は頂の塊の半径で 3 倍以上・高さ 100 m 以上、20.3 cm も 2 倍以上・柱は 4 倍以上長く残る', () => {
    const splashR = SPLASH_SCALE_MISS * EXPLOSION_RING_RADIUS_UNITS;
    expect(splashR).toBeCloseTo(18, 6);
    const big = RAID_MAIN_SHELL_ART['main_356mm']!.column;
    const mid = RAID_MAIN_SHELL_ART['main_203mm']!.column;
    expect(COLUMN_BLOB_R_TOP_M * big).toBeGreaterThanOrEqual(3 * splashR);
    expect(COLUMN_HEIGHT_M * big).toBeGreaterThanOrEqual(100);
    expect(COLUMN_BLOB_R_TOP_M * mid).toBeGreaterThanOrEqual(2 * splashR);
    expect(COLUMN_FALL_END_S).toBeGreaterThanOrEqual(4 * SPLASH_LIFETIME_S);
  });
  it('枠は倍速でも足りる: 面の主砲を持つ艦のみなの発の間（実秒 ÷ 倍速）で 1 本の柱（霧まで）の間に立つ数 ≤ 枠（1〜5 面は旗艦 1 隻・v0.10.4 S0 の 6〜10 面は 2〜5 隻）', () => {
    const count: number[] = [];
    let worst = 0;
    for (let stage = 1; stage <= RAID_RULES.stages.length; stage++) {
      const kits = raidSetup(stage).stage.kits;
      expect(kits[0]!.mainGunnery, `${stage} 面の旗艦`).not.toBeNull();
      count.push(kits.filter((k) => k.mainGunnery !== null).length);
      let perMin = 0;
      for (const k of kits) for (const g of k.mainGunnery?.guns ?? []) perMin += g.roundsPerMinPerGun * g.count;
      worst = Math.max(worst, Math.ceil(COLUMN_SLOT_S / (60 / perMin / TIME_BOOST_FACTOR)));
    }
    expect(count).toEqual([1, 1, 1, 1, 1, 2, 3, 2, 4, 5]);
    expect(worst).toBe(17); // 10 面: 大和型 13.5・金剛型 12 × 2・妙高型 20 × 2＝1 分に 77.5 発
    expect(worst).toBeLessThanOrEqual(RAID_MAIN_COLUMN_SLOTS);
  });
});

describe('主砲の着弾の口（core/raid-enemy → systems/raid-fx-bridge）', () => {
  function bridge(stage: number): { fx: RaidFxBridge; calls: string[] } {
    const calls: string[] = [];
    const out: RaidFxOut = {
      muzzle: () => {}, splash: (_x, _y, hit) => void calls.push(`splash${hit ? '-hit' : ''}`), torpedoHit: () => {}, unitSunk: () => {}, shotDown: () => {},
      bigMuzzle: () => {}, bigSplash: (_x, _y, hit, gunId) => void calls.push(`big${hit ? '-hit' : ''}:${gunId}`),
    };
    const fx = new RaidFxBridge(createRaidEventLog(16), 4);
    fx.w = raidWorld(4, 2, 'auto', 1, raidSetup(stage));
    fx.out = out;
    return { fx, calls };
  }
  it('1 面の旗艦（扶桑型）の主砲は main_356mm・3 面の旗艦（最上）は main_203mm・主砲の無い護衛は空の id（絵は小さい方）・副砲の組は今の水柱', () => {
    const a = bridge(1);
    a.fx.onGroupImpact(0, 2, 0, 10, 10, false);
    a.fx.onGroupImpact(0, 2, 0, 10, 10, true);
    a.fx.onGroupImpact(1, 2, 0, 10, 10, false);
    a.fx.onGroupImpact(0, 1, 0, 10, 10, false);
    a.fx.onGroupImpact(1, 1, 0, 10, 10, true);
    expect(a.calls).toEqual(['big:main_356mm', 'big-hit:main_356mm', 'big:', 'splash', 'splash-hit']);
    const b = bridge(3);
    b.fx.onGroupImpact(0, 2, 0, 10, 10, false);
    expect(b.calls).toEqual(['big:main_203mm']);
  });
  it('本物の夜: 主砲の着弾はみな旗艦の主砲の id で来る（1 面・全戦力・自動。ほかの組は普段の口）', () => {
    let main = 0;
    let other = 0;
    const ids = new Set<string>();
    const out: RaidFxOut = {
      muzzle: () => {}, splash: () => void other++, torpedoHit: () => {}, unitSunk: () => {}, shotDown: () => {},
      bigMuzzle: () => {}, bigSplash: (_x, _y, _hit, gunId) => {
        main++;
        ids.add(gunId);
      },
    };
    for (let seed = 1; seed <= 3; seed++) {
      const fx = new RaidFxBridge(createRaidEventLog(64), 4);
      const w = createRaidWorld(RAID_SETUP, raidForceOf(4, 2, 'auto'), seed, fx);
      fx.w = w;
      fx.out = out;
      for (let i = 0; i < 40_000 && stepRaidWorld(w) === RAID_END_NONE; i++);
    }
    expect(main).toBeGreaterThan(0);
    expect(other).toBeGreaterThan(0);
    expect([...ids]).toEqual(['main_356mm']);
  }, 60_000);
});

/** 偽の Image（位置・大きさ・α・見えるかだけを持つ） */
class FakeImg {
  x = 0;
  y = 0;
  sx = 1;
  sy = 1;
  a = 1;
  visible = false;
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setScale(sx: number, sy?: number): this {
    this.sx = sx;
    this.sy = sy ?? sx;
    return this;
  }
  setAlpha(a: number): this {
    this.a = a;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setTint(): this {
    return this;
  }
  setDepth(): this {
    return this;
  }
  destroy(): void {}
}

function columnFx(slots?: number): { fx: ColumnFx; imgs: FakeImg[] } {
  const imgs: FakeImg[] = [];
  const scene = { add: { image: () => { const im = new FakeImg(); imgs.push(im); return im; } } };
  return { fx: slots === undefined ? new TorpedoColumnFx(scene) : new TorpedoColumnFx(scene, slots), imgs };
}

/** 枠 0 の物の並び（作る順: 根元の飛沫・柱の塊・飛沫の輪・泡の輪・霧） */
const SKIRT0 = 0;
const BLOB0 = COLUMN_SKIRTS;
const SPRAY0 = COLUMN_SKIRTS + COLUMN_BLOBS;
const FOAM0 = SPRAY0 + 1;
const MIST0 = FOAM0 + 1;

describe('水柱の大きさの倍（systems/torpedo-column-fx）', () => {
  it('作る数: 任務の既定は枠 3 × 13 ＋ 水滴 28 ＝ 67（今のまま）・殴り込みの主砲は枠 6 × 13 ＋ 28', () => {
    expect(columnFx().imgs.length).toBe(COLUMN_SLOTS * COLUMN_PARTS + COLUMN_RAIN_POOL);
    expect(columnFx().imgs.length).toBe(67);
    expect(columnFx(RAID_MAIN_COLUMN_SLOTS).imgs.length).toBe(RAID_MAIN_COLUMN_SLOTS * COLUMN_PARTS + COLUMN_RAIN_POOL);
    expect(COLUMN_PARTS).toBe(COLUMN_SKIRTS + COLUMN_BLOBS + 2 + COLUMN_MISTS);
  });
  it('size は柱の長さ（塊の上へのずらしと半径・根元の飛沫のずらしと半径・輪の半径・霧の半径）だけに掛かる。α と見える間は同じ', () => {
    const s = 0.6;
    const A = columnFx();
    const B = columnFx();
    const X = 1000;
    const Y = 2000;
    A.fx.play(X, Y);
    B.fx.play(X, Y, s);
    let checked = 0;
    for (let f = 0; f < 420; f++) {
      A.fx.update(1 / 60);
      B.fx.update(1 / 60);
      for (let k = 0; k < MIST0 + COLUMN_MISTS; k++) {
        const a = A.imgs[k]!;
        const b = B.imgs[k]!;
        expect(b.visible).toBe(a.visible);
        if (!a.visible) continue;
        expect(b.a).toBeCloseTo(a.a, 6);
        expect(b.sx).toBeCloseTo(a.sx * s, 5);
        expect(b.sy).toBeCloseTo(a.sy * s, 5);
        if (k >= BLOB0 && k < SPRAY0) {
          expect(b.y - Y).toBeCloseTo((a.y - Y) * s, 3);
          expect(b.x).toBe(X);
        } else if (k < BLOB0) {
          expect(b.x - X).toBeCloseTo((a.x - X) * s, 3);
          expect(b.y).toBe(Y);
        } else if (k === SPRAY0 || k === FOAM0) expect([b.x, b.y]).toEqual([X, Y]);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(2000);
    void SKIRT0;
  });
  it('size を渡さない play と size 1 は同じ（任務の魚雷の命中）', () => {
    const A = columnFx();
    const B = columnFx();
    A.fx.play(300, 400);
    B.fx.play(300, 400, 1);
    for (let f = 0; f < 420; f++) {
      A.fx.update(1 / 60);
      B.fx.update(1 / 60);
      if (f % 7 === 0) expect(B.imgs).toEqual(A.imgs);
    }
    expect(B.imgs).toEqual(A.imgs);
  });
  it('枠が尽きれば一番古い枠を使い直す（枠 18〔v0.10.4 S0。前は 6〕に 19 本: 1 本目の柱は消え、ほかの 18 本が立っている）', () => {
    const C = columnFx(RAID_MAIN_COLUMN_SLOTS);
    for (let k = 0; k <= RAID_MAIN_COLUMN_SLOTS; k++) C.fx.play(k * 1000, 0, 0.6);
    C.fx.update(0.3);
    const xs = new Set<number>();
    for (let i = 0; i < RAID_MAIN_COLUMN_SLOTS; i++) {
      const blob = C.imgs[i * COLUMN_PARTS + BLOB0]!;
      expect(blob.visible).toBe(true);
      xs.add(blob.x);
    }
    expect([...xs].sort((p, q) => p - q)).toEqual(Array.from({ length: RAID_MAIN_COLUMN_SLOTS }, (_, i) => (i + 1) * 1000));
  });
});

describe('絵の層の作り（systems/raid-art）', () => {
  it('外れは主砲の柱を砲の大きさで・直撃は爆発の大きい版を砲の大きさで・柱は作る時だけ確保して毎フレーム進め、破棄で消す', () => {
    const s = code('src/systems/raid-art.ts');
    expect(s).toContain('this.mainColumns = new TorpedoColumnFx(scene, RAID_MAIN_COLUMN_SLOTS);');
    expect(s).toContain('const art = RAID_MAIN_SHELL_ART[gunId] ?? RAID_MAIN_SHELL_ART_FALLBACK;');
    expect(s).toContain('this.explosions.play(x, y, false, false, art.blast);');
    expect(s).toContain('this.mainColumns.play(x, y, art.column);');
    expect(s).toContain('this.mainColumns.update(realDt);');
    expect(s).toContain('this.mainColumns.destroy();');
    const ctor = s.slice(s.indexOf('  constructor('), s.indexOf('  muzzle('));
    // v0.13.1 IP3: 2 つ目はブラックキャットの爆弾の外れの白い水柱（水上機母艦のいる夜だけ）
    expect(s).toContain('this.bombColumns = cats !== null ? new TorpedoColumnFx(scene, Math.max(1, Math.min(RAID_BOMB_COLUMN_SLOTS_MAX, raidCatBombsWithin(');
    expect(ctor.split('new TorpedoColumnFx(').length - 1).toBe(2);
    expect(s.split('new TorpedoColumnFx(').length - 1).toBe(2);
  });
  it('splash-pool は IP2 の前（大きさの倍の引数なし）に戻した', () => {
    expect(code('src/systems/splash-pool.ts')).toContain('splash(x: number, y: number, hit: boolean): void {');
  });
});

describe('世界は絵の口に依らない（読むだけ）', () => {
  it('1 面・全戦力・自動の 2 夜: 口が無い夜と、主砲の id を読む口がある夜は同じ', () => {
    const snap = (w: RaidWorld): string =>
      JSON.stringify([
        w.end, w.nowS, w.enemyTorpedoesFired, w.allyTorpedoHits,
        w.ships.map((s) => [s.state.x, s.state.y, s.hitsTaken, s.sinking]),
        w.allies.map((a) => [a.state.x, a.state.y, a.hp, a.afloat, a.gone]),
        w.boats.map((b) => [b.state.x, b.state.y, b.afloat, b.gone]),
      ]);
    for (const seed of [2, 5]) {
      const bare = createRaidWorld(RAID_SETUP, raidForceOf(4, 2, 'auto'), seed);
      const fx = new RaidFxBridge(createRaidEventLog(64), 4);
      const out: RaidFxOut = { muzzle: () => {}, splash: () => {}, torpedoHit: () => {}, unitSunk: () => {}, shotDown: () => {}, bigMuzzle: () => {}, bigSplash: () => {} };
      const seen = createRaidWorld(RAID_SETUP, raidForceOf(4, 2, 'auto'), seed, fx);
      fx.w = seen;
      fx.out = out;
      for (let i = 0; i < 40_000; i++) {
        const e1 = stepRaidWorld(bare);
        const e2 = stepRaidWorld(seen);
        expect(e2).toBe(e1);
        if (e1 !== RAID_END_NONE) break;
      }
      expect(snap(seen)).toBe(snap(bare));
    }
  }, 60_000);
});
