// 通った道に沿う水の帯（systems/hull-water の点に、帯の絵 tex-water-strip の列を貼る）: 斜めに開く波（「く」の字の腕）→ 泡（濃い泡 → ほどけた泡 → 漂う切れ端。年を取るほど替わる。大きい艦は平たい水の道と艇尾の濃い泡）→ 滑走する艇の鶏の尾。
// 模様は通った距離で貼る＝泡は海に置かれたまま、船だけが進む。両側の縁は別々に波打ち（帯に見えない）、急な曲がりの内側では縁を止めて扇にたたむ（折り返しの筋が出ない）。
// 引いた画面では点を飛ばす（曲がっている所は飛ばさない）。§7: 確保しない（描く間の値はこのファイルの変数に置く。描画は 1 つずつ順に進む）。
import {
  ARM_TINT, BROKEN_TINT, FAST_FROM, FOAM_TINT, HULL_SHADOW_TINT, PLUME_HZ, PLUME_LEN, PLUME_PULSE, PLUME_SHADE, PLUME_TINT, RAGS_TINT, SLICK_TINT,
} from '../config/hull-water-config';
import { STRIP_PAD, stripU } from '../config/water-art-config';
import { gfxLevel } from './gfx-level';
import type { HullWater } from './hull-water';
import { packTint, type QuadPen } from './quad-pen';

const [CH0, CH1] = stripU('churn');
const [BR0, BR1] = stripU('broken');
const [RG0, RG1] = stripU('rags');
const ARM_USE: readonly [number, number] = [0.14, 0.95]; // 腕の列のうち、泡のある所だけを読む（薄い両端まで塗らない）
const ARM_U = stripU('arm');
const ARM_MIN = 0.045; // これより薄い腕は見えない＝塗らない
const AR0 = ARM_U[0] + (ARM_U[1] - ARM_U[0]) * ARM_USE[0];
const AR1 = ARM_U[0] + (ARM_U[1] - ARM_U[0]) * ARM_USE[1];
const [PL0, PL1] = stripU('plume');
const [HZ0, HZ1] = stripU('haze', STRIP_PAD + 2);
const [RB0, RB1] = stripU('ribbon');

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const step = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 泡の模様の 1 周の長さの上限 m（大きい艦の泡が粗く伸びない） */
const PATTERN_MAX_M = 640;
/** 全速の割合 0〜1 */
export const fastOf = (k: number): number => step(FAST_FROM[0], FAST_FROM[1], k);

/** 帯の種類（RAGS までが泡・PLUME_DARK からが鶏の尾） */
const CHURN = 0;
const BROKEN = 1;
const RAGS = 2;
const ARM_L = 3;
const ARM_R = 4;
const PLUME_DARK = 5;
const PLUME = 6;
const SLICK_L = 7;
const SLICK_R = 8;
const RIBBON = 9;

/** 帯の後ろの端までの距離・前の行の左右の点（内側へたたむ）・腕の前の行の点 */
let tailS = 0;
let has = false;
let lx = 0;
let ly = 0;
let rx = 0;
let ry = 0;
let clock = 0;
/** 撫でられた水の道の濃さ（船幅が画面で SLICK_PX より細い時は描かない。艇が何十隻も並ぶ引いた夜の塗りを減らす） */
let slick = 0;
const SLICK_PX: readonly [number, number] = [17, 20];

function cut(pen: QuadPen): void {
  pen.cut();
  has = false;
}

/** 左右の縁の点で 1 行。前の行より前（船の側）へ戻る縁は、前の行の点に止める（曲がりの内側で帯が裏返らない） */
function edgeRow(pen: QuadPen, ax: number, ay: number, bx: number, by: number, nx: number, ny: number, u0: number, u1: number, v: number, t: number): void {
  if (has) {
    // 横の向き (nx, ny) に直交する前の向きは (ny, −nx)。帯は後ろへ進む＝前の向きの成分が増えたら戻っている
    if ((ax - lx) * ny - (ay - ly) * nx > 0) {
      ax = lx;
      ay = ly;
    }
    if ((bx - rx) * ny - (by - ry) * nx > 0) {
      bx = rx;
      by = ry;
    }
  }
  has = true;
  lx = ax;
  ly = ay;
  rx = bx;
  ry = by;
  pen.row(ax, ay, u0, v, t, bx, by, u1, v, t);
}

