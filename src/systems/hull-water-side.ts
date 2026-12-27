// 船体のすぐまわりの水: 灯りの反対の側へ落ちる長い影・水に落ちる船体の影 → （通った道の帯＝hull-water-trail）→ 艇首の飛沫の幕か艦首でめくれる波 → 船体と泡を分ける暗い溝 → 水線の泡。
// 船体の形は絵から読んだ輪切り（systems/hull-profile）に沿う。艇首の先と艇尾には半幅 0 の行を足す（四角い角が出ない）。§7: 確保しない。
import {
  CURL_TINT, FOAM_TINT, GAP_MIN_PX, HULL_SHADOW_ALPHA, HULL_SHADOW_OFF, HULL_SHADOW_TINT, HULL_STATIONS, LIT_SHADOW_ALPHA, LIT_SHADOW_DAY, LIT_SHADOW_LEN, SHEET_TINTS,
} from '../config/hull-water-config';
import { STRIP_PAD, stripU } from '../config/water-art-config';
import type { HullWater } from './hull-water';
import { fastOf } from './hull-water-trail';
import { packTint, type QuadPen } from './quad-pen';
import { shipDay } from './ship-lights';

const [CH0, CH1] = stripU('churn');
const CHM = (CH0 + CH1) / 2;
const [SH0, SH1] = stripU('sheet');
const [CU0, CU1] = stripU('curl');
const [HZ0, HZ1] = stripU('haze', STRIP_PAD + 4);
const [FL0, FL1] = stripU('flat', STRIP_PAD + 4);

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/** 船体に沿う帯の 1 行（p＝前への距離 m・q0/q1＝右への距離 m） */
function hullRow(pen: QuadPen, h: HullWater, p: number, q0: number, u0: number, t0: number, q1: number, u1: number, t1: number, v: number, ox = 0, oy = 0): void {
  const bx = h.x + h.fx * p + ox;
  const by = h.y + h.fy * p + oy;
  const rx = -h.fy;
  const ry = h.fx;
  pen.row(bx + rx * q0, by + ry * q0, u0, v, t0, bx + rx * q1, by + ry * q1, u1, v, t1);
}

/** 艇の後ろへ伸びる幕の 1 行: 艇尾の近くから後ろは、通った道の円に沿って曲げる（真っ直ぐ伸ばすと、旋回で艇から突き出た板に見えた） */
function wakeRow(pen: QuadPen, h: HullWater, p: number, q0: number, u0: number, t0: number, q1: number, u1: number, t1: number, v: number): void {
  const s = -p - h.len * 0.22;
  const k = h.bend;
  if (s <= 0 || Math.abs(k) < 1e-5) {
    hullRow(pen, h, p, q0, u0, t0, q1, u1, t1, v);
    return;
  }
  const a = Math.max(-2, Math.min(2, k * s));
  const c = Math.cos(a);
  const n = Math.sin(a);
  const along = -h.len * 0.22 - n / k;
  const lat = (1 - c) / k;
  const rx = -h.fy;
  const ry = h.fx;
  const bx = h.x + h.fx * along + rx * lat;
  const by = h.y + h.fy * along + ry * lat;
  const ox = rx * c + h.fx * n; // その時の艇の右の向き
  const oy = ry * c + h.fy * n;
  pen.row(bx + ox * q0, by + oy * q0, u0, v, t0, bx + ox * q1, by + oy * q1, u1, v, t1);
}

/** 船体の半幅 m（p＝前への距離 m） */
function halfAt(h: HullWater, p: number): number {
  const st = clamp01(0.5 - p / h.len) * (HULL_STATIONS - 1);
  const i = Math.min(HULL_STATIONS - 2, Math.floor(st));
  return (h.profile[i]! + (h.profile[i + 1]! - h.profile[i]!) * (st - i)) * (h.beam / 2);
}

