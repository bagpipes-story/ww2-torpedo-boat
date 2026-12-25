// 殴り込みの駆逐艦の水中聴音の絵（v0.13.9 の追加装備。見た目だけ＝世界は読むだけ・乱数を引かない）: 九三式を聞きつけて舵を切り始めた瞬間（core/raid-sonar の onSonarTurn）に、
// 艦から淡い緑の輪が 2 つ続けて広がって消える＝なぜ急に曲がったかを見せる（当たる道の魚雷を避けた艦は雷跡とすれ違う）。輪は艦に付いて動く。
// 絵は衝撃波の白い輪（TEXTURE_KEYS.shockwave。細い輪だけの絵）を流用。枠は味方の艦 1 隻に輪の数だけを作る時に確保する。水中聴音を持つ駆逐艦のいない夜は作らない（of が null）。
import type Phaser from 'phaser';
import { easeOutCubic } from '../assets/fx-shape';
import { SHOCK_TEX_RING_PX } from '../config/blast-art-config';
import { DEPTH, TEXTURE_KEYS } from '../config/game-config';
import {
  RAID_SONAR_RINGS_PER_SHIP, RAID_SONAR_RING_ALPHA, RAID_SONAR_RING_FROM_M, RAID_SONAR_RING_LAG_S, RAID_SONAR_RING_S, RAID_SONAR_RING_TINT, RAID_SONAR_RING_TO_M,
} from '../config/raid-art-config';
import type { RaidWorld } from '../core/raid-types';

export class RaidSonarView {
  private readonly rings: Phaser.GameObjects.Image[] = [];
  /** 味方の艦ごとの、舵を切り始めてからの見た目の実秒（Infinity は輪なし） */
  private readonly age: Float32Array;

  private constructor(scene: Phaser.Scene, private readonly w: RaidWorld) {
    this.age = new Float32Array(w.allies.length).fill(Infinity);
    for (let i = 0; i < w.allies.length * RAID_SONAR_RINGS_PER_SHIP; i++) this.rings.push(scene.add.image(0, 0, TEXTURE_KEYS.shockwave).setTint(RAID_SONAR_RING_TINT).setDepth(DEPTH.torpedo).setVisible(false));
  }

  /** 水中聴音を持つ駆逐艦のいる夜だけ作る */
  static of(scene: Phaser.Scene, w: RaidWorld): RaidSonarView | null {
    for (const a of w.allies) if (w.setup.allyTiers[a.tier]!.fit.sonarHearM > 0) return new RaidSonarView(scene, w);
    return null;
  }

  /** 味方の艦 ally が舵を切り始めた（systems/raid-fx-bridge から） */
  ping(ally: number): void {
    if (ally >= 0 && ally < this.age.length) this.age[ally] = 0;
  }

  /** 毎フレーム（艦の絵の後）。輪の出ている艦だけ */
  update(realDt: number): void {
    const n = RAID_SONAR_RINGS_PER_SHIP;
    for (let i = 0; i < this.age.length; i++) {
      const a0 = this.age[i]!;
      if (a0 === Infinity) continue;
      const a = a0 + realDt;
      const st = this.w.allies[i]!.state;
      const over = a >= RAID_SONAR_RING_S + (n - 1) * RAID_SONAR_RING_LAG_S;
      this.age[i] = over ? Infinity : a;
      for (let k = 0; k < n; k++) {
        const g = this.rings[i * n + k]!;
        const t = (a - k * RAID_SONAR_RING_LAG_S) / RAID_SONAR_RING_S;
        if (over || t < 0 || t >= 1) {
          if (g.visible) g.setVisible(false);
          continue;
        }
        const r = RAID_SONAR_RING_FROM_M + (RAID_SONAR_RING_TO_M - RAID_SONAR_RING_FROM_M) * easeOutCubic(t);
        g.setPosition(st.x, st.y).setScale(r / SHOCK_TEX_RING_PX).setAlpha(RAID_SONAR_RING_ALPHA * (1 - t));
        if (!g.visible) g.setVisible(true);
      }
    }
  }

  destroy(): void {
    for (const g of this.rings) g.destroy();
    this.rings.length = 0;
  }
}