/** 縁の波打ち（通った距離 ÷ 船幅で決まる＝海に置かれたまま。左右は別） */
const wave = (s: number, q: number): number => 0.62 * Math.sin(s * 0.54 + q) + 0.38 * Math.sin(s * 1.35 + q * 2.3);

function foamRow(pen: QuadPen, h: HullWater, kind: number, x: number, y: number, nx: number, ny: number, s: number, age: number, k: number): void {
  const A = h.art;
  const B = h.beam;
  const fast = fastOf(k);
  const life = A.lifeS[0] + (A.lifeS[1] - A.lifeS[0]) * fast;
  const q = age / life;
  const end = clamp01((s - tailS) / (B * 3));
  const dense = A.churnS[0] + (A.churnS[1] - A.churnS[0]) * fast;
  const g = 1 - Math.exp(-age / 1.5);
  let w = (B / 2) * (A.churnW[0] + (A.churnW[1] - A.churnW[0]) * g) * (0.72 + 0.28 * k) * (1 + (A.churnWide - 1) * fast * (0.35 + 0.65 * g));
  const strong = (A.churnA[0] + (A.churnA[1] - A.churnA[0]) * fast) * k;
  let a = 0;
  let rgb = FOAM_TINT;
  let u0 = CH0;
  let u1 = CH1;
  let v = s / Math.min(PATTERN_MAX_M, B * A.patternBeams) + h.seed * 0.37;
  if (kind === CHURN) a = strong * Math.exp(-Math.pow(age / dense, 1.5)) * clamp01(0.15 + (h.s - h.len / 2 - s) / (B * 0.7));
  else if (kind === BROKEN) {
    a = 0.92 * strong * step(0.12 * dense, 1.1 * dense, age) * (1 - step(0.42, 0.86, q));
    rgb = BROKEN_TINT;
    u0 = BR0;
    u1 = BR1;
    w *= 1.16;
    v = v * 0.83 + 0.31;
  } else {
    a = gfxLevel.detail * 0.72 * strong * step(0.3, 0.6, q) * (1 - step(0.66, 1, q));
    rgb = RAGS_TINT;
    u0 = RG0;
    u1 = RG1;
    w *= A.ragW[0] + A.ragW[1] * q;
    v = v * 0.71 + 0.57;
  }
  const loose = A.sway * Math.min(1, age / 2.5);
  const wl = w * (1 + loose * wave(s / B, h.seed));
  const wr = w * (1 + loose * wave(s / B, h.seed + 2.7));
  edgeRow(pen, x - nx * wl, y - ny * wl, x + nx * wr, y + ny * wr, nx, ny, u0, u1, v, packTint(rgb, a * end));
}

/** 大きい艦の後ろの平たい水の道: 艇尾で明るく、長く続いて、細りながら海に溶ける */
function ribbonRow(pen: QuadPen, h: HullWater, x: number, y: number, nx: number, ny: number, s: number, age: number, k: number): void {
  const A = h.art;
  const q = age / A.lifeS[1];
  const [w0, w1, w2] = A.ribbonW;
  const w = (h.beam / 2) * (w0 + (w1 - w0) * (1 - Math.exp(-age / 3)) - (w1 - w2) * q * q) * (0.8 + 0.2 * k);
  const out = q < 0.25 ? 1 : 1 - step(0.25, 1, q); // 後ろの 3/4 で消えていく
  const a = Math.min(1, k * 1.15) * (A.ribbonA[1] + (A.ribbonA[0] - A.ribbonA[1]) * Math.exp(-age / 4)) * out * clamp01((s - tailS) / (h.beam * 4)) * clamp01(0.2 + (h.s - h.len / 2 - s) / (h.beam * 0.7));
  const v = s / Math.min(PATTERN_MAX_M, h.beam * A.patternBeams) + h.seed * 0.37;
  const wl = w * (1 + A.sway * wave(s / h.beam, h.seed));
  const wr = w * (1 + A.sway * wave(s / h.beam, h.seed + 2.7));
  edgeRow(pen, x - nx * wl, y - ny * wl, x + nx * wr, y + ny * wr, nx, ny, RB0, RB1, v, packTint(BROKEN_TINT, a));
}