/** 輪郭のまわりの暗い水: 船体の下（fill）と、輪郭から外へ w m までは濃く・その外 soft m で消える縁。(ox, oy) は影のずれ・aft は艇尾の側の幅の倍 */
function dark(pen: QuadPen, h: HullWater, fill: boolean, w: number, soft: number, alpha: number, ox: number, oy: number, aft = 1): void {
  const n = HULL_STATIONS;
  const hb = h.beam / 2;
  const on = packTint(HULL_SHADOW_TINT, alpha);
  const off = packTint(HULL_SHADOW_TINT, 0);
  // 帯: −1・1＝縁の消える所、0＝中（fill なら船体の下も）
  for (let band = -1; band <= 1; band++) {
    if (band === 0 && !fill && w <= 0) continue;
    pen.cut();
    for (let i = -1; i <= n; i++) {
      const tip = i < 0 || i >= n; // 先と艇尾の外の行: 半幅は隣の行のまま縁だけを丸める
      const j = i < 0 ? 0 : i >= n ? n - 1 : i;
      const p = h.len * (0.5 - j / (n - 1)) + (i < 0 ? w + soft : i >= n ? -(w + soft) * aft : 0);
      const q = h.profile[j]! * hb * (tip ? 0.55 : 1) + (tip ? 0 : w);
      const t = tip ? off : on;
      if (band === 0) hullRow(pen, h, p, -q, FL0, t, q, FL1, t, 0.5, ox, oy);
      else hullRow(pen, h, p, band * q, FL0, t, band * (q + (tip ? 0 : soft)), FL1, off, 0.5, ox, oy);
    }
  }
}

/** 灯りの向き（単位）・強さ・伸び（0〜1）。systems/sea-light の束が書く */
export type LitProbe = (x: number, y: number, reach: number, out: Float32Array) => void;
const lit = new Float32Array(4);
const here = new Float32Array(4);
/** 船体の輪切りごとの、同じ灯りが当たっている強さ（raw はならす前） */
const shade = new Float32Array(HULL_STATIONS);
const raw = new Float32Array(HULL_STATIONS);
/** 長い船体は何か所で灯りを読むか（筋に艦首だけが入った時は、艦首の影だけ） */
const LONG_M = 110;
const LONG_SAMPLES = 5;

/** 輪切りごとの影の濃さを shade へ・一番強い灯りを lit へ。真なら影がある */
function readLight(h: HullWater, probe: LitProbe): boolean {
  const reach = h.len * 0.62;
  if (h.len < LONG_M) {
    probe(h.x, h.y, reach, lit);
    shade.fill(lit[2]!);
    return lit[2]! > 0.03;
  }
  lit[2] = 0;
  for (let q = 0; q < LONG_SAMPLES; q++) {
    const p = h.len * (0.44 - (0.88 * q) / (LONG_SAMPLES - 1));
    probe(h.x + h.fx * p, h.y + h.fy * p, reach, here);
    if (here[2]! > lit[2]!) lit.set(here);
  }
  if (lit[2]! < 0.03) return false;
  for (let i = 0; i < HULL_STATIONS; i++) {
    const p = h.len * (0.5 - i / (HULL_STATIONS - 1));
    probe(h.x + h.fx * p, h.y + h.fy * p, reach * 0.8, here);
    raw[i] = here[2]! * smooth(clamp01((here[0]! * lit[0]! + here[1]! * lit[1]! - 0.86) / 0.11)); // ほかの灯りの当たっている所は、向きが離れるほど数えない
  }
  // 灯りの替わり目で影が刃物で切ったように始まらない: 前後 2 つの輪切りとならす。半分も影にならない船体の影は、まるごと薄める（艦首だけから黒いくさびが下がらない）
  let sum = 0;
  for (let i = 0; i < HULL_STATIONS; i++) {
    let v = 0;
    let w = 0;
    for (let q = -2; q <= 2; q++) {
      const j = i + q;
      if (j < 0 || j >= HULL_STATIONS) continue;
      v += raw[j]! * (3 - Math.abs(q));
      w += 3 - Math.abs(q);
    }
    shade[i] = v / w;
    sum += shade[i]!;
  }
  const whole = smooth(clamp01((sum / (HULL_STATIONS * lit[2]!) - 0.35) / 0.3));
  if (whole < 0.02) return false;
  for (let i = 0; i < HULL_STATIONS; i++) shade[i] = shade[i]! * whole;
  lit[2] = lit[2]! * whole;
  return true;
}

/**
 * 照らされた船体の長い影: 船体の輪切りを、灯りから遠ざかる向きへ引いた帯（艦首と艦尾の側は大きくぼかし、先へ細りながら薄れて消える）。縁のはっきりした影は、船の脇に置いた黒い板に見えた。
 * 灯りが艦首か艦尾の側にある時は帯がつぶれる＝その分は船幅の筋で足す
 */
