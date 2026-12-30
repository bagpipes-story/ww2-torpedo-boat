// 端の印の置き場（v0.13.20。純粋。tests/marker-field）: 自艇から物の方へ伸ばした線が通り道（ui/marker-rim）に当たる所。先に置いた印・字の行・板・海の上の名札に掛かるなら、道に沿って少し横へ、または 40 px まで内へ（上の字の行の下だけは 84 px）。
// 自艇の反対側へは決して回さない（本当の向きから 68 度まで）。空いた所が無ければ出さない＝後から置く（大事でない）方が消える（舵輪の縁に向きは出ている）。前の版は空いた所を探して海の真ん中まで入り、自艇の反対側で逆を指した。
// ちらつかない決め: 前のフレームの「ずらし方」をひいきする。箱は決まった数の表に書くだけ・確保しない（§7）。
import { RIM } from '../config/hud-sea-config';
import { SEA_FRIEND, SEA_LABEL, type SeaView } from '../core/sea-view';
import { buildRim, rimHit, type Rim, type RimShape } from './marker-rim';

/** 避ける箱の数の上限（字の行・板・名札 ＋ 印） */
const MAX = 56;
/** 1 つの印の今のずらし方（印が 1 つずつ持つ） */
export interface MarkerSlot { on: boolean; k: number; dip: number }
export const createMarkerSlot = (): MarkerSlot => ({ on: false, k: 0, dip: 0 });
/** ずらしの重さ: 道に沿って 1 px・内へ 1 px・前と同じずらしのひいき */
const COST = { slide: 1, dip: 1.5, keep: 34 } as const;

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
    for (let i = 0; i < sea.n; i++) if (sea.kind[i] === SEA_LABEL ? sea.hw[i]! < 180 : sea.kind[i] === SEA_FRIEND && sea.hw[i]! < 34) this.keep(sea.x[i]! - sea.hw[i]!, sea.y[i]! - sea.hh[i]!, sea.x[i]! + sea.hw[i]!, sea.y[i]! + sea.hh[i]!);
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
  private free(x0: number, y0: number, x1: number, y1: number): boolean {
    for (let i = 0; i < this.n; i++) if (x0 < this.x1[i]! && x1 > this.x0[i]! && y0 < this.y1[i]! && y1 > this.y0[i]!) return false;
    return true;
  }

  /** 物の画面の点 (tx, ty) を指す印の箱（左右 half・上 up・下 down）を置いて覚える。空いた所が無ければ偽（出さない） */
  place(tx: number, ty: number, half: number, up: number, down: number, slot: MarkerSlot): boolean {
    const { rim, boatX: bx, boatY: by, out } = this;
    const d = Math.hypot(tx - bx, ty - by);
    if (d < 1) return false;
    const ux = (tx - bx) / d;
    const uy = (ty - by) / d;
    const at = rimHit(rim, bx, by, ux, uy);
    const cosMax = Math.cos((RIM.maxDeg * Math.PI) / 180);
    const steps = Math.round(RIM.slidePx / RIM.step);
    let best = Infinity;
    let bk = 0;
    let bd = 0;
    for (let k = -steps; k <= steps; k++) {
      const base = Math.abs(k) * RIM.step * COST.slide;
      if (base - COST.keep >= best) continue;
      const i = (at + k + rim.n * 2) % rim.n;
      // 上の縁だけは、［任務］と知らせの 2 行の下をくぐる深い段も試す（家の印が字の行に負けて消えない）
      const deep = rim.iy[i]! > 0.95 && rim.y[i]! < 60 ? 1 : 0;
      for (let j = 0; j < RIM.dips.length + deep; j++) {
        const dip = RIM.dips[j] ?? RIM.textDip;
        const c = base + dip * COST.dip - (slot.on && slot.k === k && slot.dip === j ? COST.keep : 0);
        if (c >= best) continue;
        const x = rim.x[i]! + rim.ix[i]! * dip;
        const y = rim.y[i]! + rim.iy[i]! * dip;
        const q = Math.hypot(x - bx, y - by);
        if (q < 1 || ((x - bx) * ux + (y - by) * uy) / q < cosMax) continue;
        if (!this.free(x - half, y - up, x + half, y + down)) continue;
        best = c;
        bk = k;
        bd = j;
        out.x = x;
        out.y = y;
      }
    }
    slot.on = best < Infinity;
    if (!slot.on) return false;
    slot.k = bk;
    slot.dip = bd;
    this.keep(out.x - half - 3, out.y - up - 2, out.x + half + 3, out.y + down + 2);
    return true;
  }
}
