// 画面外の目標（敵の駆逐艦・帰投地点）の方向と距離を画面端に出すマーカー（docs/02 §6.5・§6.7）。
// v0.3.0 で target-marker を一般化: テクスチャ・ラベルの接頭辞・距離の刻み・ラベルの上下・上端の余白を指定する。
// §7: 位置は transform だけ動かし、距離テキストは刻みが変わったときだけ setText。
// v0.6.6（隼艇の矢印）: 任意の矢印の色 tint、出ている間の点（読むだけ）と nudge（縁に沿ってずらす。ui/marker-separation。次の refresh が方位どおりに戻す）。
// v0.6.6 レビュー ux:ux-1: 任意の hideMargin（「画面の内なら隠す」の余白。ui/edge-marker-screen）と refresh の drawn（目標の絵が出ていなければ画面の内でも縁へ）。省けば今のまま。
// v0.6.11 S5: setPrefix（ラベルの名を替える。空襲下の退避の「第4隊 N m」「西の壕 N m」＝ui/evac-markers。替えたときだけ次の refresh で組み直す）。呼ばなければ今のまま。
// v0.6.11 S8b: 任意の labelInset（ラベルを画面の枠の左右の内側この px に収める。左の縁の矢印の下の「西の壕 1200 m」が W 1280 で画面の外へ 4 px 出た）。省けば今のまま。
// v0.8.5 S5: writeBoxes（矢印とラベルの今の箱。ui/pause-cluster が一時停止の塊を避けるのに読む）。呼ばなければ今のまま。
// v0.13.18: 全景の間（ui/marker-view の VIEW_PANO）は縁でなく物の所に立てる（矢印が物を指し、字に距離）。その間 isShown は偽＝縁に沿ったずらし（ほかの印・角・一時停止の塊）を受けない。
// v0.8.5 IP5: setArrowScale（矢印の大きさの倍率。砲台の印が撃った時に膨らむ＝ui/rescue-markers。変わった時だけ setScale）。呼ばなければ今のまま。
// v0.13.20: 絵は HUD の 1 枚の絵（印の形＝種類ごと・数字）で描き、置き場は ui/marker-field（方向のまま、画面の本当の縁に近い空いた所）。字（Text）は作らない＝名の代わりに形と色。
// 縁に沿ったずらし（nudge・moveTo）は置き場の規則が引き受けるので何もしない（呼ぶ側の古い規則はそのまま残っている）。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, TEXTURE_KEYS } from '../config/game-config';
import { VIEW_PIN } from '../config/view-config';
import { NUM_M, NUM_S } from '../config/hud-atlas-config';
import { INK_BLUE, INK_IVORY, INK_RED, INK_SAND, INK_WHITE } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { radToDeg } from '../core/units';
import { markerOnScreen } from './edge-marker-screen';
import { createMarkerSlot } from './marker-field';
import { markerHostOf, type MarkerHost } from './marker-host';
import { viewIsPano, viewOffX, viewOffY, type MarkerCam } from './marker-view';
import { edgeLabelBox, type MutableRect } from './pause-cluster';

/** 印の形（assets/hud-icons-signs の名）。色は形でなく ink で */
export type MarkerSign = 'ship' | 'boat' | 'plane' | 'home' | 'battery' | 'radar' | 'buoy' | 'star' | 'cave' | 'relay' | 'coast' | 'wake';

export interface EdgeMarkerOptions {
  textureKey: string;
  /** 「敵」「帰投」など（v0.13.20 からは出さない。道具が読む名） */
  labelPrefix: string;
  /** 距離表示の刻み m */
  stepM: number;
  labelAbove: boolean;
  /** 距離の刻みを切り上げる（帰投地点: 輪の縁までの距離なので、輪の外で 0 m と出さない）。既定は四捨五入 */
  roundUp?: boolean;
  /** 上端の余白（「画面の内なら隠す」の判定だけに使う） */
  topMargin: number;
  color?: string;
  tint?: number;
  /** 「画面の内なら隠す」の判定の余白 px（全辺。隼艇は 0＝本当の画面の矩形）。省略は 40 */
  hideMargin?: number;
  labelInset?: number;
  /** 全景の間は出さない（v0.13.18。岸の矢印と、隊の番号がある殴り込みの隊） */
  hideInPano?: boolean;
  /** 印の形と色（省略は絵の鍵から: 赤い三角＝艦・青＝家・砂＝岸） */
  sign?: MarkerSign;
  ink?: number;
  /** 形の代わりの番号（殴り込みの隊） */
  num?: number;
}