export function drawLitShadow(pen: QuadPen, h: HullWater, probe: LitProbe): void {
  if (!readLight(h, probe)) return;
  const a = LIT_SHADOW_ALPHA * h.alpha * (1 - LIT_SHADOW_DAY * shipDay.t); // 昼は空の光が影を埋める（夜の濃さのままでは、明るい海に黒いくさびが刺さって見えた）
  const dx = lit[0]!;
  const dy = lit[1]!;
  const L = Math.min(h.len * LIT_SHADOW_LEN[0], LIT_SHADOW_LEN[1] + h.beam * LIT_SHADOW_LEN[2]) * lit[3]!;
  const along = Math.abs(dx * h.fx + dy * h.fy);
  const hb = h.beam / 2;
  const n = HULL_STATIONS;
  for (let far = 0; far < 2; far++) { // 船体のすぐ外は濃く、先は長く薄く
    pen.cut();
    const s0 = far ? 0.92 : 1; // 先ほど細い
    const s1 = far ? 0.72 : 0.92;
    for (let i = 0; i < n; i++) {
      const p = h.len * (0.5 - i / (n - 1));
      const w = Math.min(1, h.profile[i]! * 1.5);
      const e = Math.min(i, n - 1 - i);
      const near = Math.min(1, e / 1.4);
      const soft = smooth(Math.min(1, e / 4.5));
      const k = a * w * shade[i]!;
      const X = h.x + h.fx * p * s0;
      const Y = h.y + h.fy * p * s0;
      const X1 = h.x + h.fx * p * s1;
      const Y1 = h.y + h.fy * p * s1;
      const d0 = far ? hb + L * 0.3 : 0;
      const d1 = far ? hb + L * (0.6 + 0.4 * soft) : hb + L * 0.3;
      pen.row(X + dx * d0, Y + dy * d0, FL0, 0.5, packTint(HULL_SHADOW_TINT, k * (far ? 0.6 * soft : near)), X1 + dx * d1, Y1 + dy * d1, FL1, 0.5, packTint(HULL_SHADOW_TINT, far ? 0 : k * 0.6 * soft));
    }
  }
  const end = a * lit[2]! * sharp(along);
  if (end < 0.03) return;
  // 灯りが艦首か艦尾の側: 影の側の先（艦首か艦尾）から船幅の筋を引く。始まりは船体の内で 0 から濃くなる（船体の中心から灯りの向きへ始めると、少し斜めの灯りで船の脇から真っ直ぐ切れた黒いくさびが出た）
  const tip = dx * h.fx + dy * h.fy < 0 ? -1 : 1;
  const x0 = h.x + h.fx * tip * h.len * 0.3;
  const y0 = h.y + h.fy * tip * h.len * 0.3;
  const none = packTint(HULL_SHADOW_TINT, 0);
  for (let side = -1; side <= 1; side += 2) {
    pen.cut();
    for (let i = 0; i <= 4; i++) {
      const f = Math.max(0, (i - 1) / 3); // 0 の行（i = 0・濃さ 0）→ 先（i = 1）→ 影の終わり
      const d = i === 0 ? 0 : h.len * 0.17 + L * f;
      const t = i === 0 ? none : packTint(HULL_SHADOW_TINT, end * (1 - f));
      const w = h.beam * (0.7 - 0.2 * f);
      pen.row(x0 + dx * d, y0 + dy * d, FL0, 0.5, t, x0 + dx * d - side * dy * w, y0 + dy * d + side * dx * w, FL1, 0.5, none);
    }
  }
}
const smooth = (t: number): number => t * t * (3 - 2 * t);
/** 灯りと船体の向きがほぼ同じ時だけ 1 へ */
const sharp = (c: number): number => clamp01((c - 0.8) / 0.18);

/** 水に落ちる船体の影（縁はやわらかく。月は左上） */
export function drawShadow(pen: QuadPen, h: HullWater, k = 1): void {
  dark(pen, h, true, 0, h.beam * 0.2, HULL_SHADOW_ALPHA * h.alpha * k, h.beam * HULL_SHADOW_OFF[0], h.beam * HULL_SHADOW_OFF[1]);
}

/** 船体と泡を分ける暗い溝（白い艇が自分の白い泡に溶けない）: 泡の後に描く */
export function drawGap(pen: QuadPen, h: HullWater): void {
  const g = Math.max(h.art.gapM, GAP_MIN_PX / pen.scale);
  dark(pen, h, false, g, g * 1.1, h.art.gapA * h.alpha * (0.35 + 0.65 * Math.min(1, h.k * 1.6)), 0, 0, 0.35); // 艇尾の溝は狭く＝泡は艇尾から湧く
}

