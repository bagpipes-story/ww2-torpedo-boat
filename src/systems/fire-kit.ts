// 火の演出の道具箱（v0.13.16）: 爆発・砲口・命中を、コマ送りの絵（assets/fire-atlas）・海と船体を照らす光（light-fx）・流れて残る煙（smoke-field）・海に残る爆風の跡（sea-shock）に分けて組む所。
// 任務（systems/world-art）も殴り込み（systems/raid-art）も、火花のプール systems/spark-fx がこれを 1 つ持つ（explosion-fx・fire-fx・sink-fx・ship-damage-fx はそこから借りる）。
// 絵だけ（世界は読まない・乱数は絵だけの SeededRng）。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { BLAST_FRAMES, MG_FRAMES, MUZZLE_FRAMES } from '../assets/fire-atlas';
import { ensureFxArt } from '../assets/fx-art-queue';
import {
  BLAST_AT_S, BLAST_BODY, BLAST_PACE, BLAST_POOL, BLAST_PX, FIRE_TEX_A, FIRE_TEX_B, GUN_POOL, GUN_SHOCK_ALPHA, GUN_SHOCK_S, GUN_SHOCK_SHARE, GUN_SHOCK_TINT, HIT_EMBER_FROM_MM, HIT_R_M, LIGHT_BLAST, LIGHT_GUN,
  LIGHT_MAIN_FROM_MM, MG_AT_S, MG_BARREL_M, MG_LIGHT_AIR, MG_LIGHT_PEAK, MG_LIGHT_R_M, MG_LIGHT_S, MG_POOL, MG_TWIN_TO_MM, MG_W, MUZZLE_AT_S, MUZZLE_BIG_FAR, MUZZLE_BIG_FROM_MM, MUZZLE_MG_BOOST, MUZZLE_MG_FAR, MUZZLE_ORIGIN_X,
  MUZZLE_PACE, MUZZLE_W, SMOKE_GUN, SMOKE_GUN_FROM_M, SMOKE_HIT, SMOKE_THIN, WIND_DEG, WIND_MPS, muzzleWidthM,
} from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { SeededRng } from '../core/rng';
import { FireView } from './fire-view';
import { FlipbookPool } from './flipbook-pool';
import type { HullWounds } from './hull-wounds';
import { LightFx } from './light-fx';
import { LIGHT_KIND } from './light-slots';
import { SeaShock } from './sea-shock';
import { SmokeField } from './smoke-field';

const DEG = Math.PI / 180;
/** 風（世界の m/秒） */
export const WIND_X = Math.sin(WIND_DEG * DEG) * WIND_MPS;
export const WIND_Y = -Math.cos(WIND_DEG * DEG) * WIND_MPS;
const BLAST_END_S = BLAST_AT_S[BLAST_AT_S.length - 1]!;
const MUZZLE_END_S = MUZZLE_AT_S[MUZZLE_AT_S.length - 1]!;
const MG_END_S = MG_AT_S[MG_AT_S.length - 1]!;

export class FireKit {
  readonly view: FireView;
  readonly light: LightFx;
  readonly smoke: SmokeField;
  readonly shock: SeaShock;
  /** 船体に残る命中の跡（艦のいる世界だけ。systems/ship-damage-fx が付ける） */
  wounds: HullWounds | null = null;
  private readonly blasts: FlipbookPool;
  private readonly guns: FlipbookPool;
  private readonly mgs: FlipbookPool;
  readonly rng = new SeededRng(7331);
  /** 連装の砲身の左右（1 発ごとに入れ替わる） */
  private barrel = 1;

  constructor(scene: Phaser.Scene) {
    ensureFxArt(scene); // 起動の後に裏で作ってある（足りない分だけここで）
    this.view = new FireView(scene);
    this.light = new LightFx(scene);
    this.shock = new SeaShock(scene);
    this.smoke = new SmokeField(scene, undefined, this.view);
    this.blasts = new FlipbookPool(scene, BLAST_POOL, FIRE_TEX_A, BLAST_FRAMES, BLAST_AT_S, 0.5, 0.53, FX_DEPTH.blast);
    this.guns = new FlipbookPool(scene, GUN_POOL, FIRE_TEX_B, MUZZLE_FRAMES, MUZZLE_AT_S, MUZZLE_ORIGIN_X, 0.5, FX_DEPTH.muzzle);
    this.mgs = new FlipbookPool(scene, MG_POOL, FIRE_TEX_B, MG_FRAMES, MG_AT_S, MUZZLE_ORIGIN_X, 0.5, FX_DEPTH.muzzle);
  }

  /** 火の玉 1 つ（半径 m・遅れ 秒・時間の倍・風に流れる割合）。絵は上からの光で描いてあるので少しだけ傾け、左右の反転で別の形に見せる */
  blast(x: number, y: number, radiusM: number, delayS = 0, slow = 1, lean = 0.35): void {
    const r = this.rng;
    const life = BLAST_END_S * (BLAST_PACE[0] + BLAST_PACE[1] * radiusM) * slow * r.nextRange(0.9, 1.12);
    this.blasts.spawn(Math.floor(r.next() * BLAST_FRAMES.length), x, y, radiusM / (BLAST_PX * BLAST_BODY), r.nextRange(-0.4, 0.4), r.next() < 0.5, false, life, delayS, WIND_X * lean, WIND_Y * lean, 0.05);
  }

