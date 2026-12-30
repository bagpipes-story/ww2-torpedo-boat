// 端の印の置き場（v0.13.20。純粋。tests/marker-field）: 自艇から物の方へ伸ばした線が通り道（ui/marker-rim）に当たる所。先に置いた印・字の行・板・海の上の名札に掛かるなら、道に沿って少し横へ、または 40 px まで内へ（上の字の行の下だけは 122 px まで）。
// 自艇の反対側へは決して回さない（本当の向きから 68 度まで）。空いた所が無ければ出さない＝後から置く（大事でない）方が消える（舵輪の縁に向きは出ている）。前の版は空いた所を探して海の真ん中まで入り、自艇の反対側で逆を指した。
// ちらつかない決め: 前のフレームの「ずらし方」をひいきする。箱は決まった数の表に書くだけ・確保しない（§7）。
import { RIM } from '../config/hud-sea-config';
import { SEA_FRIEND, SEA_LABEL, type SeaView } from '../core/sea-view';
import { buildRim, rimHit, type Rim, type RimShape } from './marker-rim';

/** 避ける箱の数の上限（字の行・板・名札 ＋ 印） */
const MAX = 56;
/** 1 つの印の今のずらし方（印が 1 つずつ持つ） */
interface MarkerSlot { on: boolean; k: number; dip: number }
export const createMarkerSlot = (): MarkerSlot => ({ on: false, k: 0, dip: 0 });
/** ずらしの重さ: 道に沿って 1 px・内へ 1 px・前と同じずらしのひいき */
const COST = { slide: 1, dip: 1.5, keep: 34 } as const;
const DIPS: readonly number[] = [...RIM.dips, ...RIM.textDips];
const costOf = (k: number, j: number): number => Math.abs(k) * RIM.step * COST.slide + DIPS[j]! * COST.dip;
/** ずらし方の全部を軽い順に 1 回だけ並べる（空いた最初の所が答え＝ふだんは 1〜3 か所しか見ない） */
const TRIES = (() => {
  const steps = Math.round(RIM.slidePx / RIM.step);
  const all: [number, number][] = [];
  for (let j = 0; j < DIPS.length; j++) for (let k = -steps; k <= steps; k++) all.push([k, j]);
  all.sort((a, b) => costOf(a[0], a[1]) - costOf(b[0], b[1]));
  return { k: Int16Array.from(all, (t) => t[0]), j: Uint8Array.from(all, (t) => t[1]), cost: Float32Array.from(all, (t) => costOf(t[0], t[1])) };
})();
/** 海の上の隊の番号（1 字の名札）: 横に空ける幅（番号の付いた印と並んで 2 桁の数に読めない）と、番号の下にいる艇まで px */
const DIGIT = { halfW: 14, side: 12, below: 46 } as const;
const COS_MAX = Math.cos((RIM.maxDeg * Math.PI) / 180);

export class MarkerField {
  /** 置いた点（place の戻りが真の時） */
  readonly out = { x: 0, y: 0 };
  /** 自艇の画面の点（場面が毎フレーム書く） */
  boatX: number;
  boatY = 360;
  private rim: Rim;
  private shape: RimShape;
  private readonly x0 = new Float32Array(MAX);
  private readonly y0 = new Float32Array(MAX);
  private readonly x1 = new Float32Array(MAX);
  private readonly y1 = new Float32Array(MAX);
  private n = 0;

  constructor(W: number, cardRight = 350, columnTop = 204) {
    this.boatX = W / 2;
    this.shape = { W, cardRight, columnTop };
    this.rim = buildRim(this.shape);
  }

  /** 道の形（札の右端・技能の列のいちばん上）。替わった時だけ作り直す */
  reshape(cardRight: number, columnTop: number): void {
    const s = this.shape;
    if (Math.abs(s.cardRight - cardRight) < 1 && s.columnTop === columnTop) return;
    this.shape = { W: s.W, cardRight, columnTop };
    this.rim = buildRim(this.shape);
  }

