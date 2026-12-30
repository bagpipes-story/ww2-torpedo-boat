// 魚雷のボタンを押している間の「いま離せば出る扇」（v0.13.20）: HUD が書き、海の上の線（systems/boat-marks）が読む。世界は読まない＝線を見ても撃っても同じ夜。Phaser 非依存。
// 逆向きの 1 つ（lock）: 照準の輪（見越し点の輪）が艇首の線と合っているか。海の側が書き、魚雷の盤が「今撃て」の金に使う（ui/pad-cues）。輪が閉じるのと盤が金になるのは同じ 1 つの判定。
export interface AimView {
  /** 押している（線を出す）・取り消しの所まで滑らせた */
  on: boolean;
  cancelled: boolean;
  /** 離せば出る本数と、隣どうしの間隔（度） */
  count: number;
  spacingDeg: number;
  /** 見越し点が出ていて、艇首の線がそこを通っていて、武装の距離より遠い */
  lock: boolean;
}
export const REGISTRY_KEY_AIM = 'hudAimView';
export const createAimView = (): AimView => ({ on: false, cancelled: false, count: 0, spacingDeg: 0, lock: false });

/** 艇首の線と見越し点の横のずれ m: これより小さければ合った・一度合えばここまでは合ったまま（ちらつき止め） */
export const LOCK_IN_M = 34;
export const LOCK_OUT_M = 42;
/** 武装の前の 100 m（torpedoes の arming と同じ。HUD の線の点線の長さ）に、艦の幅の余裕を足した距離。これより近い艦には「今撃て」を出さない */
export const LOCK_MIN_RANGE_M = 140;

/** 艇首の線が見越し点を通っているか。was は前のコマの答え */
export function reticleLock(dx: number, dy: number, headingDeg: number, was: boolean): boolean {
  const h = (headingDeg * Math.PI) / 180;
  const ahead = dx * Math.sin(h) - dy * Math.cos(h);
  const side = Math.abs(dx * Math.cos(h) + dy * Math.sin(h));
  return ahead > 0 && side < (was ? LOCK_OUT_M : LOCK_IN_M);
}
