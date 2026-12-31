// 戦闘の画面の「海の側」の組み立て（v0.13.20。ui/battle-hud が 1 つ持つ。任務と殴り込みで同じ物）: 自艇のそばの命令の板・上の 1 行・命中の印・縁の印の置き場。どれも海の上の物の写し（core/sea-view）を読んで互いに重ならない。
// 1 フレームの順: 命中の印（前の板をよける）→ 上の 1 行 → 板（印・見越し点・敵の船をよける）→ 縁の印の避ける箱。§7: 確保しない。
import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config/game-config';
import { PAD_CALL } from '../config/hud-dial-config';
import { CALL_RELOAD } from '../config/hud-pad-config';
import { PIN } from '../config/hud-sea-config';
import type { HudTelemetry } from '../core/hud-telemetry';
import { TURN_ANY, TURN_LEFT, TURN_NONE, TURN_READY, TURN_RIGHT, TURN_TO, stealthHot, type HudView } from '../core/hud-view';
import { SEA_FRIEND, pushSeaBox } from '../core/sea-view';
import { STAMP_EN } from '../i18n/en/stamp';
import { pick } from '../i18n/lang';
import type { HudLayer } from '../systems/hud-layer';
import { seaViewOf } from '../systems/sea-watch';
import type { HudRow } from './hud-cover';
import { InfoLine } from './info-line';
import { LINE_NONE } from './line-level';
import { MarkerField } from './marker-field';
import type { MarkerHost } from './marker-host';
import { OrderPlate } from './order-plate';
import { LossStamp } from './loss-stamp';
import { Stamp } from './stamp';

/** 上の行の両端から印までの間 px（印の距離が、文の続きに読めない） */
const LINE_AIR = 20;
/** 見つかった瞬間（命令の板が出ていない時だけ、同じ場所に） */
export const SPOTTED_JA = '発見された！';
const SPOTTED_S = 1.2;

/** 知らせの机（ui/mission-desk・ui/raid-desk）の答え */
export interface DeskAnswer {
  readonly act: string;
  readonly why: string;
  readonly red: boolean;
  /** できた後の静かな板か（任務だけ）・上の 1 行を消さない・薄くしない */
  readonly calm?: boolean;
  /** 着弾まで場所を替えない板か（任務だけ） */
  readonly steady?: boolean;
  readonly lineStay?: boolean;
  readonly bright?: boolean;
  readonly line: string;
  readonly kind: number;
  readonly tone: number;
}

export class SeaSide {
  readonly plate: OrderPlate;
  readonly line: InfoLine;
  readonly stamp: Stamp;
  /** 味方の艦の沈没（青） */
  readonly loss: LossStamp;
  readonly field: MarkerField;
  /** 左上の札の右端・技能の列のいちばん上の盤の y（ui/battle-hud が書く） */
  cardRight = 350;
  columnTop = 204;
  /** ［任務］の行の真ん中と半分の幅（無ければ 0） */
  taskX = 0;
  taskHalfW = 0;
  /** 上の 2 行の字の箱（［任務］・知らせ）。海の上の字が下に入ったら出さない（ui/hud-cover） */
  readonly rows: [HudRow, HudRow] = [{ x0: 0, x1: 0, y: 0 }, { x0: 0, x1: 0, y: 0 }];
  /** 上の大きい見出し（夜明けの帯。ui/dawn-banner）の下端（出ていなければ 0）と半分の幅 */
  bannerBottom = 0;
  bannerHalfW = 0;
  private spotSeq = -1;
  private wasPano = false;

  constructor(private readonly scene: Phaser.Scene, layer: HudLayer, private readonly view: HudView) {
    const { pen } = layer;
    this.field = new MarkerField(GAME_WIDTH);
    this.line = layer.add(new InfoLine(scene, pen));
    this.plate = layer.add(new OrderPlate(scene, pen));
    this.stamp = layer.add(new Stamp(pen, () => seaViewOf(scene)));
    this.loss = layer.add(new LossStamp(pen, () => seaViewOf(scene), this.stamp));
  }

