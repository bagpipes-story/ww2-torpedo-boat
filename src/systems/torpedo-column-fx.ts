// 高い水柱: 魚雷の命中（煤と火の混じる一番高い柱。explosion-fx の play から）と、殴り込みの主砲・ブラックキャットの爆弾の外れ（白い柱。systems/raid-art が kind 'column' で作る）。
// play の size は高さ 190 m の倍（46 cm 0.75・35.6 cm 0.6・20.3 cm 0.4＝config/raid-art-config）＝口径が高さで読める。絵と動きは systems/water-spouts。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { FX_DEPTH } from '../config/fx-depth-config';
import { ART_SEED_WATER, COLUMN_SLOTS, COLUMN_TALL_M, DUD_TALL_M, TORP_TALL_MUL } from '../config/water-art-config';
import { WaterSpouts } from './water-spouts';

export class TorpedoColumnFx {
  private readonly spouts: WaterSpouts;

  constructor(scene: Phaser.Scene, slots = COLUMN_SLOTS, private readonly kind: 'torp' | 'column' = 'torp') {
    this.spouts = new WaterSpouts(scene, slots, FX_DEPTH.column, ART_SEED_WATER + (kind === 'torp' ? 31 : 32));
  }

  play(x: number, y: number, size = 1): void {
    this.spouts.play(this.kind, x, y, COLUMN_TALL_M * size * (this.kind === 'torp' ? TORP_TALL_MUL : 1));
  }

  /** 不発の魚雷: 舷側の細い水しぶきと小さな泡 */
  dud(x: number, y: number): void {
    this.spouts.play('dud', x, y, DUD_TALL_M);
  }

  update(realDt: number): void {
    this.spouts.update(realDt);
  }

  destroy(): void {
    this.spouts.destroy();
  }
}