/** 船が通って撫でられた明るい水の道（泡が消えた後も残る。中ほどから縁へ溶ける＝片側ずつ） */
function slickRow(pen: QuadPen, h: HullWater, side: number, x: number, y: number, nx: number, ny: number, s: number, age: number, k: number): void {
  const A = h.art;
  const q = age / A.lifeS[1];
  const w = (h.beam / 2) * (A.churnW[0] + (A.churnW[1] - A.churnW[0]) * (1 - Math.exp(-age / 2.4))) * A.slick[0] * (1 + 0.3 * q);
  const a = slick * A.slick[1] * Math.min(1, k * 1.4) * (1 - q) * clamp01((s - tailS) / (h.beam * 4)) * clamp01(0.3 + (h.s - h.len / 2 - s) / h.beam);
  const v = s / 620 + h.seed * 0.23;
  const e = side * w * (1 + 0.16 * wave(s / h.beam, h.seed + side));
  pen.row(x, y, HZ0, v, packTint(SLICK_TINT, a), x + nx * e, y + ny * e, HZ1, v, packTint(SLICK_TINT, 0));
}

/** 鶏の尾: 艇尾のすぐ後ろで盛り上がり、後ろへ流れる水の羽根（通った道に沿う＝曲がっても艇から離れない）。長さは脈打つ。shade は水に落ちる影 */
function plumeRow(pen: QuadPen, h: HullWater, shade: boolean, x: number, y: number, nx: number, ny: number, s: number, d: number, age: number, k: number): boolean {
  const B = h.beam;
  const fast = fastOf(h.k); // 長さと幅は今の速さから（点ごとの昔の速さで決めると、走り出しの間は途中の点で急に短くなって四角く切れた）
  const pulse = 1 + PLUME_PULSE * Math.sin(clock * PLUME_HZ * 6.283 + h.seed * 1.9);
  const f = d / (h.len * (PLUME_LEN[0] + (PLUME_LEN[1] - PLUME_LEN[0]) * fast) * pulse);
  const w = B * (0.36 + 0.86 * Math.sin(Math.PI * Math.min(1, 0.1 + 0.8 * f))) * (0.8 + 0.3 * fast);
  const a = clamp01((h.k - 0.5) / 0.35) * h.alpha * clamp01(0.55 + f * 9) * Math.pow(Math.max(0, 1 - f), 0.85) * step(0.3, 0.85, k) * clamp01((s - tailS) / (B * 4)); // 覚えた道が羽根より短い間（走り出し）は、道の終わりで消える＝艇尾の後ろで四角く切れない
  const off = shade ? B * 0.62 * Math.sin(Math.PI * Math.min(1, f * 1.15)) : 0; // 高く上がった所ほど影が離れる
  const X = x + off * 0.62;
  const Y = y + off;
  const v = (s * 0.42 - age * 46 * (0.6 + 0.4 * fast)) / (B * 24) + h.seed * 0.29; // 水は艇より速く後ろへ流れる
  edgeRow(pen, X - nx * w, Y - ny * w, X + nx * w, Y + ny * w, nx, ny, PL0, PL1, v, shade ? packTint(HULL_SHADOW_TINT, a * PLUME_SHADE) : packTint(PLUME_TINT, a));
  return f < 1; // 濃さ 0 の行まで描いて終わる
}

