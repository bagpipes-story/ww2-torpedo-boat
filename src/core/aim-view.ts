// 魚雷のボタンを押している間の「いま離せば出る扇」（v0.13.20）: HUD が書き、海の上の線（systems/boat-marks）が読む。世界は読まない＝線を見ても撃っても同じ夜。Phaser 非依存。
export interface AimView {
  /** 押している（線を出す）・取り消しの所まで滑らせた */
  on: boolean;
  cancelled: boolean;
  /** 離せば出る本数と、隣どうしの間隔（度） */
  count: number;
  spacingDeg: number;
  /** 見越し点（出ている出撃だけ）に艇首の線が合っていて、今撃てる（海の上の照準の輪と同じ決め＝systems/torpedo-marks が書く）。武装の前の 100 m の内は偽 */
  locked: boolean;
}
export const REGISTRY_KEY_AIM = 'hudAimView';
export const createAimView = (): AimView => ({ on: false, cancelled: false, count: 0, spacingDeg: 0, locked: false });