  /** 毎フレームの始め: 箱を空にして、自艇の点と、海の上の名札・守る小さい物を入れる */
  begin(sea: SeaView | null): void {
    this.n = 0;
    if (!sea) return;
    this.boatX = sea.boatX;
    this.boatY = sea.boatY;
    if (sea.pano) return;
    // 字と、守る小さい物（僚艇・生存者の群）。敵と大きい船は、縁に来た時に印が横へ跳ねないように入れない
    for (let i = 0; i < sea.n; i++) {
      const label = sea.kind[i] === SEA_LABEL;
      if (label ? sea.hw[i]! >= 180 : sea.kind[i] !== SEA_FRIEND || sea.hw[i]! >= 34) continue;
      const digit = label && sea.hw[i]! < DIGIT.halfW && sea.hh[i]! > sea.hw[i]!; // 字は縦に長い（隊の艇の箱は正方形）
      const w = sea.hw[i]! + (digit ? DIGIT.side : 0);
      this.keep(sea.x[i]! - w, sea.y[i]! - sea.hh[i]!, sea.x[i]! + w, sea.y[i]! + sea.hh[i]! + (digit ? DIGIT.below : 0));
    }
  }
  /** 避ける箱 */
  keep(x0: number, y0: number, x1: number, y1: number): void {
    if (this.n >= MAX) return;
    const i = this.n++;
    this.x0[i] = x0;
    this.y0[i] = y0;
    this.x1[i] = x1;
    this.y1[i] = y1;
  }
  /** 道の点 at ＋ k を j の段だけ内へ下げた所が、向きの限りの内で、箱（左右 half・上 up・下 down）がどれにも掛からないか。答えは out へ */
  private fits(at: number, k: number, j: number, ux: number, uy: number, half: number, up: number, down: number): boolean {
    const { rim, out, boatX, boatY } = this;
    const i = (at + k + rim.n * 2) % rim.n;
    // 上の縁だけは、［任務］と知らせの行の下をくぐる深い段も試す（家の印が字の行に負けて消えない）
    if (j >= RIM.dips.length && !(rim.iy[i]! > 0.95 && rim.y[i]! < 60)) return false;
    const x = rim.x[i]! + rim.ix[i]! * DIPS[j]!;
    const y = rim.y[i]! + rim.iy[i]! * DIPS[j]!;
    const dx = x - boatX;
    const dy = y - boatY;
    const q = Math.sqrt(dx * dx + dy * dy);
    if (q < 1 || dx * ux + dy * uy < COS_MAX * q) return false;
    for (let n = 0; n < this.n; n++) if (x - half < this.x1[n]! && x + half > this.x0[n]! && y - up < this.y1[n]! && y + down > this.y0[n]!) return false;
    out.x = x;
    out.y = y;
    return true;
  }

  /** 物の画面の点 (tx, ty) を指す印の箱（左右 half・上 up・下 down）を置いて覚える。空いた所が無ければ偽（出さない） */
  place(tx: number, ty: number, half: number, up: number, down: number, slot: MarkerSlot): boolean {
    const { boatX: bx, boatY: by, out } = this;
    const d = Math.sqrt((tx - bx) * (tx - bx) + (ty - by) * (ty - by));
    if (d < 1) return false;
    const ux = (tx - bx) / d;
    const uy = (ty - by) / d;
    const at = rimHit(this.rim, bx, by, ux, uy);
    // 前のフレームのずらし方は、その重さ − ひいき の番で試す
    let mine = slot.on ? costOf(slot.k, slot.dip) - COST.keep : Infinity;
    slot.on = false;
    for (let n = 0; n < TRIES.cost.length; n++) {
      if (TRIES.cost[n]! >= mine) {
        mine = Infinity;
        if (this.fits(at, slot.k, slot.dip, ux, uy, half, up, down)) {
          slot.on = true;
          break;
        }
      }
      if (!this.fits(at, TRIES.k[n]!, TRIES.j[n]!, ux, uy, half, up, down)) continue;
      slot.on = true;
      slot.k = TRIES.k[n]!;
      slot.dip = TRIES.j[n]!;
      break;
    }
    if (!slot.on) return false;
    this.keep(out.x - half - 3, out.y - up - 2, out.x + half + 3, out.y + down + 2);
    return true;
  }
}