  /** 毎フレーム（ui/battle-hud の update の後）。news は命中と撃沈の写し（無ければ null）・dt は実秒 */
  update(d: DeskAnswer, news: HudTelemetry | null, dt: number, t: number): void {
    const sea = seaViewOf(this.scene);
    const { plate, line, stamp, loss, view } = this;
    plate.t = t;
    const n = sea ? sea.n : 0;
    if (sea && plate.shown) pushSeaBox(sea, SEA_FRIEND, plate.midX, plate.midY, plate.halfW, plate.halfH);
    if (news) stamp.watch(news);
    stamp.tick(dt);
    // 全景を開いた: 次の敵を探す海図の上に、もう読んだ大きい印を残さない（「撃沈！」の拍を待つ間は出し切る）
    const pano = sea !== null && sea.pano;
    if (pano && !this.wasPano && !stamp.pending) stamp.fade();
    if (pano && !this.wasPano) loss.fade();
    loss.update(news, dt);
    this.wasPano = pano;
    if (sea) sea.n = n;
    line.hasTask = this.taskHalfW > 0;
    line.cardRight = this.cardRight;
    // 夜明けの帯と空襲の予告の帯の間は、同じ事を言う上の 1 行を引っ込める（文が 4 段に積まない）
    if (this.bannerBottom > 0) line.update('', LINE_NONE, d.tone, dt);
    else line.update(d.line, d.kind, d.tone, dt, d.lineStay, d.bright);
    if (sea) {
      if (this.spotSeq >= 0 && sea.spotSeq !== this.spotSeq && d.act === '') plate.flash(pick(SPOTTED_JA, STAMP_EN.seen), SPOTTED_S);
      else if (!stealthHot(view.stealth)) plate.endFlash();
      this.spotSeq = sea.spotSeq;
      if (stamp.shown) pushSeaBox(sea, SEA_FRIEND, stamp.x, stamp.y + 20, stamp.halfW, 56);
      if (loss.shown) pushSeaBox(sea, SEA_FRIEND, loss.x, loss.y + 16, loss.halfW, 48);
    }
    plate.steady = d.steady === true;
    plate.update(d.act, d.why, d.red, d.calm === true, sea, this.cardRight, Math.max(line.bottom, this.bannerBottom), arrowDeg(view), view.turn === TURN_ANY || view.turn === TURN_READY ? TURN_SPREAD : 0, dt);
    view.plateV = plate.shown && sea && !sea.pano ? (plate.midY < sea.boatY ? -1 : 1) : 0;
    view.plateRed = plate.shown && d.act !== '' && d.red && d.calm !== true;
    if (sea) sea.n = n;
  }

  /** 縁の印を置く前に（場面の印の refresh の前）: 避ける箱を並べる。押す物と札は通り道そのものが外を回る（ui/marker-rim） */
  begin(host: MarkerHost, calling: boolean, reloading: boolean): void {
    const f = this.field;
    const W = GAME_WIDTH;
    host.goHome = this.view.goHome;
    f.reshape(this.cardRight, this.columnTop);
    const sea = seaViewOf(this.scene);
    f.begin(sea);
    const { line, plate, stamp, loss, rows } = this;
    rows[0].x0 = this.taskX - this.taskHalfW;
    rows[0].x1 = this.taskX + this.taskHalfW;
    rows[0].y = this.taskHalfW > 0 ? 46 : 0;
    rows[1].x0 = line.left;
    rows[1].x1 = line.right;
    rows[1].y = line.shown ? line.bottom : 0;
    if (line.shown) f.keep(line.left - LINE_AIR, 0, line.right + LINE_AIR, line.bottom + 4);
    if (this.taskHalfW > 0) f.keep(this.taskX - this.taskHalfW, 0, this.taskX + this.taskHalfW, 46);
    if (this.bannerBottom > 0) f.keep(W / 2 - this.bannerHalfW, 130, W / 2 + this.bannerHalfW, this.bannerBottom);
    if (plate.shown) f.keep(plate.midX - plate.halfW - 4, plate.midY - plate.halfH - 4, plate.midX + plate.halfW + 4, plate.midY + plate.halfH + 4);
    if (loss.shown) f.keep(loss.x - loss.halfW, loss.y - 36, loss.x + loss.halfW, loss.y + 66);
    if (stamp.shown) f.keep(stamp.x - stamp.halfW, stamp.y - 44, stamp.x + stamp.halfW, stamp.y + 76);
    if (calling) f.keep(W - PAD_CALL.dx - 130, PAD_CALL.y - 30, W - PAD_CALL.dx, PAD_CALL.y + 30);
    if (reloading) f.keep(W - CALL_RELOAD.dx - 90, CALL_RELOAD.y - 30, W - CALL_RELOAD.dx, CALL_RELOAD.y + 30);
    // 自艇のまわり（曲がれの矢印・家への山形の間は広く）
    const own = this.view.turn !== TURN_NONE ? 104 : PIN.half + 30;
    f.keep(f.boatX - own, f.boatY - own, f.boatX + own, f.boatY + own);
  }

  /** 戦いが終わった: 板と上の 1 行を消す（命中と撃沈の印は afterglow で最後まで） */
  hide(): void {
    this.line.hide();
    this.plate.hide();
  }
  /** 終わった後の毎フレーム: 命中と撃沈の印だけを進める */
  afterglow(news: HudTelemetry | null, dt: number): void {
    if (news) this.stamp.watch(news);
    this.stamp.tick(dt);
    this.loss.update(news, dt);
  }
  /** 始まりの通し番号（それより前の命中と沈没は出さない） */
  beginNews(t: HudTelemetry | undefined): void {
    this.stamp.begin(t);
    this.loss.begin(t);
  }

  destroy(): void {
    this.line.destroy();
    this.plate.destroy();
  }
}

/** 両脇の矢印の、艇首からの開き（度。systems/boat-marks の turnMarks） */
const TURN_SPREAD = 62;
/** 自艇のそばの矢印の向き（度。無ければ NaN）: 両脇の矢印は艇首の側にある */
function arrowDeg(v: HudView): number {
  if (v.turn === TURN_TO) return v.turnDeg;
  if (v.turn === TURN_ANY || v.turn === TURN_READY) return v.headingDeg;
  return v.turn === TURN_LEFT ? v.headingDeg - TURN_SPREAD : v.turn === TURN_RIGHT ? v.headingDeg + TURN_SPREAD : NaN;
}
