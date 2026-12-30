// 画面の縁の印（docs/02 §6.5・§6.7）: 画面の外の物の向きと距離。v0.13.20 から絵は HUD の 1 枚の絵（丸い台・形＝種類ごと・数字）で描き、置き場は ui/marker-field
// （自艇から物の方へ伸ばした線が、押す物のすぐ外の通り道に当たる所。空いた所が無ければ出さない）。字（Text）は作らない＝名の代わりに形、数字は印の色（敵の赤・家と味方の青・レーダーの緑）。
// 目標の点の写しはカメラの本当の真ん中から（ui/marker-view）＝画面に写っている物（左右の余りの海も）には出さない。境で出たり消えたりしないよう、出ている間は少し内へ入るまで残す（HIDE_KEEP）。全景の間は縁でなく物の所に立てる。
// 魚雷が走っている間、狙った艦が画面の外なら距離の代わりに着くまでの秒を金で（runS）。その艦に当たった瞬間は印が金に光る（flash）。砲台は撃った時に矢印が膨らむ（setArrowScale。ui/rescue-markers）。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, TEXTURE_KEYS } from '../config/game-config';
import { VIEW_PIN } from '../config/view-config';
import { NUM_M, NUM_S } from '../config/hud-atlas-config';
import { INK_BLUE, INK_GOLD, INK_IVORY, INK_RED, INK_SAND } from '../config/hud-ink-config';
import { PIN } from '../config/hud-sea-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { radToDeg } from '../core/units';
import { markerOnScreen, sideSeenPx } from './edge-marker-screen';
import { createMarkerSlot } from './marker-field';
import { markerHostOf, type MarkerHost } from './marker-host';
import { viewIsPano, viewOffX, viewOffY, type MarkerCam } from './marker-view';

/** 印の形（assets/hud-icons-signs の名）。色は形でなく ink で */
type MarkerSign = 'ship' | 'boat' | 'barge' | 'plane' | 'home' | 'battery' | 'radar' | 'buoy' | 'star' | 'cave' | 'relay' | 'coast';

export interface EdgeMarkerOptions {
  /** 印の種類（色と形の既定: 赤い三角＝艦・青＝家・砂＝岸） */
  textureKey: string;
  /** 「敵」「帰投」など（v0.13.20 からは出さない。道具が読む名） */
  labelPrefix: string;
  /** 距離表示の刻み m と、切り上げるか（帰投地点: 輪の縁までの距離なので、輪の外で 0 m と出さない）。既定は四捨五入 */
  stepM: number;
  roundUp?: boolean;
  /** 「画面の内なら隠す」の判定の余白 px（全辺。隼艇は 0＝本当の画面の矩形）。省略は 40 */
  hideMargin?: number;
  /** 全景の間は出さない（v0.13.18。岸の矢印と、隊の番号がある殴り込みの隊） */
  hideInPano?: boolean;
  /** 印の形と色（省略は種類から） */
  sign?: MarkerSign;
  ink?: number;
  /** 形の代わりの番号（殴り込みの隊・jp_03 の狙われた隊） */
  num?: number;
}

/** 「画面の内なら隠す」の余白（輪の付いた物＝帰投・中継と、岸。ui/radar-marker も同じ値で輝点を選ぶ） */
export const HIDE_MARGIN = 40;
/** 艦の印は、船体の真ん中が画面の外へこれだけ出てから（敵も味方も、まだ半分見えている艦の上に印を重ねない）・小さい艇と機は端に来たら */
export const HULL_OUT = -40;
export const SMALL_OUT = -6;
/** 出ている印は、物が境からこれだけ内へ入るまで残す（論理 px） */
const HIDE_KEEP = 24;
/** 出し始め（任務の頭はカメラがまだ動いている）と、空いた所が無くて譲った後に待つ秒（印どうしが 1 つの所を取り合って点滅しない） */
const REST = { start: 0.5, room: 0.7 } as const;
/** 出る・消える速さと、場所へ寄る速さ（1 秒あたり） */
const FADE = 13;
const EASE = 20;
/** 魚雷が当たった瞬間の金の光の秒 */
const FLASH_S = 1.3;
/** 帰る段の家の印の倍 */
const LOUD_K = 1.28;
/** その矢じりの先まで（画面の縁から印の真ん中まで） */
const LOUD_EDGE = 46;

