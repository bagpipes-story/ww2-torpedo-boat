// 右の盤の「今だ」の合図（v0.13.20。純粋＝tests/pad-cues）: 値（core/hud-view）と照準の判定（core/aim-view の lock）だけから、金の盤・煙幕の呼びかけ・断った時の秒を決める。確保しない。
// 金＝今撃て: 見越し点の輪が出ている出撃で、輪が合い、見えている艦が武装の距離より遠く、魚雷が撃てる時だけ（輪の無い出撃と殴り込みでは決して出さない＝それ自体が手がかりになるので）。
// 煙幕の呼びかけ: 見つかった・照らされた瞬間に、使える時だけ約 2 秒・3 拍まで。断った押し: 使えるまでの秒を親指の外に 0.8 秒。
import type { AimView } from '../core/aim-view';
import { STEALTH_FLARE, STEALTH_LIT, STEALTH_SEEN, type HudView } from '../core/hud-view';

export const CUES = { goldInS: 0.12, goldOutS: 0.18, flashS: 0.45, callS: 2, beats: 3, callGapS: 6, denyS: 0.8 } as const;

export class PadCues {
  /** 金の濃さ 0〜1 と、金になった瞬間の輪 1 → 0 */
  gold01 = 0;
  flash01 = 0;
  /** 煙幕の呼びかけの残り秒と、断った時の秒を出しておく残り秒 */
  callS = 0;
  denyS = 0;
  /** 今撃て（輪が合っている） */
  ready = false;
  private wasSeen = false;
  private wasLit = false;
  private quietS: number = CUES.callGapS;
  private squad = -2;

  /** 煙幕の拍 0〜1（3 拍で消える） */
  get call01(): number {
    if (this.callS <= 0) return 0;
    const s = Math.sin((this.callS / CUES.callS) * Math.PI * CUES.beats);
    return s * s;
  }

  step(dt: number, v: HudView, aim: AimView): void {
    const ready = aim.lock && v.torpOk && v.aboard > 0 && !Number.isNaN(v.enemyDeg);
    if (ready && !this.ready) this.flash01 = 1;
    this.ready = ready;
    this.gold01 = ready ? Math.min(1, this.gold01 + dt / CUES.goldInS) : Math.max(0, this.gold01 - dt / CUES.goldOutS);
    this.flash01 = ready ? Math.max(0, this.flash01 - dt / CUES.flashS) : 0;
    this.denyS = Math.max(0, this.denyS - dt);
    this.smoke(dt, v);
  }

  /** 見つかった瞬間か、間を置いて照らされた瞬間。乗り換えた先の隊がもう見つかっていても鳴らさない */
  private smoke(dt: number, v: HudView): void {
    const lit = v.stealth === STEALTH_LIT || v.stealth === STEALTH_FLARE;
    const seen = lit || v.stealth === STEALTH_SEEN;
    const free = v.smokeLeftS <= 0 && v.smokeCoolS <= 0;
    this.quietS += dt;
    this.callS = seen && free ? Math.max(0, this.callS - dt) : 0;
    if (this.squad === v.squadNo && free && ((seen && !this.wasSeen) || (lit && !this.wasLit && this.quietS > CUES.callGapS))) {
      this.callS = CUES.callS;
      this.quietS = 0;
    }
    this.squad = v.squadNo;
    this.wasSeen = seen;
    this.wasLit = lit;
  }

  /** 断った押し */
  deny(): void {
    this.denyS = CUES.denyS;
  }
}
