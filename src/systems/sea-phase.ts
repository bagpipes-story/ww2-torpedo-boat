// 海の面の今の流れ（m）と見た目の時計（実秒）、模様の曲がりと明るさのむら。書くのは systems/sea-fx だけ・いつもの海（systems/sea-surface）と灯りの絵（照らされた海）が同じ式で読む＝灯りの中の波頭が外の波頭とつながる。見た目だけ。
// 曲がりは世界に固定した長い波（周期が模様の 1,024 m と割り切れない）＝引いた画面で同じうねりの形が並んで見えない。確保しない。
import { SEA_TILE_PERIOD_M } from '../config/sea-art-config';

export const seaPhase = { x: 0, y: 0, t: 0 };

const P = 1 / SEA_TILE_PERIOD_M;

/** 世界の点 → 海の絵の座標（0〜1 で 1 周期） */
export function seaU(x: number, y: number): number {
  return (x + seaPhase.x + 74 * Math.sin(x * 0.00231 + y * 0.00147 + 0.7) + 33 * Math.sin(y * 0.0049 - x * 0.0021 + 2.1)) * P;
}
export function seaV(x: number, y: number): number {
  return (y + seaPhase.y + 66 * Math.sin(y * 0.00263 - x * 0.00118 + 3.9) + 29 * Math.sin(x * 0.0046 + y * 0.0017 + 5.3)) * P;
}

/** 明るさのむら −1〜1（差し渡し 900〜2,500 m のゆるい斑） */
export function seaMood(x: number, y: number): number {
  return 0.44 * Math.sin(x * 0.0029 + y * 0.0013 + 1.1) + 0.33 * Math.sin(y * 0.0041 - x * 0.0017 + 4.2) + 0.23 * Math.sin(x * 0.0053 + y * 0.0044 + 2.6);
}
