// 浅瀬の速さの上限を守り続ける間（v0.13.20。純粋。tests/reef-watch）: 世界の警告（core/shallows の APPROACHING）は、上限まで落とした瞬間に消える＝守った途端に「ここまで」の輪が消え、また速めて座礁していた。
// HUD だけの覚え: 一度警告が出てから、浅瀬へ入って出るか、艇首が浅瀬からそれて 3 秒たつまで、舵輪の琥珀の輪を出しておく。世界には何も書かない・確保しない。
// 艇首の先にもう無い間（near が偽）は、輪は残っても「超えている」と赤く急かさない・板もすぐ静まる（逃げるために速めてよい。ui/hud-view-mission）。
import { SHALLOW_APPROACHING, SHALLOW_GROUNDED, SHALLOW_INSIDE } from './shallows';

/** 艇首が浅瀬からそれて、輪を消すまでの秒 */
export const REEF_AWAY_S = 3;

export class ReefWatch {
  /** 輪を出しておく */
  on = false;
  /** 浅瀬が今の艇首の先（keepM の内）にある */
  near = false;
  private inside = false;
  private awayS = 0;

  /** state は core/shallows の SHALLOW_*・aheadM は艇首の先の浅瀬までの m（無ければ Infinity）・keepM はこれより遠ければ「先に無い」・dt は実秒 */
  step(state: number, aheadM: number, keepM: number, dt: number): boolean {
    const near = (this.near = aheadM <= keepM);
    if (state === SHALLOW_GROUNDED) this.on = this.inside = false; // 終わり（板が言う）
    else if (state === SHALLOW_APPROACHING || state === SHALLOW_INSIDE) {
      this.on = true;
      this.inside = state === SHALLOW_INSIDE;
      this.awayS = 0;
    } else if (this.inside) {
      this.inside = false;
      this.on = near; // 抜けた。先にまだ別の浅瀬があれば続ける
      this.awayS = 0;
    } else if (this.on) {
      this.awayS = near ? 0 : this.awayS + dt;
      if (this.awayS >= REEF_AWAY_S) this.on = false;
    }
    return this.on;
  }
}
