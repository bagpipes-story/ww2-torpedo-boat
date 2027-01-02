// 殴り込みの魚雷艇のロケット弾の絵（v0.14.0。見た目だけ＝世界 core/raid-rockets は読むだけ・乱数を引かない）: 艇首の両舷の発射機から 8 発が続けて出て、橙の推進の火が細い煙の筋を引いて飛ぶ。
// 外れは小さな飛沫・当たれば船体の火（systems/raid-art の口）。灯と砲が止まった艦には淡い爆煙が掛かり、砲が戻る時に晴れる＝どの艦が黙っているかが見える（探照灯の扇は世界が消している＝絵も消える）。
// 筋は「出た点と時刻・着いた点と時刻」だけを覚えて毎フレーム計算する（弾は真っ直ぐ同じ速さで飛ぶ＝点の輪を持たない）。全部の筋と火と煙を 1 つの層（systems/quad-layer）で積む＝描画 1 回。
// 白い閃光は出さない（ユーザーの言葉 2026-12-25「ストロボ的な白色すぎて少し眩しく感じます」）。積んでいない夜は作らない（of が null）。§7: 確保は作る時だけ。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { mixRgb } from '../assets/sea-shape';
import { FLIP_PLACES } from '../assets/water-art';
import { FX_DEPTH } from '../config/fx-depth-config';
import {
  ROCKET_CORE_ALPHA, ROCKET_CORE_M, ROCKET_CORE_PX, ROCKET_CORE_TINT, ROCKET_HALO_ALPHA, ROCKET_HALO_M, ROCKET_HALO_PX, ROCKET_HALO_TINT, ROCKET_HUSH_ALPHA, ROCKET_HUSH_DRIFT,
  ROCKET_HUSH_IN_S, ROCKET_HUSH_LIFE_S, ROCKET_HUSH_OUT_S, ROCKET_HUSH_PUFFS, ROCKET_HUSH_R, ROCKET_HUSH_SPREAD, ROCKET_HUSH_TINT,
  ROCKET_LIT_ALPHA, ROCKET_LIT_M, ROCKET_LIT_S, ROCKET_RAIL_FWD, ROCKET_RAIL_SIDE, ROCKET_SPLASH_POOL, ROCKET_SPLASH_TALL_M, ROCKET_TRAIL_ALPHA, ROCKET_TRAIL_HOT, ROCKET_TRAIL_HOT_S, ROCKET_TRAIL_MIN_PX, ROCKET_TRAIL_ROWS,
  ROCKET_TRAIL_S, ROCKET_TRAIL_TINT, ROCKET_TRAIL_V_PER_M, ROCKET_TRAIL_W_M,
} from '../config/raid-rocket-art-config';
import { ART_SEED_WATER, FLIP_SHEET, FLIP_TEX_H, FLIP_TEX_W, stripU, WATER_FLIP_KEY, WATER_STRIP_KEY } from '../config/water-art-config';
import { smokeHash01 } from '../core/damage-smoke';
import type { RaidRockets } from '../core/raid-rockets';
import { RAID_END_NONE, type RaidWorld } from '../core/raid-types';
import { WIND_X, WIND_Y } from './fire-kit';
import { addQuadLayer, glTextureOf } from './quad-layer';
import { packTint, type QuadPen } from './quad-pen';
import { smokeAlpha, smokeFrame, smokeRadius } from './smoke-field';
import { SMOKE_FORMS, SmokeQuads } from './smoke-quads';
import { WaterSpouts } from './water-spouts';

const [U0, U1] = stripU('plume');
const SHADES = 8;
/** 煙の色の段（毎フレーム混ぜない） */
const SMOKE = Array.from({ length: SHADES + 1 }, (_, i) => mixRgb(ROCKET_TRAIL_HOT, ROCKET_TRAIL_TINT, i / SHADES));
const DEG = Math.PI / 180;

export class RaidRocketView {
  private readonly layer: Phaser.GameObjects.Image;
  private readonly splashes: WaterSpouts;
  /** 枠（艇 × 1 回の発の数）ごと: 出た点・出た時刻（Infinity は空き）・先の点・着いた時刻（飛んでいる間は Infinity） */
  private readonly x0: Float32Array;
  private readonly y0: Float32Array;
  private readonly from: Float64Array;
  private readonly x1: Float32Array;
  private readonly y1: Float32Array;
  private readonly to: Float64Array;
  /** 艦ごとの爆煙の濃さ 0〜1 */
  private readonly hush: Float32Array;
  private readonly rounds: number;
  private clock = 0;

