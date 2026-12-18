// 殴り込みモード（v0.13.1 IP3）: ブラックキャットの爆弾の外れは白い水柱。ユーザーの言葉（2026-12-18）「ブラックキャットの爆撃が外れても水面で水柱ではなく爆発のグラフィックが
// 表示されているような気がします」＝前の外れは水柱のプールの命中の飛沫（橙で大きい＝爆発に見えた）。外れは魚雷の命中と同じ柱（systems/torpedo-column-fx）を RAID_CAT_BOMB_COLUMN の
// 大きさで的の艦の脇に、当たりは今までどおり艦の上で小さめの爆発（bombBurst）。絵だけ＝世界は同じ。敵の水上機（systems/raid-air-view）と 13 任務は変えない。
// systems/raid-cat-view は game-config（window を読む）を import するので、tests/raid-ip3 と同じく計算したパスで読む（tsconfig.node.json の型検査が DOM の型を辿らない）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RAID_BOMB_BLAST_SIZE, RAID_BOMB_COLUMN_SLOTS, RAID_CAT_BOMB_COLUMN, RAID_MAIN_COLUMN_SLOTS, RAID_MAIN_SHELL_ART } from '../src/config/raid-art-config';
import { createRaidEventLog } from '../src/core/raid-events';
import { RAID_TIER_AV } from '../src/core/raid-refit';
import { RAID_END_NONE } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge, type RaidCatOut } from '../src/systems/raid-fx-bridge';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_SETUP, dist } from './raid-kit';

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
  it('柱の大きさは 0 より大きく 35.6 cm の主砲の柱（0.6）より小さい・枠は 1 以上の整数で主砲の枠より少ない', () => {
    expect(RAID_CAT_BOMB_COLUMN).toBeGreaterThan(0);
    expect(RAID_CAT_BOMB_COLUMN).toBeLessThan(RAID_MAIN_SHELL_ART['main_356mm']!.column);
    expect(RAID_MAIN_SHELL_ART['main_356mm']!.column).toBe(0.6);
    expect(Number.isInteger(RAID_BOMB_COLUMN_SLOTS)).toBe(true);
    expect(RAID_BOMB_COLUMN_SLOTS).toBeGreaterThanOrEqual(1);
    expect(RAID_BOMB_COLUMN_SLOTS).toBeLessThanOrEqual(RAID_MAIN_COLUMN_SLOTS);
  });
});

describe('source の pin（systems/raid-cat-view・raid-art）', () => {
  it('外れは bombColumn（柱）・当たりは bombBurst（爆発）。水柱のプールの splash は使わない', () => {
    const view = code('src/systems/raid-cat-view.ts');
    expect(view).not.toContain('.splash(');
    expect(view).toContain('this.art.bombColumn(this.pt.x, this.pt.y, RAID_CAT_BOMB_COLUMN)');
    expect(view).toContain('if (hit) this.art.bombBurst(this.pt.x, this.pt.y);');
    expect(view).toContain('bombColumn(x: number, y: number, size: number): void;');
  });
  it('柱は水上機母艦のいる夜だけ作り（無ければ主砲の柱を借りる）、大きい水柱の音・毎フレーム進めて破棄で消す', () => {
    const art = code('src/systems/raid-art.ts');
    expect(art).toContain('this.bombColumns = w.cats !== null ? new TorpedoColumnFx(scene, RAID_BOMB_COLUMN_SLOTS) : null;');
    const m = art.slice(art.indexOf('  bombColumn(x: number, y: number, size: number): void {'), art.indexOf('  flareSound('));
    expect(m).toContain('(this.bombColumns ?? this.mainColumns).play(x, y, size);');
    expect(m).toContain("sfxAt('splash_l', x, y);");
    expect(art).toContain('this.bombColumns?.update(realDt);');
    expect(art).toContain('this.bombColumns?.destroy();');
  });
  it('敵の水上機の外れ（systems/raid-air-view）は今のまま（水柱のプールの大きい水柱）', () => {
    expect(code('src/systems/raid-air-view.ts')).toContain('else this.art.splash(x, y, true);');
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
