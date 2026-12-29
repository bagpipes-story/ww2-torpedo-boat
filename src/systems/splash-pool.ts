// 着弾の見た目のプール（砲弾・掃射・爆弾・波の叩きつけ・大発の機銃・艇の砲が借りる）: 外れは水（systems/water-spouts の細く鋭い飛沫。高さは作る時の大きさ＝口径の組で）、爆弾の外れは白い水柱（bomb）・陸に落ちれば土煙（v0.13.16。火の玉は無し）、
// 船体への命中は火（fx-bus の emitHullHit＝火の玉と火花。口径 mm で大きさ。水柱は立てない）。砲口は fx-bus の emitMuzzle へ（向きと口径つき）。置く所と音の呼び方は今までと同じ。
// §7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { FX_DEPTH } from '../config/fx-depth-config';
import { ART_SEED_WATER, BOMB_TALL_M, SPOUT_TALL_PER_SCALE } from '../config/water-art-config';
import { emitEarth, emitHullHit, emitMuzzle, emitSpray } from './fx-bus';
import { onLand } from './land-near';
import { WaterSpouts } from './water-spouts';

export class SplashPool {
  private readonly spouts: WaterSpouts;

  constructor(scene: Phaser.Scene, size: number, private readonly scaleMiss: number) {
    this.spouts = new WaterSpouts(scene, Math.ceil(size * 1.6), FX_DEPTH.column, ART_SEED_WATER + 21); // 泡が前の絵（0.7 秒）より長く残る分だけ枠を多く
  }

  /** 着弾（外れは細い飛沫・hit なら火。口径の分からない呼び方） */
  splash(x: number, y: number, hit: boolean): void {
    this.impact(x, y, hit);
  }

  /** 着弾（v0.13.16。calMm は船体に当たった弾の口径 mm＝火の玉の大きさ。0 は分からない） */
  impact(x: number, y: number, hit: boolean, calMm = 0): void {
    if (hit) {
      emitHullHit(x, y, calMm);
      return;
    }
    if (onLand(x, y)) return emitEarth(x, y, this.scaleMiss * SPOUT_TALL_PER_SCALE, false);
    this.spouts.play('spout', x, y, this.scaleMiss * SPOUT_TALL_PER_SCALE);
    emitSpray(x, y, false);
  }

  /** 大きい砲（沿岸砲の 21 cm）の外れ: 白い水柱（高さ m。音は今までの小さい水柱のまま＝呼び方は splash と同じ。v0.13.16） */
  heavy(x: number, y: number, tallM: number): void {
    if (onLand(x, y)) return emitEarth(x, y, tallM, false);
    this.spouts.play('column', x, y, tallM);
    emitSpray(x, y, false);
  }

  /** 爆弾の外れ・触雷・海へ落ちた機: 白い水柱（音は今までの大きい水柱のまま） */
  bomb(x: number, y: number, size = 1): void {
    if (onLand(x, y)) return emitEarth(x, y, BOMB_TALL_M * size, true);
    this.spouts.play('column', x, y, BOMB_TALL_M * size);
    emitSpray(x, y, true);
  }

  /** 砲口の火（見た目だけ。閃光を出す所から。big＝大砲。deg は撃つ向き・calMm は口径＝v0.13.16・sx, sy は音の出る点＝省けば同じ点） */
  muzzle(x: number, y: number, big: boolean, deg = NaN, calMm = 0, sx = x, sy = y): void {
    emitMuzzle(x, y, big, deg, calMm, 1, sx, sy);
  }

  updateVisuals(realDt: number): void {
    this.spouts.update(realDt);
  }

  destroy(): void {
    this.spouts.destroy();
  }
}
