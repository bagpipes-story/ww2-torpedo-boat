// 見つかり方の段の落ち着かせ（v0.13.20。純粋。tests/stealth-calm）: 探照灯と照明弾の光は 1 フレームだけ当たる・外れることがある（殴り込みの艦は 0.5 秒ごとに狙いを選び直す）＝そのまま出すと
// 「発見された！」と「照射中！」が点滅する。照らされた・照明弾は続けて 0.12 秒、戻すのは 0.6 秒続いてから。見つかった・外れたはそのまま（世界の 8 秒の覚えがある）。見た目だけ。
// 乗っている艇が替わったら（view の seat）、その艇の今の段をそのまま出す＝前の隊の「照射中！」を引きずらない。
import { STEALTH_FLARE, STEALTH_LIT, STEALTH_SEEN, type HudView } from './hud-view';

const UP_S = 0.12;
const DOWN_S = 0.6;
const bright = (s: number): boolean => s === STEALTH_LIT || s === STEALTH_FLARE;

export class StealthCalm {
  private shown = -1;
  private raw = -1;
  private rawS = 0;
  private litDeg = NaN;
  private seat = NaN;

  /** view の段と照らす光の方位を、出す値に書き替える（場面が書いた後・計器が読む前）。dt は実秒 */
  step(v: HudView, dt: number): void {
    const s = v.stealth;
    if (v.seat !== this.seat) {
      this.seat = v.seat;
      this.shown = this.raw = s;
      this.rawS = 0;
      this.litDeg = v.litDeg;
    }
    this.rawS = s === this.raw ? this.rawS + dt : 0;
    this.raw = s;
    if (!Number.isNaN(v.litDeg)) this.litDeg = v.litDeg;
    if (bright(s)) {
      if (this.shown !== s && this.rawS < UP_S) v.stealth = bright(this.shown) ? this.shown : STEALTH_SEEN;
    } else if (s === STEALTH_SEEN && bright(this.shown) && this.rawS < DOWN_S) v.stealth = this.shown;
    this.shown = v.stealth;
    v.litDeg = this.shown === STEALTH_LIT ? this.litDeg : NaN;
  }
}
