// 殴り込みモード（v0.10.1 S1a）の魚雷と雷跡の絵: 世界の魚雷のプール（core/raid-world。艇 12 × 4 ＋ 味方の駆逐艦 2 × 10＝68 本・同じ枠を撃ち直す）の位置と向きを tex-torpedo に写し、
// 走った距離が WAKE_DOT_SPACING_M 進むごとに雷跡の点（tex-wake-dot。任務の systems/torpedo-pool と同じ間隔・寿命・濃さ）を置く。雷跡の印は絵が自分で持つ（世界の nextWakeAtM は書かない
// ＝模擬と同じ世界）。枠の撃ち直しは走った距離が減ったことで知る。§7: Image は作る時だけ・毎フレームは位置と濃さだけ。
// v0.10.1 IP2: 護衛の駆逐艦の九三式（世界の enemyTorpedoes）にも 2 つ目を作る（魚雷の色と雷跡の点の濃さの倍・点のプールは作る時に渡す。九三式は航跡がほぼ見えない＝薄く）。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { RAID_WAKE_DOT_POOL } from '../config/raid-art-config';
import { WAKE_DOT_ALPHA, WAKE_DOT_LIFETIME_S, WAKE_DOT_SPACING_M } from '../config/ui-config';
import { RAID_END_NONE, type RaidWorld } from '../core/raid-types';
import type { TorpedoState } from '../core/torpedo';

export class RaidTorpedoView {
  private readonly sprites: Phaser.GameObjects.Image[] = [];
  private readonly dots: Phaser.GameObjects.Image[] = [];
  private readonly dotAge: Float32Array;
  /** 魚雷の枠ごと: 次に点を置く走った距離と、前のフレームの走った距離（減れば撃ち直し） */
  private readonly nextDotM: Float32Array;
  private readonly lastRunM: Float32Array;
  private nextDot = 0;

  /** 雷跡の点の濃さ（任務の WAKE_DOT_ALPHA × 倍） */
  private readonly wakeAlpha: number;

  /**
   * pool は世界の魚雷のプール（既定は艇と味方の駆逐艦の w.torpedoes。v0.10.1 IP2 の護衛の九三式は w.enemyTorpedoes）・tint は魚雷の絵の色（null は無し）・
   * wakeAlphaFactor は雷跡の点の濃さの倍・dotPool は雷跡の点の数
   */
  constructor(
    scene: Phaser.Scene,
    private readonly w: RaidWorld,
    private readonly pool: readonly TorpedoState[] = w.torpedoes,
    tint: number | null = null,
    wakeAlphaFactor = 1,
    dotPool = RAID_WAKE_DOT_POOL,
  ) {
    const n = pool.length;
    this.wakeAlpha = WAKE_DOT_ALPHA * wakeAlphaFactor;
    for (let i = 0; i < n; i++) {
      const img = scene.add.image(0, 0, TEXTURE_KEYS.torpedo).setScale(1 / RENDER_SCALE).setDepth(DEPTH.torpedo).setVisible(false);
      if (tint !== null) img.setTint(tint);
      this.sprites.push(img);
    }
    for (let i = 0; i < dotPool; i++) this.dots.push(scene.add.image(0, 0, TEXTURE_KEYS.wakeDot).setScale(1 / RENDER_SCALE).setDepth(DEPTH.wake).setVisible(false));
    this.dotAge = new Float32Array(dotPool).fill(Infinity);
    this.nextDotM = new Float32Array(n).fill(WAKE_DOT_SPACING_M);
    this.lastRunM = new Float32Array(n).fill(Infinity);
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
        this.lastRunM[i] = Infinity;
        continue;
      }
      if (t.runM < this.lastRunM[i]!) this.nextDotM[i] = WAKE_DOT_SPACING_M; // 撃ち直した枠（前のフレームは別の魚雷か空き）
      this.lastRunM[i] = t.runM;
      while (t.runM >= this.nextDotM[i]!) {
        this.nextDotM[i] = this.nextDotM[i]! + WAKE_DOT_SPACING_M;
        this.placeDot(t.x, t.y);
      }
      img.setPosition(t.x, t.y).setAngle(t.headingDeg);
      if (!img.visible) img.setVisible(true);
    }
    for (let i = 0; i < this.dots.length; i++) {
      const age = this.dotAge[i]!;
      if (age === Infinity) continue;
      const next = age + realDt;
      if (next >= WAKE_DOT_LIFETIME_S) {
        this.dotAge[i] = Infinity;
        this.dots[i]!.setVisible(false);
        continue;
      }
      this.dotAge[i] = next;
      this.dots[i]!.setAlpha(this.wakeAlpha * (1 - next / WAKE_DOT_LIFETIME_S));
    }
  }

  private placeDot(x: number, y: number): void {
    if (this.dots.length === 0) return;
    const i = this.nextDot;
    this.nextDot = (i + 1) % this.dots.length;
    this.dotAge[i] = 0;
    this.dots[i]!.setPosition(x, y).setAlpha(this.wakeAlpha).setVisible(true);
  }

  destroy(): void {
    for (const s of this.sprites) s.destroy();
    for (const d of this.dots) d.destroy();
    this.sprites.length = 0;
    this.dots.length = 0;
  }
}
