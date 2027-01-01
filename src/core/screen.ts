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
  const land = innerWidth >= innerHeight;
  const long = Math.max(screenW, screenH);
  const short = Math.min(screenW, screenH);
  const d = (land ? short : long) - innerHeight;
  if (d >= SHORT_VIEW_MIN && d <= SHORT_VIEW_MAX) return d;
  // 横で、長い辺の側が足りないこともある（v0.13.20 IP2。2026-12-31 の画面写しの形は、幅 793・余白 0 で起動した時の物）。窓で開ける iPad では数えない
  const dx = land && isNotchedPhone(screenW, screenH) ? long - innerWidth : 0;
  return dx >= SHORT_VIEW_MIN && dx <= SHORT_VIEW_MAX ? dx : 0;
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

/** 縦で起動した時、ページの高さが画面の長辺よりこれ以下だけ足りないなら、横にした時の幅は画面の長辺と見なす（CSS px。ホーム画面のアプリの短く開いた分・Safari のツールバー） */
const LONG_SIDE_GAP_MAX = 160;
/**
 * 横持ちにした時、真ん中を safe-area の真ん中に置いたまま左右へ広げられる幅（CSS px。v0.13.19）。横で起動すれば今の幅（左右の safe-area が違う端末は狭い側に合わせる）。
 * 縦で起動した時は画面の長辺（window.screen は向きにも起動直後のずれにも依らない）
 */
export function fullLandscapeWidth(innerWidth: number, innerHeight: number, ins: Insets, screenW: number, screenH: number): number {
  if (innerWidth >= innerHeight) return Math.max(1, innerWidth - Math.abs(ins.left - ins.right));
  const long = Math.max(screenW, screenH);
  return long > innerHeight && long - innerHeight <= LONG_SIDE_GAP_MAX ? long : innerHeight;
}

/** 左右へはみ出して描く海の幅の下限（刻みの切り捨ての残りでは広げない）・上限（論理 px・片側） */
export const BLEED_MIN = 8;
export const BLEED_MAX = 200;
/** HUD の枠（論理幅 logicalW）の左右へ、safe-area の下まで描く幅（論理 px・片側。端に細い黒が残らないよう切り上げ）。safe-area の無い端末は 0＝今までの画面 */
export function bleedFor(fullW: number, height: number, logicalW: number, logicalH: number): number {
  const d = ((logicalH * fullW) / Math.max(1, height) - logicalW) / 2;
  return d < BLEED_MIN ? 0 : Math.min(BLEED_MAX, Math.ceil(d));
}

/** 上下に細い黒い帯を残すより、HUD の枠をノッチの余白へこれだけ入れる（片側。CSS px。v0.13.20 IP2）。余白は 44〜68 でノッチそのものより広い＝10 入ってもノッチに掛からない */
const NOTCH_OVER_MAX = 10;
/**
 * ゲームの枠（#game。CSS px）: bleed が 0 なら今までの枠（safe-area の内側）。あれば HUD の枠が safe-area に収まる倍率のまま、左右へ bleed ずつ広い枠を同じ真ん中に置く
 * （画面の外へ出た分は切れる＝起動の時の見積もりが外れても、HUD がノッチに掛かることは無い）
 */
export function gameBoxFor(innerWidth: number, innerHeight: number, ins: Insets, logicalW: number, logicalH: number, bleed: number): ScreenBox {
  const safe = screenBoxFor(innerWidth, innerHeight, ins);
  if (bleed <= 0) return safe;
  const kh = safe.height / logicalH;
  const k = logicalW * kh <= safe.width + 2 * NOTCH_OVER_MAX ? kh : Math.min(safe.width / logicalW, kh);
  const width = (logicalW + 2 * bleed) * k;
  const height = logicalH * k;
  return { left: safe.left + (safe.width - width) / 2, top: safe.top + (safe.height - height) / 2, width, height };
}

/**
 * 覚えておく横持ちの寸法（CSS px。v0.13.20 IP1）: 落ち着いた横持ちで測った画面の長い辺・短い辺と、左右・上の safe-area。
 * 実機の画面写し（2026-12-31）: 起動の瞬間の値だけで形を決めると、iOS がまだ正しくない値を返した時（ノッチの余白が片側だけ・縦の値のまま）に、四方に黒い枠の残る形のまま最後まで遊ぶことになった。
 * 2 枚目（2027-01-01）: 枠の位置は、横に開いた画面に縦の余白（上 68・左右 0）が残ったまま決めた形か、高さが 68 短い画面で決めた形の計算とぴったり同じ（どちらも同じ形になる）
 */
