// 命令の板の置き場（v0.13.20。純粋。tests/plate-place）: 自艇の上（高い所にいる時は下）。敵の船・見越し点・守る船に重なるなら反対側か左右へ逃がす。押す物と左上の札には掛けない。
// ちらつかない決め: 場所を替えるのは 1 秒に 1 回まで・今の場所を少しひいきする・上下の境は行きと帰りで違う高さ。確保しない（答えは同じ入れ物に書く）。
import { BOAT_SWING, KEEP, PLATE, PLATE_FLIP_S, PLATE_FLIP_Y, SEA_H } from '../config/hud-sea-config';
import { SEA_ENEMY, SEA_LABEL, seaCover, type SeaView } from '../core/sea-view';

export interface PlateIn {
  readonly W: number;
  readonly w: number;
  readonly h: number;
  /** 左上の札の右端・上の行の下端 */
  readonly cardRight: number;
  readonly textBottom: number;
  /** 自艇のそばに出ている矢印の向き（度。無ければ NaN）: その側では板を遠ざける */
  readonly arrowDeg: number;
  /** 矢印が 2 つの時（どちらへでも）の片側の開き（度。1 つなら 0） */
  readonly arrowSpan: number;
  /** 自艇のまわりの輪と番号の分だけ余分に離す px（殴り込みの隊長艇） */
  readonly ring: number;
  /** 途中で場所を替えない（1 秒だけの言葉「発見された！」・落ちてくる爆弾・できた後の静かな板） */
  readonly hold: boolean;
}
/** 場所の候補: 上下（−1 上・1 下）× 左右へのずらし（0・−1・1） */
const SIDES = [[-1, 0], [1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]] as const;
/** 上と下の広さの差がこれより小さければ替えない px */
const FLIP_SLACK = 30;
/** 敵の船に掛かる・見越し点に掛かる・守る船に掛かる・好きな側でない・横へずらした・今の場所のひいき */
const COST = { enemy: 1000, lead: 700, friend: 420, side: 110, shift: 90, off: 0.5, keep: 60, blocked: 5000 } as const;

export class PlatePlacer {
  /** 板の真ん中（論理 px）と、今の場所の番号 */
  x = 0;
  y = 0;
  spot = -1;
  /** このフレームに場所が替わった */
  moved = false;
  private sinceS = Infinity;
  private tx = 0;
  private ty = 0;
  private down = false;

  /** 板を引っ込めた（次に出る時は自由に選ぶ） */
  reset(): void {
    this.spot = -1;
    this.sinceS = Infinity;
  }
  /** 引っ込んですぐ、また出た: 1 秒を待たずに選び直してよい（前の場所をひいきしたまま） */
  wake(): void {
    this.sinceS = Infinity;
  }

  step(v: SeaView, i: PlateIn, dt: number): void {
    this.sinceS += dt;
    this.moved = false;
    if (v.pano) {
      // 全景: 自艇は点に近い＝上の行の下に固定
      this.moved = this.spot !== 99;
      this.spot = 99;
      this.x = i.W / 2;
      this.y = i.textBottom + 12 + i.h / 2;
      return;
    }
    this.down = Number.isNaN(i.arrowDeg) ? v.boatY < (this.down ? PLATE_FLIP_Y.up : PLATE_FLIP_Y.down) : this.roomBelow(v.boatY, i);
    let best = Infinity;
    let k = 0;
    let over = this.spot < 0 || this.spot > 5;
    for (let s = 0; s < SIDES.length; s++) {
      const c = this.cost(v, i, s) - (s === this.spot ? COST.keep : 0);
      if (s === this.spot) over = Math.abs(this.tx - v.boatX) < i.w / 2 + 14 && Math.abs(this.ty - v.boatY) < i.h / 2 + 18;
      if (c >= best) continue;
      best = c;
      k = s;
    }
    // 画面の縁に押されて自艇に掛かる時（自艇が画面を大きく横切った）だけは、1 秒を待たない
    const first = this.sinceS === Infinity;
    const free = first || (this.sinceS >= PLATE_FLIP_S && !i.hold) || over;
    if (free && k !== this.spot) {
      this.moved = true;
      this.spot = k;
    }
    if (this.moved || first) this.sinceS = 0;
    this.cost(v, i, this.spot);
    this.x = this.tx;
    this.y = this.ty;
  }

