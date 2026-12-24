// ストアの「艇の装備」の絵の置き方（v0.13.7。純粋・Phaser なし＝tests/store-gear-place が node で読む）: 吊る品の台車の x と床の y・艇の上の輪への引き出し線・効く任務の絵の切り抜き。
import { BOAT_PLANS } from '../assets/store-boat-plan';
import type { StoreBoatId, StoreFit } from '../config/store-gear-config';
import { STAGE_M, type GearGeo } from '../config/store-stage-config';

/** 台の半分の幅（品の絵の幅の割合） */
export const HANG_HALF = 0.42;
/** これより高い所（艇の単位）へ付く品は真上でなく横に吊る・その時に右へ出す所（檣より後ろ） */
const TALL_CY = 120;
const TALL_SIDE_X = 430;
/** 品の絵の箱（760 : 400）の床より上の割合と、上の辺がこれより上へ出ない y（台車の鉤と軌道を隠さない。床が高い品は少し小さく吊る） */
const BOX_UP = (0.85 * 400) / 760;
const HANG_TOP = 128;
/** 台の絵（assets/store-pier-paint の pallet）: 半分の幅より左右へ出る px・板の厚さ・下の桟までの高さ */
const PALLET = { over: 8, plank: 9, h: 16 } as const;
/** 艦橋の 2 人: 影の半分の幅と鉄帽の上までの高さ（足元から。store-boat-parts の man を倍率 1 で）・台との間（横〔吊りの揺れを含む〕と上） */
const MEN = { half: 8.4, h: 47, gapX: 8, gapY: 4 } as const;
/** これより短い引き出し線は傷に見えるので引かない */
export const LEADER_MIN = 24;
/** 艇の下の左右の一言を行に切る時の、間の下限（今の品の艇はどれも 32 px 以上離れる＝tests/store-gear-place） */
const CAPTION_GAP = 16;

export interface HangSpot {
  /** 台車の x・台の上の辺（品の床）の y・台の半分の幅 */
  readonly x: number;
  readonly floor: number;
  readonly half: number;
  /** 品の絵の幅 */
  readonly w: number;
  /** 艇の上の輪の中心と半径（論理 px） */
  readonly mx: number;
  readonly my: number;
  readonly rx: number;
  readonly ry: number;
  /** 台の板の下の縁から輪の上の縁への縦の線（輪が近いか、台の横にあれば null） */
  readonly leader: { readonly x: number; readonly y0: number; readonly y1: number } | null;
}

/** 艦橋の 2 人の影の左右と上（論理 px） */
export function storeMenBox(g: GearGeo, type: StoreBoatId): { x0: number; x1: number; top: number } {
  const { men } = BOAT_PLANS[type];
  const k = g.boatK;
  return {
    x0: g.boatX + Math.min(...men.map(([x, , s]) => x - MEN.half * s)) * k, x1: g.boatX + Math.max(...men.map(([x, , s]) => x + MEN.half * s)) * k, top: g.boatY - Math.max(...men.map(([, y, s]) => y + MEN.h * s)) * k,
  };
}

/**
 * 品を吊る所: 低い所へ付く品は輪の真上、檣の上へ付く品は横。台が艦橋の 2 人に掛かる時は、付く所の側へ寄せて 2 人の脇へ外す。左右の限りで寄せ切れなければ（狭い画面の艇首の側）、少し小さくして脇に収めるか、
 * 2 人の頭の上へ上げるか、絵の大きい方
 */
export function hangSpot(g: GearGeo, f: StoreFit, type: StoreBoatId): HangSpot {
  const k = g.boatK;
  const mx = g.boatX + f.x * k;
  const my = g.boatY - f.cy * k;
  const rx = f.rx * k;
  const ry = f.ry * k;
  const tall = f.cy > TALL_CY;
  const at = (floor: number, max: number): { x: number; floor: number; w: number; half: number } => {
    const w = Math.min(max, (floor - HANG_TOP) / BOX_UP);
    const half = w * HANG_HALF;
    const want = tall ? mx + (f.x < TALL_SIDE_X ? 1 : -1) * (rx + half + 34) : mx;
    return { x: Math.max(g.hangX0 + half, Math.min(g.hangX1 - half, want)), floor, w, half };
  };
  let p = at(tall ? g.floorMax : Math.min(g.floorMax, my - ry - 24), g.bigW);
  const men = storeMenBox(g, type);
  const pad = MEN.gapX + PALLET.over;
  if (p.x + p.half + pad > men.x0 && p.x - p.half - pad < men.x1 && p.floor + PALLET.h + MEN.gapY > men.top) {
    const s = p.x < (men.x0 + men.x1) / 2 ? -1 : 1;
    const edge = s < 0 ? men.x0 - pad : men.x1 + pad;
    const w = Math.min(p.w, (s < 0 ? edge - g.hangX0 : g.hangX1 - edge) / (2 * HANG_HALF));
    const up = at(men.top - PALLET.h - MEN.gapY, p.w);
    p = w >= up.w ? { x: edge + s * w * HANG_HALF, floor: p.floor, w, half: w * HANG_HALF } : up;
  }
  // 板の縁の 2 px 上から輪の線（4 px 外に描く＝ui/store-boat-view）まで: 吊りと艇の揺れで離れない
  const y0 = p.floor + PALLET.plank - 2;
  const y1 = my - ry - 3;
  const leader = !tall && Math.abs(mx - p.x) < p.half && y1 - y0 >= LEADER_MIN ? { x: mx, y0, y1 } : null;
  return { ...p, mx, my, rx, ry, leader };
}

/** 艇の下の右の一言の、行の幅の限り（同じ行の左の一言の幅 own の残り） */
export function captionRoom(g: GearGeo, W: number, own: number): number {
  return W - STAGE_M - (g.boatX + 2) - own - CAPTION_GAP;
}

/** 絵（iw × ih）を w × h の升に 1.25 倍で敷く時の倍率・左上（升の左上から）・切り抜き（絵の画素） */
export function cellCrop(iw: number, ih: number, w: number, h: number): { k: number; x: number; y: number; cx: number; cy: number; cw: number; ch: number } {
  const k = Math.max(w / iw, h / ih) * 1.25;
  const x = w / 2 - (iw * k) / 2;
  const y = h / 2 - ih * k * 0.44;
  return { k, x, y, cx: -x / k, cy: -y / k, cw: w / k, ch: h / k };
}

/** 楕円の破線（角の組。輪の中心から）: 弧の長さで dash・gap を刻む。端数は等しく散らす */
export function dashedEllipse(rx: number, ry: number, dash: number, gap: number, steps = 6): number[][] {
  const N = 240;
  const px = (i: number): number => rx * Math.cos((i / N) * 2 * Math.PI);
  const py = (i: number): number => ry * Math.sin((i / N) * 2 * Math.PI);
  const len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1]! + Math.hypot(px(i) - px(i - 1), py(i) - py(i - 1)));
  const total = len[N]!;
  const n = Math.max(6, Math.round(total / (dash + gap)));
  const cut = (total / n) * (dash / (dash + gap));
  const at = (s: number): number => {
    let i = 1;
    while (i < N && len[i]! < s) i++;
    return i - 1 + (s - len[i - 1]!) / Math.max(1e-6, len[i]! - len[i - 1]!);
  };
  return Array.from({ length: n }, (_, d) => {
    const s0 = (total * d) / n;
    const out: number[] = [];
    for (let j = 0; j <= steps; j++) {
      const a = at(s0 + (cut * j) / steps);
      out.push(px(a), py(a));
    }
    return out;
  });
}