export class EdgeMarker implements HudDrawable {
  private readonly host: MarkerHost | undefined;
  private readonly f: { badge: HudFrame; arrow: HudFrame; sign: HudFrame; m: HudFrame; glow: HudFrame } | null = null;
  private readonly ink: number;
  private readonly isHome: boolean;
  private visible = false;
  private a = 0;
  /** 前に描いた時計 */
  private drawnT = 0;
  /** 全景の間、物の所に立っている */
  private pinned = false;
  /** 矢印が下を向く＝距離は印の上に（矢印の先に字が掛からない）。行きと帰りで違う境 */
  private over = false;
  private readonly slot = createMarkerSlot();
  /** 場所を大きく移る間は薄く（跳んで見えない） */
  private moveA = 1;
  /** 形の代わりの番号（−1 は形） */
  private num: number;
  private movedT = 0;
  /** この時計までは出さない（REST） */
  private backT: number = REST.start;
  private mx = 0;
  private my = 0;
  private deg = 0;
  private meters = 0;
  private arrowK = 1;
  private highlight: { readonly tint: number; readonly text: string } | null = null;
  /** 距離を出す（殴り込みの隊は番号だけ） */
  showM = true;
  /** 印の大きさの倍（乗り換え先でない隊は小さく静かに） */
  size = 1;
  /** 走っている魚雷がこの艦に着くまでの秒（NaN は無し。画面の外の間は距離の代わりに金で） */
  runS = NaN;
  private flashT = -Infinity;

  constructor(scene: Phaser.Scene, private readonly opts: EdgeMarkerOptions) {
    this.host = markerHostOf(scene);
    const home = opts.textureKey === TEXTURE_KEYS.homeMarker;
    const coast = opts.textureKey === TEXTURE_KEYS.coastMarker;
    this.ink = opts.ink ?? (home ? INK_BLUE : coast ? INK_SAND : INK_RED);
    const sign: MarkerSign = opts.sign ?? (home ? 'home' : coast ? 'coast' : 'ship');
    this.isHome = sign === 'home';
    this.num = opts.num ?? -1;
    if (!this.host) return;
    const pen = this.host.layer.pen;
    this.f = { badge: pen.frameOf('badge'), arrow: pen.frameOf('arrow'), sign: pen.frameOf(sign), m: pen.unitOf(NUM_M, 'm'), glow: pen.frameOf('glow') };
    this.host.layer.addUnder(this);
  }

  /**
   * 毎フレーム。目標の相対位置（m）を論理画面座標に写し、画面内なら隠し、画面外なら縁に置く。show=false（視程外・沈没後）なら隠す。distM を渡せば距離にそれを使う（帰投地点は輪の縁まで）。
   * drawn=false（目標の絵が出ていない）なら画面の内でも縁に置く（v0.6.6）
   */
  refresh(dx: number, dy: number, show: boolean, t: MarkerCam, distM?: number, drawn = true): void {
    if (!show || Number.isNaN(dx)) {
      this.visible = false;
      return;
    }
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const sx = (dx - viewOffX(t)) * t.cameraZoom;
    const sy = (dy - viewOffY(t)) * t.cameraZoom;
    this.pinned = viewIsPano(t);
    const dist = distM ?? Math.hypot(dx, dy);
    this.meters = (this.opts.roundUp ? Math.ceil(dist / this.opts.stepM) : Math.round(dist / this.opts.stepM)) * this.opts.stepM;
    if (this.pinned) {
      this.visible = !this.opts.hideInPano;
      this.mx = cx + sx;
      this.my = cy + sy - VIEW_PIN.gapPx - 24;
      this.moveA = 1;
      this.deg = 180;
      this.over = true;
      return;
    }
    const hide = (this.opts.hideMargin ?? HIDE_MARGIN) + (this.visible ? HIDE_KEEP : 0);
    if (drawn && markerOnScreen(sx, sy, cx + sideSeenPx(sy), cy, hide, hide, hide)) {
      this.visible = false;
      return;
    }
    const k = this.loud ? LOUD_K : this.size;
    const digits = this.meters >= 1000 ? 4 : 3;
    const half = Math.max(PIN.half, this.showM ? (digits * 10.3 + 16) / 2 : 0) * k;
    const { host } = this;
    if (host) {
      const bx = host.field.boatX;
      const by = host.field.boatY;
      this.deg = radToDeg(Math.atan2(cx + sx - bx, by - (cy + sy)));
      const fall = -Math.cos((this.deg * Math.PI) / 180);
      this.over = fall > (this.over ? 0.3 : 0.5);
      const text = this.showM ? PIN.down : PIN.downBare;
      if (!host.field.place(cx + sx, cy + sy, half, (this.over ? Math.max(PIN.up, text) : PIN.up) * k, (this.over ? PIN.downBare + 6 : text) * k, this.slot)) {
        this.visible = false; // 空いた所が無い: 向きは舵輪の縁に出ている
        this.backT = host.t + REST.room;
        return;
      }
      if (!this.visible && host.t < this.backT) return;
      const nx = host.field.out.x;
      const ny = host.field.out.y;
      const gap = Math.abs(nx - this.mx) + Math.abs(ny - this.my);
      const jump = !this.visible || this.a < 0.05 || gap > 200;
      if (jump) this.a = Math.min(this.a, 0.05); // 遠くへは滑らず、消えて出る
      this.moveA = jump ? 1 : 1 - 0.6 * Math.min(1, Math.max(0, gap - 16) / 50);
      const e = jump ? 1 : Math.min(1, Math.max(0, host.t - this.movedT) * EASE);
      this.mx += (nx - this.mx) * e;
      this.my += (ny - this.my) * e;
      this.movedT = host.t;
    }
    this.visible = true;
  }