  /** 曲がれの矢印の間: 舵を切るとカメラが艇首の先へ回り、自艇が画面を縦に大きく動く。今の所と曲がった先の所の両方で、下の方が広いか（初めから広い側に出し、途中で反対側へ跳ばない） */
  private roomBelow(y: number, i: PlateIn): boolean {
    const a = SEA_H / 2 + BOAT_SWING * up(i.arrowDeg - i.arrowSpan);
    const b = SEA_H / 2 + BOAT_SWING * up(i.arrowDeg + i.arrowSpan);
    const high = Math.min(y, a, b);
    const low = Math.max(y, a, b);
    const top = i.textBottom + 8 + i.h + PLATE.gapTurn;
    const bottom = SEA_H - 30 - i.h - PLATE.gapTurn;
    return bottom - low - (high - top) > (this.down ? -FLIP_SLACK : FLIP_SLACK);
  }

  /** 場所 s の点を tx・ty に書き、悪さを返す */
  private cost(v: SeaView, i: PlateIn, s: number): number {
    const [ud, lr] = SIDES[s]!;
    const hw = i.w / 2;
    const hh = i.h / 2;
    let gap: number = PLATE.gap + i.ring;
    if (!Number.isNaN(i.arrowDeg) && Math.max(up(i.arrowDeg - i.arrowSpan) * -ud, up(i.arrowDeg + i.arrowSpan) * -ud) > 0.55) gap = PLATE.gapTurn;
    const y = v.boatY + ud * (gap + hh);
    const top = i.textBottom + 8 + hh;
    const bottom = SEA_H - 30 - hh;
    let c = ud === (this.down ? 1 : -1) ? 0 : COST.side;
    if (y < top || y > bottom) c += COST.blocked;
    this.ty = Math.min(bottom, Math.max(top, y));
    const [x0, x1] = this.span(i, this.ty, hh);
    const want = v.boatX + lr * Math.min(200, hw * 0.9);
    if (x1 - x0 < i.w) c += COST.blocked;
    this.tx = Math.min(x1 - hw, Math.max(x0 + hw, want));
    if (lr !== 0) c += COST.shift;
    c += Math.abs(this.tx - want) * COST.off;
    if (v.leadOn && Math.abs(v.leadX - this.tx) < hw + 26 && Math.abs(v.leadY - this.ty) < hh + 26) c += COST.lead;
    for (let n = 0; n < v.n; n++) {
      if (v.kind[n] === SEA_LABEL) continue;
      const q = seaCover(v, n, this.tx, this.ty, hw + 6, hh + 6);
      if (q > 0) c += (v.kind[n] === SEA_ENEMY ? COST.enemy : COST.friend) * (0.35 + 0.65 * q);
    }
    return c;
  }

  private readonly range: [number, number] = [0, 0];
  /** 高さ y の帯で、押す物と札に掛からない左右の限り */
  private span(i: PlateIn, y: number, hh: number): readonly [number, number] {
    const { card, pause, dial, tubes, gun, column } = KEEP;
    let x0 = 14;
    let x1 = i.W - 14;
    const y0 = y - hh;
    const y1 = y + hh;
    if (y0 < card.y1) x0 = Math.max(x0, i.cardRight + 12);
    x0 = Math.max(x0, reach(pause.x, pause.y, pause.r, y0, y1, 1) + 10, reach(dial.x, dial.y, dial.r, y0, y1, 1) + 10);
    if (y0 < 460) x1 = Math.min(x1, i.W - column.dx - 10);
    x1 = Math.min(x1, reach(i.W - tubes.dx, tubes.y, tubes.r, y0, y1, -1) - 10, reach(i.W - gun.dx, gun.y, gun.r, y0, y1, -1) - 10);
    this.range[0] = x0;
    this.range[1] = x1;
    return this.range;
  }
}
/** 向きの上の成分（真上 1・真下 −1） */
const up = (deg: number): number => Math.cos((deg * Math.PI) / 180);
/** 円が高さ y0〜y1 の帯で右（dir 1）か左（−1）へ張り出す所。帯に掛からなければ限り無し */
function reach(cx: number, cy: number, r: number, y0: number, y1: number, dir: number): number {
  const d = cy < y0 ? y0 - cy : cy > y1 ? cy - y1 : 0;
  return d >= r ? -dir * Infinity : cx + dir * Math.sqrt(r * r - d * d);
}
