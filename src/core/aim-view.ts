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
  /** その上で、艦が「よく当たる距離」goodM m の内（goodM は data の命中率の帯から。0 は決めない＝いつも偽） */
  near: boolean;
  goodM: number;
}
export const REGISTRY_KEY_AIM = 'hudAimView';
export const createAimView = (): AimView => ({ on: false, cancelled: false, count: 0, spacingDeg: 0, lock: false, near: false, goodM: 0 });

/** 艇首の線と見越し点の横のずれ m: これより小さければ合った・一度合えばここまでは合ったまま（ちらつき止め） */
export const LOCK_IN_M = 34;
export const LOCK_OUT_M = 42;
/** 武装の前の距離 m（HUD の線の点線の長さ。data の torpedo_launch.arming_distance_m と同じ値＝tests/pad-cues が照らす）と、艦の幅の余裕を足した距離。これより近い艦には「今撃て」を出さない */
export const ARM_M = 100;
export const LOCK_MIN_RANGE_M = ARM_M + 40;
/** よく当たる距離から出たとするまでの余裕（縁で点滅しない） */
const NEAR_OUT = 1.04;
/** 狙いの距離 m がよく当たる距離の内か。was は前のコマの答え */
export const reticleNear = (distM: number, goodM: number, was: boolean): boolean => distM <= goodM * (was ? NEAR_OUT : 1);

/** よく当たる距離 m（hit_rate_model.json の kpi_by_range の、有利な射点の帯 400〜800 yd の外の端）。帯が無ければ 0 */
export const goodShotM = (bands: readonly { readonly band: string; readonly range_m_max: number }[]): number => bands.find((b) => b.band === '400-800yd')?.range_m_max ?? 0;

/** 艇首の線が見越し点を通っているか。was は前のコマの答え */
export function reticleLock(dx: number, dy: number, headingDeg: number, was: boolean): boolean {
  const h = (headingDeg * Math.PI) / 180;
  const ahead = dx * Math.sin(h) - dy * Math.cos(h);
  const side = Math.abs(dx * Math.cos(h) + dy * Math.sin(h));
  return ahead > 0 && side < (was ? LOCK_OUT_M : LOCK_IN_M);
}
