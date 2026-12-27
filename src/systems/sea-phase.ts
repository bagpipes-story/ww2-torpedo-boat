// 海の面の今の姿（全部見た目だけ）: 流れ（m）・見た目の時計（実秒）・世界の広さ・空の光の照り返し。書くのは systems/sea-fx だけ・いつもの海と灯りの絵（systems/sea-pipeline）が同じ値で読む＝灯りの中の波頭が外の波頭とつながる。
// 模様の曲がりと明るさのむら・照り返しの帯の形の式は GLSL の側（systems/sea-shader）。
import { DAY_GLADE_TINT, MOON_GLADE_TINT } from '../config/water-art-config';

export const seaPhase = {
  x: 0,
  y: 0,
  t: 0,
  /** 世界の幅と高さの半分 m（海の外＝岸へ、灯りに照らされた海がなめらかに消える） */
  halfW: 1e6,
  halfH: 1e6,
  /** 海の外に陸が見える世界（岸の帯のある任務）。灯りは陸の上に波の無い淡い光だけを残す */
  land: false,
  /** 月の照り返し（画面に固定した斜めの帯の中だけ波頭が青白く光る）と、朝の光（画面の全部の波頭。右寄りが明るい）の濃さと色 */
  moonA: 0,
  moonRgb: MOON_GLADE_TINT,
  dayA: 0,
  dayRgb: DAY_GLADE_TINT,
};
