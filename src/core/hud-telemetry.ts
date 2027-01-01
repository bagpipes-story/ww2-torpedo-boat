// 戦闘の画面だけが読む値（v0.13.20）: 世界がもう知っていて、今までの HUD が出していなかった物の写し。世界へは何も書かない・乱数も引かない＝世界は 1 ビットも同じ。型と作り方だけ（Phaser 非依存）。
// 隠すべき事は入れない: 走っている魚雷が不発か・外れと決まったか（resolved）は出さない。命中までの秒は「撃った時に目で見えていた艦との会合点まで」だけ（見えていなければ NaN）。
/** 当てた・沈めた相手の艦種（名は ui/stamp が言葉にする） */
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
  /** 見失うまでの残り 0〜1（見えている艦があれば 1・見つかっていなければ 0） */
  hold01: number;
  /** 命中・撃沈の通し番号と、相手（TARGET_*）・命中の何本目／沈む本数 */
  hitSeq: number;
  hitKind: number;
  hitN: number;
  hitOf: number;
  sinkSeq: number;
  sinkKind: number;
  /** 命中・撃沈の所（世界の m。印を爆発のそばに出す） */
  hitX: number; hitY: number; sinkX: number; sinkY: number;
  /** 撃沈の印の大きさ（1 大きい・0 小さい＝大発と、殴り込みでほかの隊が沈めた護衛） */
  sinkBig: number;
  /** 味方の艦（殴り込みの友軍艦・僚艇・揚陸の輸送船）が沈み始めた通し番号と、艦種（TARGET_*）・場所（世界の m）。敵の撃沈とは別の印（ui/loss-stamp） */
  lossSeq: number; lossKind: number; lossX: number; lossY: number;
  /** 走っている魚雷が狙った艦: 今も目で見えていて沈んでいない間だけ真、その世界の点 */
  aimOn: boolean; aimX: number; aimY: number;
  /** 自艇への砲弾・爆弾の命中の通し番号と、撃った側の方位（度。分からなければ NaN）。波・火・座礁は数えない */
  hurtSeq: number; hurtDeg: number;
  /** 浅瀬の速さの上限を守り続ける間（一度警告が出てから、入って出るか、艇首がよそを向いて 3 秒たつまで。core/reef-watch） */
  reef: boolean;
  /** その浅瀬が、まだ今の艇首の先にある（偽なら輪だけ残し、急かさない） */
  reefNear: boolean;
  /** 落ちてくる爆弾が狙う点（海の上の輪）の方位（度。落ちていなければ NaN）: 曲がれの矢印は、投下の瞬間にこの反対の側へ決まる（ui/turn-cue） */
  bombDeg: number;
  /** 速力帯の境と全速（kt。舵輪の輪）・静音の上限 */
  silentKt: number;
  cruiseKt: number;
  maxKt: number;
}

export function createHudTelemetry(): HudTelemetry {
  return {
    magLeft: 0, magMax: 0, reload01: NaN, douse01: 0, running: 0, runLeftS: NaN, fired: 0, litDeg: NaN, hold01: 0,
    hitSeq: 0, hitKind: 0, hitN: 0, hitOf: 0, sinkSeq: 0, sinkKind: 0, hitX: 0, hitY: 0, sinkX: 0, sinkY: 0, sinkBig: 1, lossSeq: 0, lossKind: 0, lossX: 0, lossY: 0, aimOn: false, aimX: 0, aimY: 0, hurtSeq: 0, hurtDeg: NaN, bombDeg: NaN, reef: false, reefNear: false, silentKt: 1, cruiseKt: 2, maxKt: 3,
  };
}

/** 米PT・S ボート（名は印に出さない＝任務ごとに違う） */
export const TARGET_PT = 8;
/** 味方の僚艇（us_01。沈没の印だけ） */
export const TARGET_ESCORT = 9;

/** 味方の艦が沈み始めた */
export function tellLoss(t: HudTelemetry, kind: number, x: number, y: number): void {
  t.lossSeq++;
  t.lossKind = kind;
  t.lossX = x;
  t.lossY = y;
}

/** 方位（度。北 0・時計回り） */
export const bearingDeg = (dx: number, dy: number): number => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;

/** 撃った魚雷の「あと何秒」: 撃った時に見えていた艦があれば会合の秒を覚え、同じ斉射の残りは足さない */
export class RunClock {
  private fired = 0;
  private etaAtS = NaN;
  private lastFireS = -Infinity;
  leftS = NaN;
  /** 覚えている撃った累計（これより増えたフレームが「撃った瞬間」） */
  get count(): number { return this.fired; }
  /** 新しい斉射で狙いを取り直した回（呼ぶ側が「狙った艦」を覚え直す） */
  shots = 0;

  /** 毎フレーム: 撃った累計・走っている数・世界の秒・今撃てば着くまでの実秒（見えている艦が無ければ NaN） */
  step(fired: number, running: number, nowS: number, etaS: number): void {
    if (fired > this.fired) {
      // 前の群がまだ走っていても、新しい斉射（2 秒より後）が「今の関心」
      if (nowS - this.lastFireS > 2 || Number.isNaN(this.etaAtS)) {
        this.etaAtS = nowS + etaS;
        this.shots++;
      }
      this.lastFireS = nowS;
      this.fired = fired;
    }
    if (running === 0) this.etaAtS = NaN;
    this.leftS = Number.isNaN(this.etaAtS) ? NaN : Math.max(0, this.etaAtS - nowS);
  }
}