  private get loud(): boolean {
    return this.isHome && this.host !== undefined && this.host.goHome;
  }

  draw(p: HudPen): void {
    if (!this.f || !this.host) return;
    this.a += ((this.visible ? 1 : 0) - this.a) * Math.min(1, Math.max(0, this.host.t - this.drawnT) * FADE);
    this.drawnT = this.host.t;
    if (!this.visible) {
      this.slot.on = false;
      if (this.a < 0.04) {
        this.a = 0;
        return;
      }
    }
    p.alpha = this.a * (this.pinned ? 1 : this.moveA);
    const { f, loud } = this;
    // 大きい家の印は矢じりが画面の縁で切れない所まで内へ
    const x = loud ? Math.min(GAME_WIDTH - LOUD_EDGE, Math.max(LOUD_EDGE, this.mx)) : this.mx;
    const y = loud ? Math.max(LOUD_EDGE, this.my) : this.my;
    const hit = Math.max(0, 1 - (this.host.t - this.flashT) / FLASH_S);
    const ink = this.highlight ? this.highlight.tint : hit > 0.35 ? INK_GOLD : this.ink;
    const k = loud ? LOUD_K : this.size;
    if (this.size < 1) p.alpha *= 0.82;
    if (loud) p.img(f.glow, x, y, ink, 0.4 + 0.3 * Math.sin(this.host.t * 4.5), 1.4);
    if (hit > 0) {
      p.img(f.glow, x, y, INK_GOLD, 0.95 * hit, 1.5);
      p.arc(x, y, 20 + 30 * (1 - hit), 3 + 5 * hit, 0, 360, INK_GOLD, 0.9 * hit, undefined, true);
    }
    const a = (this.deg * Math.PI) / 180;
    const R = 25 * k * this.arrowK;
    p.img(f.arrow, x + Math.sin(a) * R, y - Math.cos(a) * R, ink, 1, 0.78 * k * this.arrowK, this.deg);
    p.img(f.badge, x, y, ink, 1, k);
    const soft = ink === INK_RED ? 0xffa398 : ink;
    if (this.num >= 0) p.num(NUM_M, this.num, x - (p.numWidth(NUM_M, this.num) * k) / 2, y, soft, 1, k);
    else p.img(f.sign, x, y, soft, 1, 0.5 * k);
    const ty = y + (this.over ? -33 : 30) * k; // 物が下にある（全景と下の縁）＝数は上に
    if (!Number.isNaN(this.runS)) {
      const s = Math.max(1, Math.ceil(this.runS));
      p.num(NUM_M, s, x - p.numWidth(NUM_M, s) / 2, ty, INK_GOLD);
      return;
    }
    if (!this.showM) return;
    const size = loud ? NUM_M : NUM_S;
    const w = p.numWidth(size, this.meters) + f.m.w * (loud ? 1 : 0.84);
    const r = p.num(size, this.meters, x - w / 2, ty, this.highlight ? INK_IVORY : soft);
    p.img(f.m, r + f.m.w * 0.42, ty + 2, soft, 0.85, loud ? 1 : 0.84);
  }

  /** この艦に魚雷が当たった: 金に光る（偽で止める） */
  flash(on = true): void {
    this.flashT = on && this.host ? this.host.t : -Infinity;
  }
  /** 番号を替える（jp_03 の狙われた隊） */
  setNum(n: number): void {
    this.num = n;
  }
  setPrefix(prefix: string): void {
    this.opts.labelPrefix = prefix;
  }
  get isShown(): boolean { return this.visible && !this.pinned; }
  /** 印と距離が画面に出ている（全景で物の所に立っている間も） */
  get isDrawn(): boolean { return this.visible; }
  get shownX(): number { return this.mx; }
  get shownY(): number { return this.my; }
  /** 出している距離（道具が読む） */
  get text(): string { return this.visible ? `${this.opts.labelPrefix} ${this.meters} m` : ''; }

  setArrowScale(k: number): void {
    this.arrowK = k;
  }
  /** 色をひとときだけ替える（v0.13.9 殴り込みの旗艦の印。null で元の色） */
  setHighlight(color: { readonly tint: number; readonly text: string } | null): void {
    this.highlight = color;
  }

  destroy(): void {
    this.visible = false;
    this.host?.layer.remove(this);
  }
}
