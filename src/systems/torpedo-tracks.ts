// 任務の魚雷の雷跡（見た目だけ）: 自艇の魚雷と、揚陸の任務の米PT の魚雷。凍結の systems/torpedo-pool は 1 字も変えず、状態を読んで systems/torpedo-track の光る泡の筋を引く。
// プールの今までの点の列は、世界のカメラに映さない（Canvas のレンダラーでは筋を引けないので点のまま）。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import type { TorpedoState } from '../core/torpedo';
import { WATER_STRIP_KEY } from '../config/water-art-config';
import { glTextureOf } from './quad-layer';
import type { TorpedoPool } from './torpedo-pool';
import { TorpedoTrack } from './torpedo-track';

/** 世界から読む物（MissionWorld がそのまま満たす） */
export interface TorpedoTracksWorldView {
  readonly torpedoes?: TorpedoPool | null;
  readonly landing?: { readonly pool: TorpedoPool } | null;
}

export class TorpedoTracks {
  private readonly pools: (readonly TorpedoState[])[] = [];
  private readonly tracks: TorpedoTrack[] = [];

  constructor(scene: Phaser.Scene, w: TorpedoTracksWorldView) {
    for (const pool of [w.torpedoes, w.landing?.pool]) {
      if (!pool || pool.states.length === 0) continue;
      this.pools.push(pool.states);
      this.tracks.push(new TorpedoTrack(scene, pool.states.length));
      if (glTextureOf(scene, WATER_STRIP_KEY) !== null) scene.cameras.main.ignore(pool['wakeDots']);
    }
  }

  /** 毎フレーム（魚雷の絵の同期の後） */
  update(realDt: number): void {
    for (let i = 0; i < this.tracks.length; i++) this.tracks[i]!.follow(this.pools[i]!, false, realDt);
  }

  destroy(): void {
    for (const t of this.tracks) t.destroy();
  }
}