export interface LandMemo { long: number; short: number; left: number; right: number; top: number }
/** ノッチの余白と見なす下限（CSS px） */
const NOTCH_MIN = 20;
/** 余白がまだ読めない時のノッチの見積もり（画面の長い辺の割合。実機は 59／852 と 68／852 の間＝どちらでも黒い枠は数 px） */
const NOTCH_GUESS = 0.075;
/** ノッチのある iPhone か（画面の長い辺が短い辺の 2 倍を超える電話はみなノッチか Dynamic Island がある。iPad と SE の形は違う） */
export const isNotchedPhone = (screenW: number, screenH: number): boolean => Math.min(screenW, screenH) < 600 && Math.max(screenW, screenH) > 2 * Math.min(screenW, screenH);
/**
 * ノッチのある iPhone のホーム画面のアプリの、横持ちの寸法（v0.13.20 IP2）: 起動の瞬間の innerWidth・innerHeight に依らず、画面の大きさ（向きにもずれにも依らない）とノッチの余白だけから決める。
 * ノッチの余白は縦では上・横では左右に同じ値で出る＝回転の途中で縦の値のまま・片側だけでも、一番大きい物がその値。まだ 0 なら見積もる
 */
export function phoneLandscape(ins: Insets, screenW: number, screenH: number): LandMemo | null {
  if (!isNotchedPhone(screenW, screenH)) return null;
  const long = Math.max(screenW, screenH);
  const most = Math.max(ins.top, ins.left, ins.right);
  const notch = most >= NOTCH_MIN ? most : Math.round(long * NOTCH_GUESS);
  return { long, short: Math.min(screenW, screenH), left: notch, right: notch, top: 0 };
}
/**
 * 横に開いたノッチのある iPhone の余白を、横の形に直す（v0.13.20 IP2）: 横ではノッチは左右に同じ値・上は 0。回転の直後は縦の値（上だけ）や片側だけのことがあり、そのまま使うと枠が上下に縮む。
 * 縦に開いている時・ほかの端末はそのまま
 */
export function settledInsets(innerWidth: number, innerHeight: number, ins: Insets, screenW: number, screenH: number): Insets {
  if (innerWidth <= innerHeight || !isNotchedPhone(screenW, screenH)) return ins;
  const notch = Math.max(ins.top, ins.left, ins.right);
  return { top: 0, right: notch, bottom: ins.bottom, left: notch };
}
/** ノッチのある iPhone の横持ちの余白として筋が通るか（縦の余白〔上だけ〕や、まだ 0 の値は違う） */
const notchSeen = (m: LandMemo): boolean => !isNotchedPhone(m.long, m.short) || (m.left >= NOTCH_MIN && m.right >= NOTCH_MIN && m.top < m.left);
/** 測ってよい横持ちか: 画面の長い辺と短い辺いっぱいに開いていて、左右の余白が揃っていて（回転の途中は片側だけのことがある）、ノッチの余白が横の形で出ている */
export function landMemoOf(innerWidth: number, innerHeight: number, ins: Insets, screenW: number, screenH: number): LandMemo | null {
  const long = Math.max(screenW, screenH);
  const short = Math.min(screenW, screenH);
  if (innerWidth !== long || innerHeight !== short || long === short || ins.left !== ins.right) return null;
  const m = { long, short, left: ins.left, right: ins.right, top: ins.top };
  return notchSeen(m) ? m : null;
}
/** 保存した字から（壊れている・別の画面の物・あり得ない値は null） */
export function parseLandMemo(text: string | null, screenW: number, screenH: number): LandMemo | null {
  if (text === null) return null;
  try {
    const m = JSON.parse(text) as Partial<LandMemo> | null;
    const ok = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
    if (!m || m.long !== Math.max(screenW, screenH) || m.short !== Math.min(screenW, screenH)) return null;
    if (!ok(m.left, 120) || !ok(m.right, 120) || !ok(m.top, 60)) return null;
    const v = { long: m.long, short: m.short, left: m.left, right: m.right, top: m.top };
    return notchSeen(v) ? v : null; // v0.13.20 IP1 が覚えた「縦の余白のまま」の値もここで捨てる
  } catch {
    return null;
  }
}
/** 覚えた寸法から、横持ちの枠の大きさ（論理幅を決める）と、左右の safe-area の下まで広げた幅 */
export const landscapeOfMemo = (m: LandMemo): { width: number; height: number; full: number } => ({
  width: m.long - m.left - m.right, height: m.short - m.top, full: m.long - Math.abs(m.left - m.right),
});

/** 黒い枠がこれより広ければ、形が外れている（CSS px。左右・上下の合計）。ノッチの余白が数 px 違うだけの差では読み直さない */
const BLACK_X_MAX = 28;
const BLACK_Y_MAX = 14;
/** 今の形（論理の幅・高さ・左右のはみ出し）を、この横持ちの画面に置くと黒い枠が残るか。画面の形そのもので残る分（16:9 より太い・2.2:1 より細長い）は数えない */
export function shapeMisfits(m: LandMemo, w: number, h: number, bleed: number, best: { w: number; bleed: number }): boolean {
  const ins = { left: m.left, right: m.right, top: m.top, bottom: 0 };
  const black = (lw: number, lb: number): [number, number] => {
    const b = gameBoxFor(m.long, m.short, ins, lw, h, lb);
    const k = Math.min(b.width / (lw + 2 * lb), b.height / h);
    return [Math.max(0, m.long - (lw + 2 * lb) * k), Math.max(0, m.short - m.top - h * k)];
  };
  const [x, y] = black(w, bleed);
  const [bx, by] = black(best.w, best.bleed);
  return x - bx > BLACK_X_MAX || y - by > BLACK_Y_MAX;
}