  /** 砲口（撃つ向き 度・口径 mm・大きさの倍）: 大砲は火の玉と前に残る煙と光、機銃は短い火と白い甲板の照り */
  muzzle(x: number, y: number, deg: number, calMm: number, scale = 1): void {
    const r = this.rng;
    const rot = (deg - 90) * DEG;
    const fx = Math.sin(deg * DEG);
    const fy = -Math.cos(deg * DEG);
    if (calMm < MUZZLE_BIG_FROM_MM) {
      const far = Math.min(MUZZLE_MG_FAR, Math.max(1, 1 / this.view.zoom));
      this.barrel = -this.barrel;
      const side = calMm < MG_TWIN_TO_MM ? this.barrel * MG_BARREL_M : 0;
      const w = muzzleWidthM(calMm) * scale * MUZZLE_MG_BOOST * far * r.nextRange(0.85, 1.15);
      this.mgs.spawn(Math.floor(r.next() * MG_FRAMES.length), x - fy * side, y + fx * side, w / MG_W, rot, false, r.next() < 0.5, MG_END_S);
      this.light.flash(x, y, MG_LIGHT_R_M * (0.8 + 0.2 * far) * (0.7 + calMm * 0.013), LIGHT_GUN, MG_LIGHT_PEAK, MG_LIGHT_S, LIGHT_KIND.gun, MG_LIGHT_AIR);
      return;
    }
    const back = Math.min(1, Math.max(0, (MUZZLE_BIG_FAR[0] - this.view.zoom) / (MUZZLE_BIG_FAR[0] - MUZZLE_BIG_FAR[1])));
    const w = muzzleWidthM(calMm) * scale * (1 - (1 - MUZZLE_BIG_FAR[2]) * back);
    const pace = MUZZLE_PACE[0] + MUZZLE_PACE[1] * w;
    this.guns.spawn(Math.floor(r.next() * MUZZLE_FRAMES.length), x, y, w / MUZZLE_W, rot + r.nextRange(-0.05, 0.05), false, r.next() < 0.5, MUZZLE_END_S * pace, 0, WIND_X * 0.3, WIND_Y * 0.3, 0.04);
    const main = calMm >= LIGHT_MAIN_FROM_MM;
    this.light.flash(x + fx * w * 0.3, y + fy * w * 0.3, w * 1.75, LIGHT_GUN, Math.min(0.66, 0.32 + w * 0.0015), 0.46 * pace, main ? LIGHT_KIND.mainGun : LIGHT_KIND.gun); // 火が消えると海もすぐ暗くなる
    if (main) this.shock.put(false, x + fx * w * 0.46, y + fy * w * 0.46, w * GUN_SHOCK_SHARE[0], w * GUN_SHOCK_SHARE[1], rot, GUN_SHOCK_S, GUN_SHOCK_ALPHA, GUN_SHOCK_TINT, 0.45, 0.03); // 爆風で押しつぶされた水面
    // 前へ押し出された煙だけが残って風に流れる
    const n = w > 150 ? 3 : w > 100 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const d = w * (0.32 + 0.17 * k);
      this.smoke.puff(r, w > SMOKE_GUN_FROM_M ? SMOKE_GUN : SMOKE_THIN, x + fx * d + r.nextRange(-0.07, 0.07) * w, y + fy * d + r.nextRange(-0.07, 0.07) * w, w * (0.15 + 0.03 * k), 0.2 + 0.08 * k, fx * w * 0.12, fy * w * 0.12);
    }
  }

  /** 船体への命中（口径 mm）: 火の玉と短い光、大砲なら黒い煙と、船体に赤く光る燃え残り（火花は spark-fx） */
  hit(x: number, y: number, calMm: number): void {
    const r = this.rng;
    const rad = Math.min(HIT_R_M[2], HIT_R_M[0] + HIT_R_M[1] * calMm) * r.nextRange(0.9, 1.15);
    this.blast(x + r.nextRange(-2, 2), y + r.nextRange(-2, 2), rad, 0, 0.72);
    this.light.flash(x, y, 40 + rad * 5, LIGHT_BLAST, 0.38, 0.3, LIGHT_KIND.pop);
    if (calMm >= MUZZLE_BIG_FROM_MM) this.smoke.puff(r, SMOKE_HIT, x + WIND_X * 0.4, y + WIND_Y * 0.4, rad * 0.5, 0.3);
    if (calMm >= HIT_EMBER_FROM_MM) this.wounds?.shell(x, y, calMm);
  }

  /** 毎フレーム（一番後＝煙のプールがみな画面の上の玉を数えた後） */
  update(dt: number): void {
    this.light.update(dt);
    this.shock.update(dt);
    this.smoke.update(dt);
    this.blasts.update(dt);
    this.guns.update(dt);
    this.mgs.update(dt);
    this.view.update();
  }

  /** 見えている物の数（測り） */
  get live(): number {
    return this.smoke.live + this.blasts.live + this.guns.live + this.mgs.live;
  }

  destroy(): void {
    this.light.destroy();
    this.shock.destroy();
    this.smoke.destroy();
    this.blasts.destroy();
    this.guns.destroy();
    this.mgs.destroy();
  }
}
