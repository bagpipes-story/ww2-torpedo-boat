// 「拡大」と「全景」（v0.13.18。ユーザーの要望 2026-12-30）の見せ方の定数。カメラと印だけ＝ゲームの強さの値ではない（見える距離・見つかる距離・敵の動きは同じ）。
// 全景は海域の全部を、親指とボタンに隠れない真ん中の所に収める（左下はスティック・右下は兵装・上は HUD の行）。
import { padsLeftX } from './hud-dial-config';

/** 見方: ふだん・カメラの本当の真ん中で見る（拡大と、戻る間）・全景。systems/battle-view が書き、画面外マーカー（ui/marker-view）が読む */
export const VIEW_NORMAL = 0;
export const VIEW_FREE = 1;
export const VIEW_PANO = 2;
export interface CameraView {
  mode: number;
  /** カメラの真ん中 − 自艇（m） */
  dx: number;
  dy: number;
}

/** 拡大の論理のズーム（ふだん 0.75＝data の camera_zoom_default の 2 倍と、長押しの 3 倍。ユーザーの指定 2026-12-30「拡大はワンタップで2倍、0.5秒長押しで3倍」） */
export const VIEW_ZOOM = 1.5;
export const VIEW_ZOOM_LONG = 2.25;
/** 全景を収める所（論理 px）: 左＝スティックの台座の右・右＝機銃の丸の左・上＝任務の行の下・下 */
export const VIEW_PANO_LEFT = 325;
export const VIEW_PANO_TOP = 150;
export const VIEW_PANO_BOTTOM = 708;
/** 横に長い海域は、舵輪と盤の間のこの高さの中の真ん中に */
export const VIEW_PANO_CLEAR_H = 391;
/** 全景・拡大から戻る間、カメラがふだんの点へこの距離 m まで近づいたら、端の印をふだんの見方に戻す */
export const VIEW_SETTLED_M = 30;

export interface PanoFrame {
  /** 論理のズームと、カメラの中心 m */
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}
/** 海域 bw × bh m の全部が収まるズームとカメラの中心（W × H は論理の画面） */
export function panoFrame(bw: number, bh: number, W: number, H: number): PanoFrame {
  const right = padsLeftX(W) - 8;
  const w = right - VIEW_PANO_LEFT;
  const h = VIEW_PANO_BOTTOM - VIEW_PANO_TOP;
  const zoom = Math.min(w / bw, h / bh);
  const cx = (VIEW_PANO_LEFT + right) / 2;
  const cy = VIEW_PANO_TOP + Math.max(bh * zoom, VIEW_PANO_CLEAR_H) / 2;
  return { zoom, x: bw / 2 - (cx - W / 2) / zoom, y: bh / 2 - (cy - H / 2) / zoom };
}

/**
 * 全景の間だけ、小さく写る船と機に付ける印（systems/view-marks）: 長さ px ＝ base ＋ 実寸 m × perM。船の絵が画面でこれより長ければ付けない。
 * 自艇は own 倍で、脈打つ輪も。色は 敵＝赤・味方＝青・自艇＝白（絵の決めと同じ）
 */
export const VIEW_MARK = {
  base: 12.5, perM: 0.07, own: 1.35, fade: 0.2,
  enemy: 0xff6a5e, friend: 0x74b8ff, self: 0xffffff,
  ringPx: 17, ringGrow: 0.5, ringS: 1.4,
} as const;
/** 海の上の名札（systems/view-labels）: このズームより寄れば画面での大きさを止め、これより引けば隠す。自分で画面の大きさに合わせる字に付ける名前 */
export const VIEW_LABEL_MAX_ZOOM = 1.1;
export const VIEW_LABEL_MIN_ZOOM = 0.45;
export const VIEW_FIXED_NAME = 'view-fixed';
/** 同じく大きさは自分で合わせ、盤の下に入る時は消える前に横へ滑ってよける名（jp_03 の隠れ場所）／艇の下に付く名で、下に切れるなら艇の上へ回る（僚艇・隼艇） */
export const VIEW_SLIDE_NAME = 'view-slide';
export const VIEW_FLIP_NAME = 'view-flip';
export const viewLabelScale = (zoom: number): number => (zoom > VIEW_LABEL_MAX_ZOOM ? VIEW_LABEL_MAX_ZOOM / zoom : zoom < VIEW_LABEL_MIN_ZOOM ? 0 : 1);
/** 自艇のまわりの太い輪（jp_03 の操作中の隊・殴り込みの乗っている隊）は、寄るほど薄く（拡大の 2 倍で 0.63・3 倍で 0.34）＝船を隠さない */
export const viewRingFade = (zoom: number): number => (zoom > VIEW_LABEL_MAX_ZOOM ? (VIEW_LABEL_MAX_ZOOM / zoom) ** 1.5 : 1);
/** 輪の付いた隊（操作中・乗っている・狙われた）の番号の、艇から字の足までの px: 輪の線が字に掛からない所＝輪のすぐ上。寄って輪が大きい時は輪の中（ふだんの base） */
export const ringNumberPx = (ringPx: number, base: number, textPx: number): number => (ringPx < base || ringPx > base + textPx * 1.2 + 4 ? base : ringPx + 1);
/** 端の印を全景の間は物の所に立てる: 矢印の先から物まで px */
export const VIEW_PIN = { gapPx: 17 } as const;
