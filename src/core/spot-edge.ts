// 見つかった瞬間・照らされた瞬間の決め（v0.13.20。純粋。tests/spot-edge）: 計器の値（core/hud-view）の段が変わった時だけ 1 回。海の上の赤い輪と「発見された！」（systems/boat-marks）が使う。
// 別の艇に乗った時（view の seat が変わる＝［切替］・隊長艇の交代）は、その艇の今の様子から始める＝もう見つかっている隊へ替えても「今見つかった」と言わない。確保しない。
import { STEALTH_LIT, stealthHot, type HudView } from './hud-view';

export class SpotEdge {
  /** 見つかった回の通し番号 */
  seq = 0;
  /** この 1 回の step で: 見つかった・照らされた・別の艇に乗った */
  spotted = false;
  lit = false;
  boarded = false;
  private wasHot = false;
  private wasLit = false;
  private seat = NaN;
  private gapS = 0;

  /** gapS は次に「見つかった」と言えるまでの秒・dt は実秒 */
  step(v: HudView, gapS: number, dt: number): void {
    const hot = stealthHot(v.stealth);
    const lit = v.stealth === STEALTH_LIT;
    this.boarded = !Number.isNaN(this.seat) && v.seat !== this.seat;
    this.seat = v.seat;
    if (this.boarded) {
      this.wasHot = hot;
      this.wasLit = lit;
    }
    this.gapS -= dt;
    this.lit = lit && !this.wasLit;
    this.spotted = hot && !this.wasHot && this.gapS <= 0;
    if (this.spotted) {
      this.gapS = gapS;
      this.seq++;
    }
    this.wasHot = hot;
    this.wasLit = lit;
  }
}