  private constructor(scene: Phaser.Scene, private readonly w: RaidWorld, private readonly rk: RaidRockets) {
    ensureFxArt(scene);
    const n = rk.shells.length;
    this.rounds = w.setup.rules.player.rockets.rounds;
    this.x0 = new Float32Array(n);
    this.y0 = new Float32Array(n);
    this.from = new Float64Array(n).fill(Infinity);
    this.x1 = new Float32Array(n);
    this.y1 = new Float32Array(n);
    this.to = new Float64Array(n).fill(Infinity);
    this.hush = new Float32Array(w.ships.length);
    const strip = glTextureOf(scene, WATER_STRIP_KEY);
    const flip = glTextureOf(scene, WATER_FLIP_KEY);
    const smoke = new SmokeQuads(scene);
    this.layer = addQuadLayer(scene, FX_DEPTH.rocket, (pen) => {
      if (strip === null || flip === null) return;
      smoke.use(pen);
      for (let i = 0; i < this.hush.length; i++) if (this.hush[i]! > 0) this.smoulder(pen, smoke, i);
      pen.use(strip);
      for (let k = 0; k < this.from.length; k++) if (this.from[k]! !== Infinity) this.trail(pen, k);
      pen.use(flip);
      for (let k = 0; k < this.from.length; k++) if (this.from[k]! !== Infinity) this.fire(pen, k);
    });
    this.splashes = new WaterSpouts(scene, ROCKET_SPLASH_POOL, FX_DEPTH.column, ART_SEED_WATER + 53);
  }

  /** ロケット弾を積んだ夜だけ作る */
  static of(scene: Phaser.Scene, w: RaidWorld): RaidRocketView | null {
    return w.rockets === null ? null : new RaidRocketView(scene, w, w.rockets);
  }

  /** 枠 slot の 1 発が出た（(x, y) は艇の真ん中・boat は艇の絵＝発射機の位置。systems/raid-art から） */
  launch(slot: number, x: number, y: number, boat: Phaser.GameObjects.Image): void {
    const side = (slot % this.rounds) % 2 === 0 ? 1 : -1;
    const s = Math.sin(boat.rotation);
    const c = Math.cos(boat.rotation);
    const f = ROCKET_RAIL_FWD * boat.displayHeight;
    const q = ROCKET_RAIL_SIDE * boat.displayWidth * side;
    this.x0[slot] = this.x1[slot] = x + s * f + c * q;
    this.y0[slot] = this.y1[slot] = y - c * f + s * q;
    this.from[slot] = this.clock;
    this.to[slot] = Infinity;
  }

  /** 外れの飛沫 */
  splash(x: number, y: number): void {
    this.splashes.play('spout', x, y, ROCKET_SPLASH_TALL_M);
  }

  /** 毎フレーム（固定ステップの後）: 飛んでいる弾の先の点と、止まっている艦の爆煙 */
  update(realDt: number): void {
    this.clock += realDt;
    const ended = this.w.end !== RAID_END_NONE; // 決着の後は世界が止まる＝飛んでいる弾は消す
    for (let k = 0; k < this.from.length; k++) {
      if (this.from[k]! === Infinity) continue;
      const sh = this.rk.shells[k]!;
      if (this.to[k]! === Infinity) {
        this.x1[k] = sh.active ? sh.x : sh.impactX;
        this.y1[k] = sh.active ? sh.y : sh.impactY;
        if (!sh.active || ended) this.to[k] = this.clock;
      } else if (this.clock - this.to[k]! > ROCKET_TRAIL_S) this.from[k] = Infinity;
    }
    for (let i = 0; i < this.hush.length; i++) {
      const on = !this.w.ships[i]!.sinking && this.rk.suppressedUntilS[i]! > this.w.nowS;
      const h = this.hush[i]!;
      if (on ? h < 1 : h > 0) this.hush[i] = on ? Math.min(1, h + realDt / ROCKET_HUSH_IN_S) : Math.max(0, h - realDt / ROCKET_HUSH_OUT_S);
    }
    this.splashes.update(realDt);
  }

