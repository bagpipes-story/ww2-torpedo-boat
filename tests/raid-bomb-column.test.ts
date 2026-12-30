// 殴り込みモード（v0.13.1 IP3）: ブラックキャットの爆弾の外れは白い水柱。ユーザーの言葉（2026-12-18）「ブラックキャットの爆撃が外れても水面で水柱ではなく爆発のグラフィックが
// 表示されているような気がします」＝前の外れは水柱のプールの命中の飛沫（橙で大きい＝爆発に見えた）。外れは魚雷の命中と同じ柱（systems/torpedo-column-fx）を RAID_CAT_BOMB_COLUMN の
// 大きさで的の艦の脇に、当たりは今までどおり艦の上で小さめの爆発（bombBurst）。絵だけ＝世界は同じ。敵の水上機（systems/raid-air-view）と 13 任務は変えない。
// systems/raid-cat-view は game-config（window を読む）を import するので、tests/raid-ip3 と同じく計算したパスで読む（tsconfig.node.json の型検査が DOM の型を辿らない）。
// v0.13.1 IP3 の見直し: 柱の枠は夜ごとに機の数から（搭載機数 Lv5 の 7 機 × 母艦 4 隻で前の 8 枠は見えている柱を使い直した）。上限と一番多い夜の数を結び、夜を回して使い直しが無いと確かめる。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { SPOUT_ART } from '../src/config/water-art-config';
import { TIME_BOOST_FACTOR } from '../src/config/control-toggle-config';
import { RAID_BOMB_BLAST_SIZE, RAID_BOMB_COLUMN_SLOTS_MAX, RAID_CAT_BOMB_COLUMN, RAID_MAIN_SHELL_ART } from '../src/config/raid-art-config';
import { getRaidRules } from '../src/config/raid-data';
import { applyRaidUpgrades } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { raidCatBombsWithin } from '../src/core/raid-blackcat';
import { createRaidEventLog } from '../src/core/raid-events';
import { RAID_TIER_AV, type RaidBlackCatRule } from '../src/core/raid-refit';
import { RAID_END_NONE, type RaidFx, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge, type RaidCatOut } from '../src/systems/raid-fx-bridge';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_SETUP, dist, raidRun } from './raid-kit';

const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\/[^\n]*/g, '');

/** systems/raid-cat-view の口（投下の見た目と音）を記録する */
interface Call {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}
class FakeCatArt {
  readonly calls: Call[] = [];
  bombColumn(x: number, y: number, size: number): void {
    this.calls.push({ kind: 'column', x, y, size });
  }
  bombBurst(x: number, y: number): void {
    this.calls.push({ kind: 'burst', x, y, size: RAID_BOMB_BLAST_SIZE });
  }
  splash(x: number, y: number): void {
    this.calls.push({ kind: 'splash', x, y, size: 0 });
  }
  flareSound(): void {}
  bombFallSound(): void {}
}
class FakeImg {
  visible = false;
  setPosition(): this {
    return this;
  }
  setScale(): this {
    return this;
  }
  setAlpha(): this {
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
  setAngle(): this {
    return this;
  }
  destroy(): void {}
}
type CatViewCtor = new (scene: unknown, w: unknown, art: FakeCatArt, spriteScale: number) => RaidCatOut & { update(): void; destroy(): void };
const { RaidCatView } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'raid-cat-view'].join('/'))) as { RaidCatView: CatViewCtor };
/** 絵は作らない（textures.exists が真＝ブラックキャットの絵を描かない）・Image は位置と見えるかだけの偽物 */
const fakeScene = { textures: { exists: () => true }, add: { image: () => new FakeImg() } };

describe('ブラックキャットの爆弾の外れの水柱（config/raid-art-config）', () => {
  it('柱の大きさは 0 より大きく 35.6 cm の主砲の柱（0.6）より小さい・枠の上限は 1 以上の整数', () => {
    expect(RAID_CAT_BOMB_COLUMN).toBeGreaterThan(0);
    expect(RAID_CAT_BOMB_COLUMN).toBeLessThan(RAID_MAIN_SHELL_ART['main_356mm']!.column);
    expect(RAID_MAIN_SHELL_ART['main_356mm']!.column).toBe(0.6);
    expect(Number.isInteger(RAID_BOMB_COLUMN_SLOTS_MAX)).toBe(true);
    expect(RAID_BOMB_COLUMN_SLOTS_MAX).toBeGreaterThanOrEqual(1);
  });
});

