// v0.10.0 S0b Part B: 魚雷への射撃の見た目の持ち主 systems/torpedo-defense-fx（絵だけ。Phaser に依らない＝偽の scene・水柱のプール・爆発のプール）。
// - 作るのは隊に torpedoDefense のある世界だけ（TorpedoDefenseFx.of。world-art の 1 行）。撃っている口が無ければ何も出さない・何も呼ばない。
// - 撃っている口（準備の秒の後・狙う魚雷が走っている）ごとに、軽い砲の発射の間隔（60 ÷ (rof × 口に要る門数)）で曳光弾を 1 発（砲口の火花と機銃の音＝muzzle(…, false)）、
//   2 発に 1 発は着いた所に小さな水柱（splash(…, false)）。曳光弾は普段の砲と同じ絵（tex-tracer）。
// - 壊された魚雷は 1 回だけ、その位置に水中爆発（爆発のプールの魚雷の見た目 play(x, y, false, true, 大きさ)）。
import { describe, expect, it } from 'vitest';
import { TDEF_BLAST_SIZE, TDEF_SPLASH_EVERY, TDEF_TRACER_POOL } from '../src/config/torpedo-defense-art-config';
import type { GunParams } from '../src/core/gunnery';
import { createTorpedoState, launchTorpedo, type TorpedoState } from '../src/core/torpedo';
import { code } from './core-rules-kit';

/** systems/torpedo-defense-fx と game-config は DOM の型を読むので型検査に入れない（tests/radar-marker と同じ動的 import。window が無ければ既定値） */
const GC = (await import(/* @vite-ignore */ ['..', 'src', 'config', 'game-config'].join('/'))) as { TEXTURE_KEYS: { tracer: string } };
type Fx = { update(realDt: number): void };
type FxWorld = {
  destroyers: { torpedoDefense: unknown; ships: { out: boolean; state: { x: number; y: number } }[]; gunneryAt(i: number): { guns: GunParams[] } } | null;
  torpedoes: { states: TorpedoState[] };
  splashes: { splash(x: number, y: number, hit: boolean): void; muzzle(x: number, y: number, big: boolean): void };
  setup: { timeScale: number; torpedoParams: { speedMps: number } };
};
const FX = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'torpedo-defense-fx'].join('/'))) as { TorpedoDefenseFx: { of(scene: never, blast: unknown, w: FxWorld): Fx | null } & (new (...a: never[]) => Fx) };
const TorpedoDefenseFx = FX.TorpedoDefenseFx;
const TEXTURE_KEYS = GC.TEXTURE_KEYS;
type TorpedoDefenseFxWorldView = FxWorld;

type Img = { key: string; visible: boolean; x: number; y: number; setScale(): Img; setDepth(): Img; setVisible(v: boolean): Img; setPosition(x: number, y: number): Img; setAngle(): Img; destroy(): void };
function sceneOf(): { scene: never; imgs: Img[] } {
  const imgs: Img[] = [];
  const add = {
    image: (_x: number, _y: number, key: string): Img => {
      const i: Img = {
        key, visible: true, x: 0, y: 0,
        setScale: () => i, setDepth: () => i, setAngle: () => i, destroy: () => {},
        setVisible: (v) => { i.visible = v; return i; },
        setPosition: (x, y) => { i.x = x; i.y = y; return i; },
      };
      imgs.push(i);
      return i;
    },
  };
  return { scene: { add } as never, imgs };
}
const GUN25: GunParams = { id: 'aa_25mm', count: 4, effectiveM: 1200, roundsPerMinPerGun: 120, damage: 1, shellSpeedMps: 500, dispersionM: 70, splashRadiusM: 1, fireChance: 0, engineDamageChance: 0 };
function worldOf(): { w: TorpedoDefenseFxWorldView; def: { st: { slots: number; target: Int16Array; inRangeForS: Float32Array }; killed: Uint8Array; killX: Float64Array; killY: Float64Array }; calls: unknown[][]; ship: { out: boolean; state: { x: number; y: number } } } {
  const calls: unknown[][] = [];
  const t = createTorpedoState();
  launchTorpedo(t, 0, 600, 0, false, false, 0, 600, 0);
  const def = {
    st: { slots: 4, target: new Int16Array(4).fill(-1), inRangeForS: new Float32Array(1) },
    p: { reactionS: 2, gunsPerEngagement: 2, lightGunMaxEffectiveM: 1200 },
    engagements: Uint8Array.of(2),
    killed: new Uint8Array(4), killX: new Float64Array(4), killY: new Float64Array(4),
  };
  const ship = { out: false, state: { x: 0, y: 0 } };
  const w: TorpedoDefenseFxWorldView = {
    destroyers: { torpedoDefense: def, ships: [ship], gunneryAt: () => ({ guns: [GUN25] }) },
    torpedoes: { states: [t, createTorpedoState(), createTorpedoState(), createTorpedoState()] },
    splashes: { splash: (x, y, hit) => void calls.push(['splash', x, y, hit]), muzzle: (x, y, big) => void calls.push(['muzzle', x, y, big]) },
    setup: { timeScale: 5, torpedoParams: { speedMps: 13.9 } },
  };
  return { w, def, calls, ship };
}
const blastOf = (): { play: (...a: unknown[]) => void; calls: unknown[][] } => {
  const calls: unknown[][] = [];
  return { calls, play: (...a) => void calls.push(a) };
};

