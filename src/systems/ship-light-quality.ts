// 艦の光の描画を続けるか（絵だけ）: 切る口（?debug&noshiplight・作れない GPU）と、自動の切り下げ＝光の絵の艦が出ている間 1 コマが STEP_DOWN_MS より遅いまま STEP_DOWN_S 秒続いたら、
// その回の遊びの間は焼いた 1 枚の絵（鍵の絵）へ替える（保存しない＝次に開いた時はまた試す）。艦の出ていない画面でも同じだけ遅い端末（低電力モードの 30 コマなど）では替えない。Phaser に依らない。
import { STEP_DOWN_IDLE, STEP_DOWN_MS, STEP_DOWN_S } from '../config/ship-light-config';

export class ShipLightQuality {
  /** 焼いた 1 枚の絵で描く */
  flat = false;
  /** 艦の出ていない画面の 1 コマの ms（ゆっくり均した値） */
  private idle = 0;
  private lit = 0;
  private slow = 0;

  /** 1 コマ（deltaMs は本当の間・ships は光の絵で描いた艦の数） */
  frame(deltaMs: number, ships: number): void {
    if (this.flat || !(deltaMs > 0) || deltaMs > 250) return; // 裏へ回った・読み込みの 1 コマは数えない
    if (ships === 0) {
      this.idle = this.idle === 0 ? deltaMs : this.idle + (deltaMs - this.idle) * 0.05;
      return;
    }
    this.lit = this.lit === 0 ? deltaMs : this.lit + (deltaMs - this.lit) * 0.05;
    this.slow = this.lit > Math.max(STEP_DOWN_MS, this.idle * STEP_DOWN_IDLE) ? this.slow + deltaMs / 1000 : 0;
    if (this.slow > STEP_DOWN_S) this.flat = true;
  }
}
/** ゲームに 1 つ（pipeline が書き、道具が読む） */
export const shipLightQuality = new ShipLightQuality();