/** 水線の泡（船体の両側に沿う細い泡。止まっていてもわずかに残る。溝の外） */
export function drawWaterline(pen: QuadPen, h: HullWater, k = 1): void {
  const n = HULL_STATIONS;
  const hb = h.beam / 2;
  const w = h.beam * (0.06 + 0.1 * h.k);
  const g = Math.max(h.art.gapM, GAP_MIN_PX / pen.scale) * 0.8;
  for (let side = -1; side <= 1; side += 2) {
    pen.cut();
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      const p = h.len * (0.5 - f);
      const q = h.profile[i]! * hb + g;
      const t = packTint(FOAM_TINT, (0.14 + 0.56 * h.k) * h.alpha * k * Math.sin(Math.PI * Math.min(1, 0.06 + f * 0.92)));
      hullRow(pen, h, p, side * q, CHM, t, side * (q + w * (0.5 + 0.7 * f)), CH1, t, (h.s - p) / (h.beam * 7) + h.seed * 0.11 + side * 0.13);
    }
  }
}

/** 滑走する艇の飛沫の幕（両側）: 前から 3 割の所で湧き、外へ後ろへ大きく開く。船体の側は青灰・外の縁が白い。曲がる時は外側が大きい。下に淡い霧 */
export function drawSheets(pen: QuadPen, h: HullWater, time: number): void {
  const kk = clamp01((h.k - 0.14) / 0.86);
  if (kk <= 0.02) return;
  const A = h.art;
  const fast = fastOf(h.k);
  const n = 14;
  const back = 0.8 + 1.1 * fast; // 幕の終わり（艇尾から後ろへ、船の長さの割合）
  const gap = Math.max(A.gapM, GAP_MIN_PX / pen.scale);
  for (let layer = 0; layer < 2; layer++) for (let side = -1; side <= 1; side += 2) {
    const out = 1 - 0.75 * h.turn * side; // 右へ曲がる（turn > 0）と左側が大きい
    pen.cut();
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      const p = h.len * (0.2 - (0.2 + 0.5 + back - 0.5) * f);
      const root = halfAt(h, p) + gap + (0.5 + 0.5 * fast) * f * f * h.beam * kk; // 根元は溝の外から始まり、後ろほど船体から離れる
      const w = h.beam * A.sheetW * (1 + 0.3 * fast) * (0.1 + 0.9 * Math.pow(f, 0.62)) * (0.34 + 0.66 * kk) * Math.max(0.25, out);
      const a = A.sheetA * Math.sqrt(kk) * clamp01(f / 0.08) * (f < 0.35 ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (f - 0.35)) / 0.65)) * Math.min(1.12, 0.5 + 0.5 * out) * h.alpha;
      const v = -(h.s * 0.5 + time * h.len * 0.5 + p * 0.7) / (h.len * 2.1) + side * 0.27 + h.seed * 0.19; // 幕の水は船より速く後ろへ流れる
      if (layer === 0) wakeRow(pen, h, p, side * root, HZ0, packTint(SHEET_TINTS[0], a * 0.22), side * (root + w * 1.2), HZ1, packTint(SHEET_TINTS[0], 0), v);
      else wakeRow(pen, h, p, side * root, SH0, packTint(SHEET_TINTS[0], a * 0.86), side * (root + w), SH1, packTint(SHEET_TINTS[1], a), v);
    }
  }
}

/** 艦首でめくれる波（滑走しない船体）: 艦首の先から立ち、船体から離れながら太り、終わりの 1/4 で細って消える */
export function drawCurl(pen: QuadPen, h: HullWater, time: number): void {
  if (h.k <= 0.02) return;
  const A = h.art;
  const n = 11;
  const g = Math.max(A.gapM, GAP_MIN_PX / pen.scale) * 0.7;
  for (let side = -1; side <= 1; side += 2) {
    const out = 1 - 0.45 * h.turn * side;
    pen.cut();
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      const p = h.len * (0.5 - 0.56 * f);
      const root = halfAt(h, p) + g * Math.min(1, f * 6) + 0.5 * Math.pow(f, 1.6) * h.beam; // 船体から離れていく
      const tail = f < 0.72 ? 1 : 1 - (f - 0.72) / 0.28;
      const w = h.beam * A.sheetW * (0.1 + 0.95 * Math.pow(f, 0.7)) * (0.4 + 0.6 * h.k) * out * Math.pow(tail, 0.7);
      const a = A.sheetA * Math.sqrt(h.k) * clamp01(f / 0.05 + 0.25) * tail * (1 - 0.35 * f) * h.alpha;
      const t = packTint(CURL_TINT, a);
      const v = (h.s - p + time * h.len * 0.05) / (h.beam * 9) + side * 0.31 + h.seed * 0.19;
      hullRow(pen, h, p, side * root, CU0, t, side * (root + w), CU1, t, v);
    }
  }
}