/** 柱が見えている間（崩れ終わるまでの実秒）を世界の秒に（倍速は 2 倍の世界の秒が同じ実秒に入る） */
const WINDOW_S = SPOUT_ART.column.foamS * TIME_BOOST_FACTOR;
/** systems/raid-art が作る枠の数（source の pin と同じ式） */
const slotsFor = (cats: number, bc: RaidBlackCatRule): number => Math.max(1, Math.min(RAID_BOMB_COLUMN_SLOTS_MAX, raidCatBombsWithin(cats, bc, WINDOW_S)));
/** 環の枠で、まだ見えている柱（前に同じ枠へ置いてから WINDOW_S の世界の秒の内）を使い直す回数 */
function cutoffs(times: readonly number[], slots: number): number {
  let n = 0;
  for (let i = slots; i < times.length; i++) if (times[i]! - times[i - slots]! < WINDOW_S) n++;
  return n;
}
/** 1 夜の外れの爆弾の着いた世界の秒（8 隊・母艦 tenders 隻） */
function missTimes(ups: readonly string[], stage: number, tenders: number, seed: number): { times: number[]; cats: number; bc: RaidBlackCatRule } {
  const setup = buildRaidSetup(applyRaidUpgrades(gameData, ups), stage);
  const times: number[] = [];
  const noop = (): void => {};
  const box: { w: RaidWorld | null } = { w: null };
  const fx: RaidFx = {
    onShellFire: noop, onShellImpact: noop, onTorpedoHit: noop, onShipSinking: noop, onUnitSunk: noop, onTorpedoLaunch: noop, onTorpedoShotDown: noop, onGroupFire: noop, onGroupImpact: noop,
    onEnemyTorpedoLaunch: noop, onAllyTorpedoed: noop, onCatBomb: (_c, _s, _b, hit) => void (hit ? 0 : times.push(box.w!.nowS)),
  };
  const docks = Array.from({ length: tenders }, (_, k) => k + 1);
  const w = (box.w = createRaidWorld(setup, raidForceOf(8, tenders, 'auto', docks, docks.map(() => RAID_TIER_AV)), seed, fx));
  raidRun(w, 600);
  return { times, cats: w.cats!.cats.length, bc: setup.blackCat };
}

describe('柱の枠は夜ごとに機の数から（見えている柱を使い直さない。v0.13.1 IP3 の見直し）', () => {
  it('上限は一番多い夜（搭載機数の一番上の機 × 水上機母艦 destroyers_max 隻）の数・改装していない母艦 1 隻は 4 枠（前の 8 より少ない）', () => {
    const allies = getRaidAllyCatalogue(gameData).allies;
    const most = Math.max(...allies.map((a) => (a.effect?.kind === 'ally_black_cats' ? a.effect.count : 0)));
    const tenders = getRaidRules(gameData).allies.destroyersMax;
    const top = getRaidRules(applyRaidUpgrades(gameData, ['raid_av_cats_5'])).allies.refits;
    expect([most, tenders, top.av.blackCats]).toEqual([7, 4, 7]);
    const bc = top.blackCat;
    // 1 機は柱が見えている間に 1 回しか落とさない（6.4 秒 ＜ 15 秒）＝一番多い夜はみなが同じ時に落とす 7 × 4 × 2 発
    expect(WINDOW_S).toBeLessThan(bc.harassGapS);
    expect(raidCatBombsWithin(most * tenders, bc, WINDOW_S)).toBe(most * tenders * bc.bombs);
    expect(RAID_BOMB_COLUMN_SLOTS_MAX).toBe(raidCatBombsWithin(most * tenders, bc, WINDOW_S)); // 上限は一番多い夜を切らない（大きすぎもしない）
    expect(slotsFor(most * tenders, bc)).toBe(56);
    const base = getRaidRules(gameData).allies.refits;
    expect([1, 2, 4].map((n) => slotsFor(n * base.av.blackCats, base.blackCat))).toEqual([4, 8, 16]);
    // 窓が harass_gap_s を超えれば 1 機が 2 回落とせる（上限の式は回数も数える）
    expect(raidCatBombsWithin(1, bc, bc.harassGapS + 0.1)).toBe(2 * bc.bombs);
    expect(raidCatBombsWithin(1, bc, bc.harassGapS)).toBe(bc.bombs);
  });
  it('搭載機数 Lv5 の母艦 4 隻（28 機）の夜: 倍速でも見えている柱を使い直さない（前の 8 枠は使い直した）。改装していない母艦 4 隻の夜も同じ', () => {
    let oldCuts = 0;
    let most = 0;
    for (const [stage, seed] of [[18, 4], [18, 5], [10, 5]] as const) {
      const n = missTimes(['raid_av_cats_5'], stage, 4, seed);
      expect(n.cats).toBe(28);
      const slots = slotsFor(n.cats, n.bc);
      expect(slots).toBe(RAID_BOMB_COLUMN_SLOTS_MAX);
      expect(cutoffs(n.times, slots), `${stage} ${seed}`).toBe(0);
      oldCuts += cutoffs(n.times, 8);
      for (let i = 0, j = 0; i < n.times.length; i++) {
        while (n.times[i]! - n.times[j]! >= WINDOW_S) j++;
        most = Math.max(most, i - j + 1);
      }
    }
    expect(oldCuts).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(RAID_BOMB_COLUMN_SLOTS_MAX);
    const b = missTimes([], 18, 4, 5);
    expect([b.cats, slotsFor(b.cats, b.bc)]).toEqual([8, 16]);
    expect(cutoffs(b.times, 16)).toBe(0);
  }, 120_000);
});

