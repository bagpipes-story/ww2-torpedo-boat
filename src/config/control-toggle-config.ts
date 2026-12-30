// 一時停止のまわりの丸（拡大・静音・倍速・全景）の見せ方と時間の倍率。ゲームの強さの値ではない（data/*.json には置かない）。何も import しない（tests が node で読む）。
// 静音と倍速は v0.8.3（ユーザーの要望 2026-11-23）。v0.13.18（ユーザーの要望 2026-12-30 と画面写しの赤い丸）: 拡大を一時停止の上・全景を下に足し、倍速は長押しで 3 倍。
// 置き場所: 一時停止を少し小さくし、上から右を回って下までの C の字の 1 つの円に並べる（ユーザーの指示 2026-11-23「一時停止も少し小さくしたり、添付の赤線のように配置すれば可能と思います」）。
// 丸は R27.84、当たりは丸より大きい円 R40.5（直径 81＝hud-layout の当たりの下限）。当たりの円は一時停止の当たり・互い・スティックの台座の当たりの円から 12 px 以上離し、丸の絵は燃料計の箱の下端 166 から 10 px 離す（tests/control-toggle-layout）。

/** 倍速の倍率: 1 フレームに世界を進める回数（固定ステップの幅は同じ＝1 ステップの物理と乱数は 1 倍と同じ）。押せば 2・長押しで 3。命中スローの間は 1 */
export const TIME_BOOST_FACTOR = 2;
export const TIME_BOOST_LONG_FACTOR = 3;
/** 長押しと数える ms（離さなくても、ここで 3 倍になる） */
export const CONTROL_TOGGLE_LONG_MS = 450;

export type ControlToggleKind = 'zoom' | 'silent' | 'fast' | 'pano';

/** 一時停止（ui-config の PAUSE_BUTTON_X・PAUSE_BUTTON_Y・R48 × 2/3。tests/hud-layout が照らし合わせる）と、その当たりの円の半径（丸より少し大きい。v0.13.18 で丸だけ 36 → 32） */
export const CONTROL_TOGGLE_PAUSE_X = 56;
export const CONTROL_TOGGLE_PAUSE_Y = 297;
export const CONTROL_TOGGLE_PAUSE_R = 32;
export const PAUSE_HIT_R = 37.8;
/** 衛星の丸の倍率（丸ボタン R48 の 0.58）・丸の半径・当たりの円の半径（直径 81＝hud-layout の MIN_HIT）・文字 px（「倍速\n2×」の 2 行が丸に収まる 16） */
export const CONTROL_TOGGLE_SCALE = 0.58;
export const CONTROL_TOGGLE_R = 27.84;
export const CONTROL_TOGGLE_HIT_R = 40.5;
export const CONTROL_TOGGLE_FONT_PX = 16;
/** 当たりの間（hud-layout と同じ 12） */
export const CONTROL_TOGGLE_GAP = 12;
/** 円の半径（隣の当たりの直径 + 間＝93。60° おきなら隣の中心までも同じ 93）と、1 つの円に入る数・隣との角度・外の円の隣との間 */
export const CONTROL_TOGGLE_RING0 = 2 * CONTROL_TOGGLE_HIT_R + CONTROL_TOGGLE_GAP;
export const CONTROL_TOGGLE_RING_CAP = 4;
export const CONTROL_TOGGLE_STEP_DEG = 60;
/** 文字（切っているとき・入れているとき。倍速は「2×」「3×」を足す） */
export const CONTROL_TOGGLE_LABELS: Readonly<Record<ControlToggleKind, { off: string; on: string; long?: string }>> = {
  zoom: { off: '拡大', on: '拡大' },
  silent: { off: '静音', on: '静音' },
  fast: { off: '倍速', on: '倍速\n2×', long: '倍速\n3×' },
  pano: { off: '全景', on: '全景' },
};
/** 入れている間の丸の色と濃さ（切っているときは無色・丸ボタンの濃さ 0.55）。静音は青緑（帰投の輪の色に寄せない）、倍速は琥珀（3 倍は橙）、拡大と全景は明るい青 */
export const CONTROL_TOGGLE_TINT: Readonly<Record<ControlToggleKind, number>> = { zoom: 0x7cc0ff, silent: 0x7fe0d0, fast: 0xffc060, pano: 0x7cc0ff };
export const CONTROL_TOGGLE_LONG_TINT = 0xff8a50;
export const CONTROL_TOGGLE_ON_ALPHA = 0.9;
/** 静音を入れている間のスティックの台座の色（台座の輪＝静音の上限が外側の限界になる印。テクスチャは同じ） */
export const STICK_SILENT_TINT = 0x7fe0d0;

