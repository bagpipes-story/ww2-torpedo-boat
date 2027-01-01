// 見つかり方の段の落ち着かせ（v0.13.20。純粋。tests/stealth-calm）: 探照灯と照明弾の光は 1 フレームだけ当たる・外れることがある（殴り込みの艦は 0.5 秒ごとに狙いを選び直す）＝そのまま出すと
// 「発見された！」と「照射中！」が点滅する。照らされた・照明弾は続けて 0.12 秒、戻すのは 0.6 秒続いてから。見つかった・外れたはそのまま（世界の 8 秒の覚えがある）。見た目だけ。
// 煙幕も同じ: 張りながら曲がると、艇が一番新しい煙の玉の先へ 0.1 秒だけ出る＝「煙幕の中」と見つかる距離の数が毎秒 2 回点滅する。煙で切れた後は 0.6 秒続けて出てから（数も煙の中の値のまま）。
// 乗っている艇が替わったら（view の seat）、その艇の今の段をそのまま出す＝前の隊の「照射中！」を引きずらない。
import { STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SAFE, STEALTH_SEEN, STEALTH_SMOKE, type HudView } from './hud-view';

const UP_S = 0.12;
const DOWN_S = 0.6;
const bright = (s: number): boolean => s === STEALTH_LIT || s === STEALTH_FLARE;

export class StealthCalm {
  private shown = -1;
  private raw = -1;
  private rawS = 0;
  private litDeg = NaN;
  private seat = NaN;
  /** 煙で線が切れていた最後からの秒と、その時の見つかる距離 */
  private clearS = Infinity;
  private smokedM = 0;

  /** view の段と照らす光の方位を、出す値に書き替える（場面が書いた後・計器が読む前）。dt は実秒 */
  step(v: HudView, dt: number): void {
    const s = v.stealth;
    if (v.seat !== this.seat) {
      this.seat = v.seat;
      this.shown = this.raw = s;
      this.rawS = 0;
      this.litDeg = v.litDeg;
      this.clearS = Infinity;
    }
    this.rawS = s === this.raw ? this.rawS + dt : 0;
    this.raw = s;
    if (!Number.isNaN(v.litDeg)) this.litDeg = v.litDeg;
    if (bright(s)) {
      if (this.shown !== s && this.rawS < UP_S) v.stealth = bright(this.shown) ? this.shown : STEALTH_SEEN;
    } else if (s === STEALTH_SEEN && bright(this.shown) && this.rawS < DOWN_S) v.stealth = this.shown;
    this.smoke(v, dt);
    this.shown = v.stealth;
    v.litDeg = this.shown === STEALTH_LIT ? this.litDeg : NaN;
  }

  private smoke(v: HudView, dt: number): void {
    if (v.smoked) {
      this.clearS = 0;
      this.smokedM = v.detectM;
      return;
    }
    this.clearS += dt;
    if (this.clearS >= DOWN_S) return;
    const quiet = v.stealth === STEALTH_SAFE || v.stealth === STEALTH_NEAR;
    if (!quiet && v.stealth !== STEALTH_SEEN && !bright(v.stealth)) return; // 敵がいなくなった・空からの目
    v.smoked = true;
    v.detectM = Math.min(v.detectM, this.smokedM);
    if (quiet) v.stealth = STEALTH_SMOKE;
  }
}