/** 印の大きさ: 台の半径と、箱（真ん中から上・下・左右の最小） */
const UP = 27;
const DOWN = 37;
const HALF_W = 25;
const HIDE_MARGIN = 40;

export class EdgeMarker implements HudDrawable {
  private readonly host: MarkerHost | undefined;
  private readonly f: { badge: HudFrame; arrow: HudFrame; sign: HudFrame; m: HudFrame; glow: HudFrame } | null = null;
  private readonly ink: number;
  private readonly isHome: boolean;
  private visible = false;
  /** 全景の間、物の所に立っている */
  private pinned = false;
  private readonly slot = createMarkerSlot();
  /** 場所を移っている間は薄く（盤の上を横切って見えない） */
  private moveA = 1;
  private mx = 0;
  private my = 0;
  private deg = 0;
  private meters = 0;
  private arrowK = 1;
  private highlight: { readonly tint: number; readonly text: string } | null = null;
  /** 距離を出す（殴り込みは乗り換え先の隊だけ） */
  showM = true;

  constructor(scene: Phaser.Scene, private readonly opts: EdgeMarkerOptions) {
    this.host = markerHostOf(scene);
    const home = opts.textureKey === TEXTURE_KEYS.homeMarker;
    const coast = opts.textureKey === TEXTURE_KEYS.coastMarker;
    this.ink = opts.ink ?? (home ? INK_BLUE : coast ? INK_SAND : INK_RED);
    const sign: MarkerSign = opts.sign ?? (home ? 'home' : coast ? 'coast' : 'ship');
    this.isHome = sign === 'home';
    if (!this.host) return;
    const pen = this.host.layer.pen;
    this.f = { badge: pen.frameOf('badge'), arrow: pen.frameOf('arrow'), sign: pen.frameOf(sign), m: pen.unitOf(NUM_M, 'm'), glow: pen.frameOf('glow') };
    this.host.layer.addUnder(this);
  }

  /**
   * 毎フレーム。目標の相対位置（m）を論理画面座標に写し、画面内なら隠し、画面外なら縁に置く。show=false（視程外・沈没後）なら隠す。distM を渡せば距離にそれを使う（帰投地点は輪の縁まで）。
   * drawn=false（目標の絵が出ていない）なら画面の内でも縁に置く（v0.6.6）。distOx/distOy は distM を渡さない時の距離の原点のずれ（v0.6.11 S8）
   */
  refresh(dx: number, dy: number, show: boolean, t: MarkerCam, distM?: number, drawn = true, distOx = 0, distOy = 0): void {
    if (!show || Number.isNaN(dx)) {
      this.visible = false;
      return;
    }
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const sx = (dx - viewOffX(t)) * t.cameraZoom;
    const sy = (dy - viewOffY(t)) * t.cameraZoom;
    this.pinned = viewIsPano(t);
    const dist = distM ?? Math.hypot(dx + distOx, dy + distOy);
    this.meters = (this.opts.roundUp ? Math.ceil(dist / this.opts.stepM) : Math.round(dist / this.opts.stepM)) * this.opts.stepM;
    if (this.pinned) {
      this.visible = !this.opts.hideInPano;
      this.mx = cx + sx;
      this.my = cy + sy - VIEW_PIN.gapPx - 24;
      this.deg = 180;
      return;
    }
    const hide = this.opts.hideMargin ?? HIDE_MARGIN;
    if (drawn && markerOnScreen(sx, sy, cx, cy, hide, hide, hide)) {
      this.visible = false;
      return;
    }
    this.deg = radToDeg(Math.atan2(sx, -sy));
    const k = this.isHome && this.host?.goHome ? 1.3 : 1;
    const digits = this.meters >= 1000 ? 4 : 3;
    const halfW = Math.max(HALF_W, this.showM ? (digits * 10.3 + 16) / 2 : 0) * k;
    const at = this.host ? this.host.field.place(sx, sy, halfW, UP * k, (this.showM ? DOWN : UP) * k, this.slot) : null;
    const nx = at ? at.x : cx + sx;
    const ny = at ? at.y : cy + sy;
    // 置き場が替わった時に跳ばない（出たばかりの印はすぐその場所に）
    const gap = Math.abs(nx - this.mx) + Math.abs(ny - this.my);
    const ease = this.visible && gap < 260 ? 0.3 : 1;
    this.moveA = ease === 1 ? 1 : 1 - 0.7 * Math.min(1, Math.max(0, gap - 14) / 40);
    this.mx += (nx - this.mx) * ease;
    this.my += (ny - this.my) * ease;
    this.visible = true;
  }

