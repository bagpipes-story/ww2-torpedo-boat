// 戦闘の画面だけが読む値（v0.13.20）: 世界がもう知っていて、今までの HUD が出していなかった物の写し。世界へは何も書かない・乱数も引かない＝世界は 1 ビットも同じ。型と作り方だけ（Phaser 非依存）。
// 隠すべき事は入れない: 走っている魚雷が不発か・外れと決まったか（resolved）は出さない。命中までの秒は「撃った時に目で見えていた艦との会合点まで」だけ（見えていなければ NaN）。
/** 当てた・沈めた相手の艦種（名は ui/hud-stamp が言葉にする） */
export const TARGET_DESTROYER = 0;
export const TARGET_TRANSPORT = 1;
export const TARGET_BATTLESHIP = 2;
export const TARGET_HEAVY_CRUISER = 3;
export const TARGET_LIGHT_CRUISER = 4;
export const TARGET_TENDER = 5;
export const TARGET_BARGE = 6;
export const TARGET_FLAGSHIP = 7;

export interface HudTelemetry {
  /** 機銃の弾倉: 残り・1 弾倉の発数（0 は弾倉の無い砲）・交換の進み 0〜1（NaN は交換していない） */
  magLeft: number;
  magMax: number;
  reload01: number;
  /** 消火の進み 0〜1（燃えていて押している間。ほかは 0） */
  douse01: number;
  /** 走っている魚雷の数と、先頭の群が狙った点に着くまでの実秒（分からなければ NaN・着く頃を過ぎれば 0） */
  running: number;
  runLeftS: number;
  /** 撃った本数の累計 */
  fired: number;
  /** 自艇を照らしている艦の方位（度。照らされていなければ NaN） */
  litDeg: number;
  /** 被弾の通し番号と、撃った側の方位（度。分からなければ NaN） */
  hurtSeq: number;
  hurtDeg: number;
  /** 見失うまでの残り 0〜1（見えている艦があれば 1・見つかっていなければ 0） */
  hold01: number;
  /** 命中・撃沈の通し番号と、相手（TARGET_*）・命中の何本目／沈む本数 */
  hitSeq: number;
  hitKind: number;
  hitN: number;
  hitOf: number;
  sinkSeq: number;
  sinkKind: number;
  /** 速力帯の境と全速（kt。舵輪の輪）・静音の上限 */
  stopKt: number;
  silentKt: number;
  cruiseKt: number;
  maxKt: number;
}

export function createHudTelemetry(): HudTelemetry {
  return {
    magLeft: 0, magMax: 0, reload01: NaN, douse01: 0, running: 0, runLeftS: NaN, fired: 0, litDeg: NaN, hurtSeq: 0, hurtDeg: NaN, hold01: 0,
    hitSeq: 0, hitKind: 0, hitN: 0, hitOf: 0, sinkSeq: 0, sinkKind: 0, stopKt: 0, silentKt: 1, cruiseKt: 2, maxKt: 3,
  };
}

/** 方位（度。北 0・時計回り） */
export const bearingDeg = (dx: number, dy: number): number => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;

/** 撃った魚雷の「あと何秒」: 撃った時に見えていた艦があれば会合の秒を覚え、同じ斉射の残りは足さない */
export class RunClock {
  private fired = 0;
  private etaAtS = NaN;
  private lastFireS = -Infinity;
  leftS = NaN;

  /** 毎フレーム: 撃った累計・走っている数・世界の秒・今撃てば着くまでの実秒（見えている艦が無ければ NaN） */
  step(fired: number, running: number, nowS: number, etaS: number): void {
    if (fired > this.fired) {
      // 前の群がまだ走っていても、新しい斉射（2 秒より後）が「今の関心」
      if (nowS - this.lastFireS > 2 || Number.isNaN(this.etaAtS)) this.etaAtS = nowS + etaS;
      this.lastFireS = nowS;
      this.fired = fired;
    }
    if (running === 0) this.etaAtS = NaN;
    this.leftS = Number.isNaN(this.etaAtS) ? NaN : Math.max(0, this.etaAtS - nowS);
  }
}
