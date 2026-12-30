// 右の盤の「今だ」の合図（v0.13.20。純粋＝tests/pad-cues）: 値（core/hud-view）と照準の判定（core/aim-view の lock・near）と任務の事情（ui/pad-hints）だけから、金の盤・金の縁・煙幕と［切替］の呼びかけ・断った時の秒を決める。確保しない。
// 金＝今撃て: 見越し点の輪が出ている出撃で、輪が合い、見えている艦が武装の距離より遠く「よく当たる距離」の内で、魚雷が撃てる時だけ。向きは合っているが遠い間は、盤は真鍮のまま金の細い縁だけ＝もっと寄れ
// （1 本ずつの試し撃ちで、内なら 13 本に 12 本・外は 3 本に 1 本ほどの命中）。輪の無い出撃と殴り込みではどちらも決して出さない＝それ自体が手がかりになるので。
// 煙幕の呼びかけ: 見つかった・照らされた瞬間に、使える時だけ約 2 秒・3 拍まで。盤が金の間と魚雷を押している間は控え、撃ち終えるか外れた時に鳴らす（呼ぶ盤は一度に 1 つ・親指は 1 本）。断った押し: 使えるまでの秒を親指の外に 0.8 秒。
import type { AimView } from '../core/aim-view';
import { STEALTH_FLARE, STEALTH_LIT, STEALTH_SEEN, SWITCH_NONE, type HudView } from '../core/hud-view';
import { SMOKE_QUIET, SMOKE_UNDER_GUNS, createPadHints, type PadHints } from './pad-hints';

export const CUES = { goldInS: 0.12, goldOutS: 0.18, flashS: 0.45, callS: 2, beats: 3, callGapS: 6, swapGapS: 8, denyS: 0.8 } as const;
const ANY = createPadHints();
/** 呼びかけの残り秒 → 拍 0〜1（3 拍で消える） */
function beat01(leftS: number): number {
  if (leftS <= 0) return 0;
  const s = Math.sin((leftS / CUES.callS) * Math.PI * CUES.beats);
  return s * s;
}

export class PadCues {
  /** 金の濃さ 0〜1 と、金になった瞬間の輪 1 → 0 */
  gold01 = 0;
  flash01 = 0;
  /** 向きは合っているが遠い: 金の細い縁 0〜1 */
  rim01 = 0;
  /** 煙幕・［切替］の呼びかけの残り秒と、断った時の秒を出しておく残り秒 */
  callS = 0;
  swapS = 0;
  denyS = 0;
  /** 今撃て（輪が合い、よく当たる距離の内） */
  ready = false;
  private wasSeen = false;
  private wasLit = false;
  /** 金の間に見つかった: 金が終わったら鳴らす */
  private owed = false;
  private quietS: number = CUES.callGapS;
  private swapWaitS = 0;
  private swapSquad = -2;
  private squad = -2;

  /** 煙幕・［切替］の拍 0〜1 */
  get call01(): number {
    return beat01(this.callS);
  }
  get swap01(): number {
    return beat01(this.swapS);
  }

  step(dt: number, v: HudView, aim: AimView, h: PadHints = ANY): void {
    const lined = aim.lock && v.torpOk && v.aboard > 0 && !Number.isNaN(v.enemyDeg);
    const ready = lined && aim.near;
    if (ready && !this.ready) this.flash01 = 1;
    this.ready = ready;
    this.gold01 = ramp(this.gold01, ready, dt);
    this.rim01 = ramp(this.rim01, lined && !ready, dt);
    this.flash01 = ready ? Math.max(0, this.flash01 - dt / CUES.flashS) : 0;
    this.denyS = Math.max(0, this.denyS - dt);
    this.smoke(dt, v, h.smoke, this.ready || aim.count > 0);
    this.swap(dt, v, h.swap);
  }

  /** wait は魚雷の番（金・押している）。見つかった瞬間か、間を置いて照らされた瞬間。乗り換えた先の隊がもう見つかっていても鳴らさない */
  private smoke(dt: number, v: HudView, rule: number, wait: boolean): void {
    const guns = rule === SMOKE_UNDER_GUNS;
    const lit = rule !== SMOKE_QUIET && (v.stealth === STEALTH_LIT || v.stealth === STEALTH_FLARE);
    const seen = guns || lit || (rule !== SMOKE_QUIET && v.stealth === STEALTH_SEEN);
    const free = v.smokeLeftS <= 0 && v.smokeCoolS <= 0;
    this.quietS += dt;
    this.callS = seen && free ? Math.max(0, this.callS - dt) : 0;
    if (!seen || !free || this.squad !== v.squadNo) this.owed = false;
    if (this.squad === v.squadNo && free && ((seen && !this.wasSeen) || (lit && !this.wasLit && this.quietS > CUES.callGapS))) this.owed = true;
    if (wait) {
      if (this.callS > 0) this.owed = true; // 金になった・押し始めたら引っ込め、後で鳴らし直す
      this.callS = 0;
    } else if (this.owed) {
      this.owed = false;
      this.callS = CUES.callS;
      this.quietS = 0;
    }
    this.squad = v.squadNo;
    this.wasSeen = seen;
    this.wasLit = lit;
  }

  /** 乗っている隊が隠れて、外にまだ隊がある: ［切替］を 3 拍、8 秒おきに（乗り換えたら数え直す） */
  private swap(dt: number, v: HudView, want: boolean): void {
    if (v.squadNo !== this.swapSquad) { // 乗り換えた先がもう隠れた隊なら、待たずにまた呼ぶ
      this.swapSquad = v.squadNo;
      this.swapS = this.swapWaitS = 0;
    }
    if (!want || v.nextSquad === SWITCH_NONE) {
      this.swapS = this.swapWaitS = 0;
      return;
    }
    if (this.swapS > 0) {
      this.swapS = Math.max(0, this.swapS - dt);
      if (this.swapS === 0) this.swapWaitS = CUES.swapGapS;
    } else if ((this.swapWaitS -= dt) <= 0) this.swapS = CUES.callS;
  }

  /** 断った押し */
  deny(): void {
    this.denyS = CUES.denyS;
  }
}
const ramp = (a: number, on: boolean, dt: number): number => (on ? Math.min(1, a + dt / CUES.goldInS) : Math.max(0, a - dt / CUES.goldOutS));