  draw(p: HudPen): void {
    if (!this.visible || !this.f || !this.host) {
      this.slot.on = false;
      return;
    }
    p.alpha = this.pinned ? 1 : this.moveA;
    const { f } = this;
    const x = this.mx;
    const y = this.my;
    const ink = this.highlight ? this.highlight.tint : this.ink;
    const loud = this.isHome && this.host.goHome;
    const k = loud ? 1.3 : 1;
    if (loud) p.img(f.glow, x, y, ink, 0.45 + 0.35 * Math.sin(this.host.t * 4.5), 1.5);
    const a = (this.deg * Math.PI) / 180;
    const R = 25 * k * this.arrowK;
    p.img(f.arrow, x + Math.sin(a) * R, y - Math.cos(a) * R, ink, 1, 0.78 * k * this.arrowK, this.deg);
    p.img(f.badge, x, y, ink, 1, k);
    if (this.opts.num !== undefined) p.num(NUM_M, this.opts.num, x - p.numWidth(NUM_M, this.opts.num) / 2, y, INK_IVORY);
    else p.img(f.sign, x, y, ink === INK_RED ? 0xffa398 : ink, 1, 0.5 * k);
    if (!this.showM) return;
    const size = loud ? NUM_M : NUM_S;
    const w = p.numWidth(size, this.meters) + f.m.w * (loud ? 1 : 0.84);
    const r = p.num(size, this.meters, x - w / 2, y + 30 * k, loud ? INK_WHITE : INK_IVORY);
    p.img(f.m, r + f.m.w * 0.42, y + 30 * k + 2, INK_IVORY, 0.8, loud ? 1 : 0.84);
  }

  setPrefix(prefix: string): void {
    this.opts.labelPrefix = prefix;
  }
  get isShown(): boolean { return this.visible && !this.pinned; }
  get shownX(): number { return this.mx; }
  get shownY(): number { return this.my; }
  /** 出している距離（道具が読む） */
  get text(): string { return this.visible ? `${this.opts.labelPrefix} ${this.meters} m` : ''; }
  get labelWidth(): number { return HALF_W * 2; }

  /** 印の今の箱（ui/pause-cluster が読む。置き場が塊を避けるので、いつも掛からない） */
  writeBoxes(arrow: MutableRect, label: MutableRect): void {
    edgeLabelBox(this.mx, this.my, false, HALF_W * 2, DOWN, label);
    edgeLabelBox(this.mx, this.my, true, HALF_W * 2, UP, arrow);
  }
  setArrowScale(k: number): void {
    this.arrowK = k;
  }
  /** 色をひとときだけ替える（v0.13.9 殴り込みの旗艦の印。null で元の色） */
  setHighlight(color: { readonly tint: number; readonly text: string } | null): void {
    this.highlight = color;
  }
  moveTo(_x: number, _y: number): void {
    // 置き場（ui/marker-field）が重なりを避ける
  }
  nudge(_dx: number, _dy: number): void {
    // 同じ
  }

  destroy(): void {
    this.visible = false;
    this.host?.layer.remove(this);
  }
}
