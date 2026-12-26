// 画面の枠と論理幅の計算（v0.5.1 実機 1 回目）。Phaser・DOM 非依存（測った値を受け取って計算するだけ。DOM を読むのは config/screen-fit.ts）。
// 論理座標は高さ 720 で固定し、幅を端末の横持ちの縦横比に合わせて広げる（16:9 より細長い iPhone で、横に黒帯を出さず海を広く見せる）。
// HUD は GAME_WIDTH からの位置で並んでいるので、幅が変わっても右端・中央に付いてくる。

/** safe-area（CSS px）。左右はノッチと角丸、上はステータスバー、下はホームバー */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** ゲームの枠（CSS px。fixed の左上と大きさ） */
export interface ScreenBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 今の向きの枠: 画面（innerWidth × innerHeight）から左右と上の safe-area を引く。下（ホームバー）は引かない
 * （海はホームバーの下まで描く。下端の操作はタップと中央寄りのスティックだけで、上向きのスワイプから始まらない）。
 */
export function screenBoxFor(innerWidth: number, innerHeight: number, ins: Insets): ScreenBox {
  return {
    left: ins.left,
    top: ins.top,
    width: Math.max(1, innerWidth - ins.left - ins.right),
    height: Math.max(1, innerHeight - ins.top),
  };
}

/** ホーム画面のアプリの不具合で足りない高さと数える範囲（CSS px）: 縦の上の帯は iPhone で 20〜62。これより小さい差は端数、大きい差はキーボードなど別のわけ */
const SHORT_VIEW_MIN = 18;
const SHORT_VIEW_MAX = 90;
/**
 * iOS のホーム画面のアプリで、ページの高さが画面より何 px 足りないか（v0.13.13。足りていれば 0）。iOS は開いた時に縦の上の帯の分だけ短い高さを返すことがある
 * （実機の画面写し 2026-12-25: 横の 393 px が 334 px で、下に 59 px の黒い帯）。screen の幅と高さは向きに依らない＝短い辺と長い辺で見る
 */
export function shortViewPx(innerWidth: number, innerHeight: number, screenW: number, screenH: number): number {
  const full = innerWidth >= innerHeight ? Math.min(screenW, screenH) : Math.max(screenW, screenH);
  const d = full - innerHeight;
  return d >= SHORT_VIEW_MIN && d <= SHORT_VIEW_MAX ? d : 0;
}

/**
 * 横持ちにしたときの枠の幅と高さ（論理幅を決めるため）。縦持ちで起動したとき（ホーム画面は縦）は、
 * 横にしたときの左右の safe-area を縦の上の safe-area（ノッチ・Dynamic Island の幅。iPhone では横の左右と同じ値）と見なして見積もる。
 */
export function landscapeSize(innerWidth: number, innerHeight: number, ins: Insets): { width: number; height: number } {
  if (innerWidth >= innerHeight) {
    const b = screenBoxFor(innerWidth, innerHeight, ins);
    return { width: b.width, height: b.height };
  }
  return { width: Math.max(1, innerHeight - ins.top * 2), height: Math.max(1, innerWidth) };
}

/**
 * 論理幅: 高さ logicalHeight のまま横持ちの縦横比に合わせる。step 刻みに切り捨て（枠より少しでも横長にしない＝上下がはみ出さない）、
 * [minWidth, maxWidth] に収める（16:9 より太い画面は従来どおり 1280 で左右に黒帯）
 */
export function logicalWidthFor(width: number, height: number, logicalHeight: number, minWidth: number, maxWidth: number, step: number): number {
  const long = Math.max(width, height);
  const short = Math.max(1, Math.min(width, height));
  const raw = Math.floor((logicalHeight * long) / short / step) * step;
  return Math.min(maxWidth, Math.max(minWidth, raw));
}

/**
 * 描画スケール（v0.7.0 IP3。game-config の RENDER_SCALE の式を純粋な関数に）: 「FIT で表示される CSS px / 論理 px」× min(dpr, dprCap)。下限 1。
 * canvas の画素（論理 × スケールの 2 乗）が maxPixels を超えるなら超えない所まで下げる（iOS Safari の canvas の面積の上限 16,777,216 px。下限 1 が優先）。
 * dpr ≤ 2 の端末は v0.6.11 までの式（max(1, fit × dpr)）とビット同一（下げるのは上限を超える時だけ）
 */
export function renderScaleFor(fitW: number, fitH: number, logicalW: number, logicalH: number, dpr: number, dprCap: number, maxPixels: number): number {
  const fit = Math.min(fitW / logicalW, fitH / logicalH);
  const k = Math.max(1, fit * Math.min(dpr || 1, dprCap));
  if (logicalW * logicalH * k * k <= maxPixels) return k;
  return Math.max(1, Math.sqrt(maxPixels / (logicalW * logicalH)));
}