/** ボタンの並び（上から。1 つ足すなら 1 行）: 鍵・文字・入れている間の色・入り切りを持つ InputState の鍵・追加パックで開くか */
export interface ControlToggleDef {
  kind: ControlToggleKind;
  labels: { off: string; on: string; long?: string };
  tint: number;
  flag: 'zoomOn' | 'silentOn' | 'fastOn' | 'panoOn';
  /** 'tap' は押すこと、'long' は長押しだけが追加パックで開く（config/pack-config） */
  pack?: 'tap' | 'long';
}
export const CONTROL_TOGGLES: readonly ControlToggleDef[] = [
  { kind: 'zoom', labels: CONTROL_TOGGLE_LABELS.zoom, tint: CONTROL_TOGGLE_TINT.zoom, flag: 'zoomOn' },
  { kind: 'silent', labels: CONTROL_TOGGLE_LABELS.silent, tint: CONTROL_TOGGLE_TINT.silent, flag: 'silentOn' },
  { kind: 'fast', labels: CONTROL_TOGGLE_LABELS.fast, tint: CONTROL_TOGGLE_TINT.fast, flag: 'fastOn', pack: 'long' },
  { kind: 'pano', labels: CONTROL_TOGGLE_LABELS.pano, tint: CONTROL_TOGGLE_TINT.pano, flag: 'panoOn', pack: 'tap' },
];

/** 追加パックが無い時: 丸の濃さ・錠の印の置き場（丸の中心から）と大きさ px・知らせの置き場（左端 x・中心 y）と字と出す ms */
export const CONTROL_LOCK = { alpha: 0.34, dx: 19, dy: -19, px: 20, noteX: 192, noteY: CONTROL_TOGGLE_PAUSE_Y, notePx: 18, noteMs: 2600 } as const;
export const CONTROL_LOCK_NOTE_JA = { pano: '全景は追加パックで使えます', fast: '3 倍速は追加パックで使えます' } as const;

export interface RingSpot {
  /** 中心（論理 px）・右の真横からの角度（度。下が正＝画面の y と同じ向き） */
  x: number;
  y: number;
  deg: number;
}

/**
 * n 個の衛星の中心（上から順）: 一時停止の中心から 60° おき・上下対称（4 個で真上から右を回って真下まで）。作るときに 1 回だけ呼ぶ（確保してよい）。
 * 5 個目は 1 つの円に入らない（左は画面の縁）＝足す時に置き方を決め直す
 */
export function controlToggleRing(n: number): RingSpot[] {
  if (n > CONTROL_TOGGLE_RING_CAP) throw new Error(`一時停止のまわりの丸は ${CONTROL_TOGGLE_RING_CAP} 個まで（${n} 個）`);
  const out: RingSpot[] = [];
  for (let i = 0; i < n; i++) {
    const deg = (i - (n - 1) / 2) * CONTROL_TOGGLE_STEP_DEG;
    const a = (deg * Math.PI) / 180;
    out.push({ x: CONTROL_TOGGLE_PAUSE_X + CONTROL_TOGGLE_RING0 * Math.cos(a), y: CONTROL_TOGGLE_PAUSE_Y + CONTROL_TOGGLE_RING0 * Math.sin(a), deg });
  }
  return out;
}