  /** 1 発の煙の筋: 出た点から先の点まで。節ごとに、そこを通ってからの秒で太く薄く（風に流れる） */
  private trail(pen: QuadPen, k: number): void {
    const end = Math.min(this.to[k]!, this.clock);
    const t0 = this.from[k]!;
    const dx = this.x1[k]! - this.x0[k]!;
    const dy = this.y1[k]! - this.y0[k]!;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1) return;
    const nx = -dy / d;
    const ny = dx / d;
    const least = ROCKET_TRAIL_MIN_PX / pen.scale / 2;
    pen.cut();
    for (let j = 0; j <= ROCKET_TRAIL_ROWS; j++) {
      const f = 1 - j / ROCKET_TRAIL_ROWS;
      const age = this.clock - (t0 + (end - t0) * f);
      const g = Math.min(1, age / ROCKET_TRAIL_S);
      const half = Math.max(least, (ROCKET_TRAIL_W_M[0] + (ROCKET_TRAIL_W_M[1] - ROCKET_TRAIL_W_M[0]) * Math.sqrt(g)) / 2);
      const x = this.x0[k]! + dx * f + WIND_X * age * 0.5;
      const y = this.y0[k]! + dy * f + WIND_Y * age * 0.5;
      const t = packTint(SMOKE[Math.round(SHADES * Math.min(1, age / ROCKET_TRAIL_HOT_S))]!, ROCKET_TRAIL_ALPHA * (1 - g) * (1 - g));
      const v = d * f * ROCKET_TRAIL_V_PER_M + k * 0.37;
      pen.row(x - nx * half, y - ny * half, U0, v, t, x + nx * half, y + ny * half, U1, v, t);
    }
  }

  /** 推進の火（飛んでいる間）と、撃つ艇の弱い明かり */
  private fire(pen: QuadPen, k: number): void {
    const lit = 1 - (this.clock - this.from[k]!) / ROCKET_LIT_S;
    if (lit > 0) this.ball(pen, this.x0[k]!, this.y0[k]!, ROCKET_LIT_M, packTint(ROCKET_HALO_TINT, ROCKET_LIT_ALPHA * lit));
    if (this.to[k]! !== Infinity) return;
    this.ball(pen, this.x1[k]!, this.y1[k]!, Math.max(ROCKET_HALO_M, ROCKET_HALO_PX / pen.scale), packTint(ROCKET_HALO_TINT, ROCKET_HALO_ALPHA));
    this.ball(pen, this.x1[k]!, this.y1[k]!, Math.max(ROCKET_CORE_M, ROCKET_CORE_PX / pen.scale), packTint(ROCKET_CORE_TINT, ROCKET_CORE_ALPHA));
  }

  /** 灯と砲の止まった艦の爆煙: 船体の上で膨らみ、風に流れて消える玉の繰り返し（揺れは決まった hash＝乱数なし） */
  private smoulder(pen: QuadPen, smoke: SmokeQuads, i: number): void {
    const s = this.w.ships[i]!;
    const a = s.state.headingDeg * DEG;
    const len = s.kit.lengthM;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    for (let k = 0; k < ROCKET_HUSH_PUFFS; k++) {
      const t = this.clock / ROCKET_HUSH_LIFE_S + k / ROCKET_HUSH_PUFFS;
      const u = t % 1;
      const n = (i * 31 + k) * 53 + Math.floor(t) * 7;
      const f = (smokeHash01(n) - 0.5) * ROCKET_HUSH_SPREAD[0] * len;
      const q = (smokeHash01(n + 1) - 0.5) * 2 * ROCKET_HUSH_SPREAD[1] * len;
      const age = u * ROCKET_HUSH_LIFE_S * ROCKET_HUSH_DRIFT;
      const x = s.state.x + sin * f + cos * q + WIND_X * age;
      const y = s.state.y - cos * f + sin * q + WIND_Y * age;
      smoke.draw(pen, n % SMOKE_FORMS, smokeFrame(u), x, y, smokeRadius(u, ROCKET_HUSH_R[0] * len, ROCKET_HUSH_R[1] * len), 1, 0, (k & 1) === 1, ROCKET_HUSH_TINT, smokeAlpha(u, ROCKET_HUSH_ALPHA) * this.hush[i]!);
    }
  }

  private ball(pen: QuadPen, x: number, y: number, size: number, tint: number): void {
    const s = FLIP_SHEET.glow;
    const u = FLIP_PLACES.glow[0]! / FLIP_TEX_W;
    const v = FLIP_PLACES.glow[1]! / FLIP_TEX_H;
    pen.sprite(x, y, size, size, 1, 0, u, v, u + s.w / FLIP_TEX_W, v + s.h / FLIP_TEX_H, tint);
  }

  destroy(): void {
    this.layer.destroy();
    this.splashes.destroy();
  }
}