describe('作るのは射撃のある世界だけ', () => {
  it('隊が無い・射撃の無い世界は null。ある世界だけ作り、曳光弾の絵は普段の砲と同じ tex-tracer を TDEF_TRACER_POOL 枚', () => {
    const { scene, imgs } = sceneOf();
    const o = worldOf();
    expect(TorpedoDefenseFx.of(scene, blastOf(), { ...o.w, destroyers: null })).toBeNull();
    expect(TorpedoDefenseFx.of(scene, blastOf(), { ...o.w, destroyers: { ...o.w.destroyers!, torpedoDefense: null } })).toBeNull();
    expect(TorpedoDefenseFx.of(scene, blastOf(), o.w)).toBeInstanceOf(TorpedoDefenseFx);
    expect(imgs.length).toBe(TDEF_TRACER_POOL);
    expect(imgs.every((i) => i.key === TEXTURE_KEYS.tracer && !i.visible)).toBe(true);
  });
  it('world-art: 爆発のプールの後に 1 回作り、弾薬庫の後に進め、破棄で消す', () => {
    const wa = code('src/systems/world-art.ts');
    expect(wa).toContain('this.tdef = TorpedoDefenseFx.of(scene, this.explosions, w);');
    expect(wa.indexOf('this.explosions = new ExplosionFx(')).toBeLessThan(wa.indexOf('this.tdef = TorpedoDefenseFx.of('));
    expect(wa.indexOf('this.magazine?.update(realDt);')).toBeLessThan(wa.indexOf('this.tdef?.update(realDt);'));
    expect(wa).toContain('this.tdef?.destroy();');
  });
});

describe('曳光弾・水柱・水中爆発', () => {
  it('撃っている口が無い（準備の間・狙う魚雷なし・出た艦）なら何も出さない', () => {
    const { scene, imgs } = sceneOf();
    const o = worldOf();
    const blast = blastOf();
    const fx = TorpedoDefenseFx.of(scene, blast, o.w)!;
    o.def.st.target[0] = 0;
    o.def.st.inRangeForS[0] = 1; // 準備の間
    for (let k = 0; k < 120; k++) fx.update(1 / 60);
    o.def.st.inRangeForS[0] = 3;
    o.ship.out = true;
    for (let k = 0; k < 120; k++) fx.update(1 / 60);
    expect([o.calls, blast.calls, imgs.some((i) => i.visible)]).toEqual([[], [], false]);
  });
  it('撃っている口: 0.25 秒（25mm 120 発/分 × 2 門）ごとに曳光弾 1 発と砲口の火花、2 発に 1 発は着いた所に小さな水柱', () => {
    const { scene, imgs } = sceneOf();
    const o = worldOf();
    const fx = TorpedoDefenseFx.of(scene, blastOf(), o.w)!;
    o.def.st.target[0] = 0;
    o.def.st.inRangeForS[0] = 3;
    for (let k = 0; k < 64 * 4; k++) fx.update(1 / 64); // 4 秒（撃ち始めのフレームに 1 発＋0.25 秒ごと）
    const muzzles = o.calls.filter((c) => c[0] === 'muzzle');
    expect(muzzles.length).toBeGreaterThanOrEqual(16);
    expect(muzzles.length).toBeLessThanOrEqual(17);
    expect(muzzles.every((c) => c[1] === 0 && c[2] === 0 && c[3] === false)).toBe(true);
    const splashes = o.calls.filter((c) => c[0] === 'splash');
    expect(splashes.length).toBeGreaterThanOrEqual(Math.floor(15 / TDEF_SPLASH_EVERY));
    expect(splashes.length).toBeLessThanOrEqual(Math.ceil(17 / TDEF_SPLASH_EVERY));
    for (const s of splashes) {
      expect(s[3]).toBe(false);
      expect(Math.hypot((s[1] as number) - 0, (s[2] as number) - 600)).toBeLessThan(150); // 魚雷（南 600 m を北へ）の周り
    }
    expect(imgs.some((i) => i.visible)).toBe(true);
  });
  it('壊された魚雷は 1 回だけ、その位置に水中爆発（魚雷の見た目）', () => {
    const { scene } = sceneOf();
    const o = worldOf();
    const blast = blastOf();
    const fx = TorpedoDefenseFx.of(scene, blast, o.w)!;
    o.def.killed[0] = 1;
    o.def.killX[0] = 12;
    o.def.killY[0] = 340;
    for (let k = 0; k < 60; k++) fx.update(1 / 60);
    expect(blast.calls).toEqual([[12, 340, false, true, TDEF_BLAST_SIZE]]);
  });
});