/** 道の曲がり（1/m。右へ曲がれば正）。前後 3 点の横の向きの差＝曲がりに入る前から分かる */
function bendAt(h: HullWater, j: number): number {
  const P = h.pts;
  const last = h.count - 1;
  if (last < 2) return 0;
  const a = h.at(Math.max(0, j - 3));
  const b = h.at(Math.min(last, j + 3));
  const ds = P[a + 4]! - P[b + 4]!;
  return ds > 1 ? (P[b + 2]! * P[a + 3]! - P[b + 3]! * P[a + 2]!) / ds : 0;
}

function armRow(pen: QuadPen, h: HullWater, side: number, x: number, y: number, nx: number, ny: number, s: number, d: number, age: number, k: number, j: number): void {
  const A = h.art;
  const D = Math.max(0, d + h.len * A.armFrom); // 開き始めからの距離
  const tan = A.armTan[0] + (A.armTan[1] - A.armTan[0]) * k;
  const c = h.beam * 0.18 + D * tan;
  const w = A.armW[0] + (A.armW[1] - A.armW[0]) * Math.min(2, D / 100);
  const near = 1 + (A.planes ? 1.5 : 0.5) * fastOf(k) * Math.exp(-D / 150); // 全速では艇の近くの腕が明るい（白い「く」の字が速さを見せる）
  const life = clamp01(1 - age / A.lifeS[1]) * clamp01((s - tailS) / (h.beam * 6));
  const a = (0.3 + 0.7 * gfxLevel.detail) * A.armA * k * near * Math.exp(-D / A.armFadeM) * clamp01(D / (h.len * 0.35)) * life
    * clamp01(1.6 - 2.3 * side * (c + w * 0.4) * bendAt(h, j)); // 曲がりの内側では腕が詰まって折り返す: 手前から薄めて消す（細い 1 本の線や切れ目が残らない）
  const v = s / (A.armW[1] * 9) + h.seed * 0.41;
  const q0 = side * Math.max(0, c - w * (0.72 - ARM_USE[0]));
  const q1 = side * (c + w * (ARM_USE[1] - 0.72));
  const t = packTint(ARM_TINT, a < ARM_MIN ? 0 : a);
  pen.row(x + nx * q0, y + ny * q0, AR0, v, t, x + nx * q1, y + ny * q1, AR1, v, t);
}

/** 道の点 1 つで 1 行。戻りが偽なら、この先は描かない */
function row(pen: QuadPen, h: HullWater, kind: number, x: number, y: number, nx: number, ny: number, s: number, d: number, age: number, k: number, j: number): boolean {
  if (kind === RIBBON) ribbonRow(pen, h, x, y, nx, ny, s, age, k);
  else if (kind >= SLICK_L) slickRow(pen, h, kind === SLICK_L ? -1 : 1, x, y, nx, ny, s, age, k);
  else if (kind <= RAGS) foamRow(pen, h, kind, x, y, nx, ny, s, age, k);
  else if (kind >= PLUME_DARK) return plumeRow(pen, h, kind === PLUME_DARK, x, y, nx, ny, s, d, age, k);
  else armRow(pen, h, kind === ARM_L ? -1 : 1, x, y, nx, ny, s, d, age, k, j);
  return true;
}

/** 道の点は船体の中心の跡: 艇尾（今の位置）と道の「艇尾が来た所」のずれ。後ろへ行くほど消える＝舵を切って艇尾が振れても、航跡は艇尾からなめらかに出て道へつながる */
let offX = 0;
let offY = 0;

