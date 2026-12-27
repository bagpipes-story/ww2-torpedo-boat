// 殴り込みモード（v0.10.1 S1a）の魚雷と雷跡の絵: 世界の魚雷のプール（core/raid-world。艇 12 × 4 ＋ 味方の駆逐艦 2 × 10＝68 本・同じ枠を撃ち直す）の位置と向きを tex-torpedo に写し、
// 雷跡は systems/torpedo-track の光る泡の筋（任務と同じ間隔・寿命）。雷跡の印は絵が自分で持つ（世界の nextWakeAtM は書かない＝模擬と同じ世界）。
// 枠の撃ち直しは走った距離が減ったことで知る。§7: Image は作る時だけ・毎フレームは位置だけ。
// v0.10.1 IP2: 護衛の駆逐艦の九三式（世界の enemyTorpedoes）にも 2 つ目を作る（魚雷の色と雷跡の濃さの倍は作る時に渡す。九三式は航跡がほぼ見えない＝薄く）。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { RAID_END_NONE, type RaidWorld } from '../core/raid-types';
import type { TorpedoState } from '../core/torpedo';
import { TorpedoTrack } from './torpedo-track';

export class RaidTorpedoView {
  private readonly sprites: Phaser.GameObjects.Image[] = [];
  private readonly track: TorpedoTrack;

  /**
   * pool は世界の魚雷のプール（既定は艇と味方の駆逐艦の w.torpedoes。v0.10.1 IP2 の護衛の九三式は w.enemyTorpedoes）・tint は魚雷の絵の色（null は無し）・
   * wakeAlphaFactor は雷跡の濃さの倍
   */
  constructor(
    scene: Phaser.Scene,
    private readonly w: RaidWorld,
    private readonly pool: readonly TorpedoState[] = w.torpedoes,
    tint: number | null = null,
    wakeAlphaFactor = 1,
  ) {
    const n = pool.length;
    this.track = new TorpedoTrack(scene, n, wakeAlphaFactor, tint !== null);
    for (let i = 0; i < n; i++) {
      const img = scene.add.image(0, 0, TEXTURE_KEYS.torpedo).setScale(1 / RENDER_SCALE).setDepth(DEPTH.torpedo).setVisible(false);
      if (tint !== null) img.setTint(tint);
      this.sprites.push(img);
    }
  }

  /** 毎フレーム（固定ステップの後） */
  update(realDt: number): void {
    const ts = this.pool;
    const ended = this.w.end !== RAID_END_NONE; // 決着の後は世界が止まる＝走っている魚雷は隠す（雷跡の点は薄れて消える）
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i]!;
      const img = this.sprites[i]!;
      if (!t.active || ended) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      img.setPosition(t.x, t.y).setAngle(t.headingDeg);
      if (!img.visible) img.setVisible(true);
    }
    this.track.follow(ts, ended, realDt);
  }

  destroy(): void {
    for (const s of this.sprites) s.destroy();
    this.track.destroy();
    this.sprites.length = 0;
  }
}