describe('source の pin（systems/raid-cat-view・raid-art）', () => {
  it('外れは bombColumn（柱）・当たりは bombBurst（爆発）。水柱のプールの splash は使わない', () => {
    const view = code('src/systems/raid-cat-view.ts');
    expect(view).not.toContain('.splash(');
    expect(view).toContain('this.art.bombColumn(this.pt.x, this.pt.y, RAID_CAT_BOMB_COLUMN * this.bombSize)'); // v0.13.9: 1,000 ポンド爆弾は大きい（買っていなければ 1 倍）
    expect(view).toContain('if (hit) this.art.bombBurst(this.pt.x, this.pt.y, this.bombSize);');
    expect(view).toContain('bombColumn(x: number, y: number, size: number): void;');
  });
  it('柱は水上機母艦のいる夜だけ作り（無ければ主砲の柱を借りる）、大きい水柱の音・毎フレーム進めて破棄で消す', () => {
    const art = code('src/systems/raid-art.ts');
    expect(art).toContain(
      'this.bombColumns = cats !== null ? new TorpedoColumnFx(scene, Math.max(1, Math.min(RAID_BOMB_COLUMN_SLOTS_MAX, raidCatBombsWithin(cats.cats.length, w.setup.blackCat, SPOUT_ART.column.foamS * TIME_BOOST_LONG_FACTOR))), \'column\') : null;',
    );
    expect(art).toContain('    const cats = w.cats;\n');
    const m = art.slice(art.indexOf('  bombColumn(x: number, y: number, size: number): void {'), art.indexOf('  flareSound('));
    expect(m).toContain('(this.bombColumns ?? this.mainColumns).play(x, y, size);');
    expect(m).toContain("sfxAt('splash_l', x, y);");
    expect(art).toContain('this.bombColumns?.update(realDt);');
    expect(art).toContain('this.bombColumns?.destroy();');
  });
  it('敵の水上機の外れ（systems/raid-air-view）も白い水柱（水柱のプールの bomb。音は大きい水柱のまま）', () => {
    expect(code('src/systems/raid-air-view.ts')).toContain('else this.art.bombSplash(x, y);');
  });
});

describe('水上機母艦のいる夜（世界 → raid-fx-bridge → raid-cat-view）', () => {
  it('外れの爆弾はみな的の艦の脇の柱（大きさ RAID_CAT_BOMB_COLUMN）・当たりは艦の上の爆発。数は世界の命中と同じ', () => {
    let columns = 0;
    let bursts = 0;
    for (const seed of [5, 9]) {
      const fx = new RaidFxBridge(createRaidEventLog(64), 2);
      const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 1, 'auto', [1], [RAID_TIER_AV]), seed, fx);
      fx.w = w;
      const art = new FakeCatArt();
      const view = new RaidCatView(fakeScene, w, art, 1);
      fx.catOut = view;
      for (let i = 0; i < 60 * 300; i++) {
        const before = art.calls.length;
        const end = stepRaidWorld(w);
        view.update();
        for (let k = before; k < art.calls.length; k++) {
          const c = art.calls[k]!;
          expect(c.kind).not.toBe('splash');
          // 的の艦の脇（ずれ BLACK_CAT_SPLASH_OFFSETS_M＝約 50 m）: 一番近い艦から 80 m の内
          let near = Infinity;
          for (const s of w.ships) near = Math.min(near, dist(c.x, c.y, s.state.x, s.state.y));
          expect(near).toBeLessThan(80);
          if (c.kind === 'column') expect(c.size).toBe(RAID_CAT_BOMB_COLUMN);
        }
        if (end !== RAID_END_NONE) break;
      }
      const cs = w.cats!;
      expect(cs.runs).toBeGreaterThan(0);
      const hits = art.calls.filter((c) => c.kind === 'burst').length;
      const misses = art.calls.filter((c) => c.kind === 'column').length;
      expect(hits).toBe(cs.bombHits);
      // 航過ごとに bombs 発（夜の終わりに落ちている途中の爆弾は着かない）
      const bombs = RAID_SETUP.blackCat.bombs;
      expect(hits + misses).toBeLessThanOrEqual(cs.runs * bombs);
      expect(hits + misses).toBeGreaterThanOrEqual((cs.runs - cs.cats.length) * bombs);
      columns += misses;
      bursts += hits;
      view.destroy();
    }
    expect(columns).toBeGreaterThan(0);
    expect(columns).toBeGreaterThan(bursts);
  }, 60_000);
});