function strip(pen: QuadPen, h: HullWater, kind: number, now: number, stride: number): void {
  const P = h.pts;
  const nx = -h.fy;
  const ny = h.fx;
  cut(pen);
  // 船体の下の分（艇首 → 艇尾）: 腕は艇首の近くから開く
  if (kind === ARM_L || kind === ARM_R) {
    for (let i = 0; i < 3; i++) {
      const back = -h.len * h.art.armFrom * (1 - i / 3);
      row(pen, h, kind, h.x - h.fx * (h.len / 2 + back), h.y - h.fy * (h.len / 2 + back), nx, ny, h.s - h.len / 2 - back, back, 0, h.k, h.ahead);
    }
  }
  const s0 = h.s - h.len / 2; // 艇尾の通った距離
  row(pen, h, kind, h.x - h.fx * h.len * 0.47, h.y - h.fy * h.len * 0.47, nx, ny, s0, 0, 0, h.k, h.ahead);
  if (h.broken) cut(pen); // 跳んだ所へ帯を引かない（座席の切り替え・やり直し）
  let px = nx;
  let py = ny;
  for (let j = h.ahead; j < h.count; ) {
    const i = h.at(j);
    const age = now - P[i + 5]!;
    const d = s0 - P[i + 4]!;
    const near = Math.exp((-d * 1.8) / h.len);
    // 艇尾のすぐ後ろは、横の向きも今の船体の向きから道の向きへ
    let ax = P[i + 2]! * (1 - near) + nx * near;
    let ay = P[i + 3]! * (1 - near) + ny * near;
    const L = Math.hypot(ax, ay);
    if (L > 0.2) {
      ax /= L;
      ay /= L;
    }
    if (!row(pen, h, kind, P[i]! + offX * near, P[i + 1]! + offY * near, ax, ay, P[i + 4]!, d, age, P[i + 6]!, j)) break;
    if (P[i + 7] === 0) cut(pen);
    if (age >= h.art.lifeS[1]) break; // この行の濃さは 0＝ここで消え切る
    if (j === h.count - 1) break;
    const bent = Math.abs(px * ay - py * ax) > 0.05; // 前に描いた行から 3 度を超えて曲がった所は点を飛ばさない
    px = ax;
    py = ay;
    j = Math.min(h.count - 1, j + (bent ? 1 : stride)); // 飛ばしても最後の点までは描く（端が急に切れない）
  }
}

/** 艇尾が来た所の道の点（隣り合う 2 点の間）と、今の艇尾のずれ */
function sternOffset(h: HullWater): void {
  offX = 0;
  offY = 0;
  if (h.broken || h.count <= h.ahead) return;
  const P = h.pts;
  const s0 = h.s - h.len / 2;
  const b = h.at(h.ahead);
  let x = P[b]!;
  let y = P[b + 1]!;
  const a = h.ahead > 0 ? h.at(h.ahead - 1) : -1; // すぐ前の点（まだ船体の下）
  if (a < 0 || P[a + 7] === 0) return;
  const f = clamp01((s0 - P[b + 4]!) / Math.max(1, P[a + 4]! - P[b + 4]!));
  x += (P[a]! - x) * f;
  y += (P[a + 1]! - y) * f;
  offX = h.x - h.fx * h.len * 0.5 - x;
  offY = h.y - h.fy * h.len * 0.5 - y;
}

/** 通った道の水（下から順に）。stride は点を飛ばす数 */
export function drawTrail(pen: QuadPen, h: HullWater, now: number, stride: number): void {
  clock = now;
  tailS = h.count > 0 ? h.pts[h.at(h.count - 1) + 4]! : h.s;
  sternOffset(h);
  strip(pen, h, ARM_L, now, stride);
  strip(pen, h, ARM_R, now, stride);
  slick = gfxLevel.detail * clamp01((h.beam * pen.scale - SLICK_PX[0]) / (SLICK_PX[1] - SLICK_PX[0]));
  if (slick > 0 && h.art.slick[1] > 0) { // 撫でられた水の道と、離れて漂う切れ端は、絵の重さの段 1 から描かない
    strip(pen, h, SLICK_L, now, stride);
    strip(pen, h, SLICK_R, now, stride);
  }
  if (h.art.ribbonA[0] > 0) strip(pen, h, RIBBON, now, stride);
  else {
    if (gfxLevel.detail > 0) strip(pen, h, RAGS, now, stride);
    strip(pen, h, BROKEN, now, stride);
  }
  strip(pen, h, CHURN, now, stride);
  if (h.art.planes && h.k > 0.5) {
    if (pen.scale > 0.75) strip(pen, h, PLUME_DARK, now, 1);
    strip(pen, h, PLUME, now, 1);
  }
}
