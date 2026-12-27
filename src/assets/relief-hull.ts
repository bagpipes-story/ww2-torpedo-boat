// 船体の高さの地図: 水面から立ち上がる舷（艦首は反って高い）・張り出し・甲板のゆるい丸み・船首楼の段と、甲板の素材（木の板・リノリウムと押さえ金・鋼板の継ぎ目）。
// 輪郭は config/ship-art-config・boat-art-config の表のまま（1 画素だけ内へ＝縁がなめらかに溶ける）。Phaser に依らない。乱数は使わない（板ごとのむらはハッシュ）。
import { hullHalfWidthAt } from './boat-shape';
import { MAT, type ReliefField } from './relief-field';
import { deckNoise, hash2 } from './relief-noise';

type Stations = readonly (readonly [number, number])[];
export type DeckStyle = 'plank' | 'lino' | 'plate' | 'ply';
export interface HullSpec {
  readonly L: number;
  readonly B: number;
  readonly hull: Stations;
  readonly deckEdge: Stations;
  /** 甲板の高さ・舷の見える幅・甲板の丸み・艦首の反り（単位） */
  readonly deckH: number;
  readonly sideW: number;
  readonly camber: number;
  readonly sheer: number;
  /** 船首楼の段 [位置（長さの割合）, 後ろの甲板の下がり]（無ければ null） */
  readonly step: readonly [number, number] | null;
  /** 甲板の素材: deck は全体・zone の内は木の板 */
  readonly deck: DeckStyle;
  readonly plankZone: readonly [number, number] | null;
  /** 甲板の縁の溝の暗さ（明るさの倍。省けば 0.6。白い自艇は浅く＝縁の灰色の帯で艇が鼠色に見えない） */
  readonly gutter?: number;
}

/** 位置 y の甲板の高さ（中心線の丸みは除く） */
export function deckHeightAt(h: HullSpec, y: number): number {
  const f = y / h.L;
  const s = Math.max(0, 1 - f / 0.3);
  const a = Math.max(0, (f - 0.8) / 0.2);
  let z = h.deckH + h.sheer * s * s + h.sheer * 0.18 * a * a;
  if (h.step && f > h.step[0]) z -= h.step[1];
  return z;
}

/** 半幅の表をなめらかにつなぐ（点は通り、間は折れ線でなく単調な 3 次＝点の少ない艇と駆逐艦の輪郭の角が立たない） */
export function smoothHalf(st: Stations, half: number): (f: number) => number {
  const n = st.length;
  const s: number[] = [];
  for (let i = 0; i + 1 < n; i++) s.push((st[i + 1]![1] - st[i]![1]) / Math.max(1e-6, st[i + 1]![0] - st[i]![0]));
  const m = st.map((_, i) => {
    if (i === 0) return s[0]! * 1.15;
    if (i === n - 1) return s[n - 2]!;
    const [a, b] = [s[i - 1]!, s[i]!];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let i = 0;
  return (f) => {
    if (f <= 0) return st[0]![1] * half;
    if (f >= 1) return st[n - 1]![1] * half;
    while (i > 0 && f < st[i]![0]) i--;
    while (i < n - 2 && f > st[i + 1]![0]) i++;
    const [x0, y0] = st[i]!;
    const [x1, y1] = st[i + 1]!;
    const h = x1 - x0;
    const t = (f - x0) / h;
    const u = 1 - t;
    return (u * u * (1 + 2 * t) * y0 + t * t * (3 - 2 * t) * y1 + h * t * u * (u * m[i]! - t * m[i + 1]!)) * half;
  };
}

/** 点の粗い輪郭（駆逐艦・艇・輸送船）は、前後 3% の平均で肩の角を丸める（先端と艦尾の端は動かない） */
function roundHalf(st: Stations, half: number): (f: number) => number {
  const g = smoothHalf(st, half);
  if (st.length > 16) return g;
  return (f) => {
    const w = Math.max(0, Math.min(0.032, f, 1 - f));
    let s = 0;
    for (let i = -3; i <= 3; i++) s += g(f + (w * i) / 3);
    return s / 7;
  };
}

/** 甲板の模様の色むら（板 1 枚ごと・リノリウムの帯・鋼板の継ぎ目）。乱数ではなくハッシュ */
function deckTone(style: DeckStyle, x: number, y: number): number {
  if (style === 'plank' || style === 'ply') {
    const ply = style === 'ply';
    const pw = ply ? 1.05 : 1.35;
    const col = Math.floor(x / pw);
    const v = 0.9 + 0.2 * hash2(col, Math.floor((y + hash2(col, 7) * 26) / (ply ? 9 : 17)));
    return Math.abs(x / pw - col - 0.5) > 0.41 ? v * 0.86 : v;
  }
  if (style === 'lino') {
    const q = Math.round(y / 4.6);
    const v = 0.95 + 0.1 * hash2(q, x < 0 ? 3 : 4);
    return Math.abs(y / 4.6 - q) * 4.6 < 0.22 ? v * 1.22 : v;
  }
  const a = Math.floor(y / 7);
  const v = 0.93 + 0.14 * hash2(a, Math.floor(x / 5.5 + (a % 2) * 0.5));
  return Math.abs(y / 7 - Math.round(y / 7)) * 7 < 0.18 ? v * 0.8 : v;
}

/** 船体を地図に置き、縁までの符号つきの距離（単位。内が正）を船体の近くだけ dist に書く（遠い海の側は relief-edge が埋める） */
export function carveHull(F: ReliefField, h: HullSpec, dist: Float32Array): void {
  const { w, d, pad } = F;
  const rows = F.h;
  const cx = h.B / 2;
  const inset = 1 / d;
  const out = new Float32Array(rows);
  const deck = new Float32Array(rows);
  const halfO = roundHalf(h.hull, h.B / 2);
  const halfD = h.deckEdge === h.hull ? halfO : roundHalf(h.deckEdge, h.B / 2);
  for (let j = 0; j < rows; j++) {
    const q = Math.min(1, Math.max(0, (j + 0.5 - pad) / d / h.L)); // 船体の前後の外の行は端の幅のまま（縁の距離を端の外へ続ける）
    out[j] = halfO(q) - inset;
    deck[j] = halfD(q) - inset;
  }
  const near = 5 * inset; // 船体のすぐ外の、輪郭の式のまま書く幅
  const base: DeckStyle = h.deck;
  const zone = h.plankZone;
  const gutter = h.gutter ?? 0.6;
  for (let j = 0; j < rows; j++) {
    const hwO = out[j]!;
    const y = (j + 0.5 - pad) / d;
    const q = 3;
    const slope = (out[Math.min(rows - 1, j + q)]! - out[Math.max(0, j - q)]!) / ((2 * q) / d);
    const cosA = 1 / Math.sqrt(1 + slope * slope);
    const hwD = deck[j]!;
    const zd = deckHeightAt(h, y);
    const end = Math.min(h.L - inset - y, y - inset * 0.5); // 艦尾の板と艦首の先
    if (end < -near) continue;
    const i0 = Math.max(0, Math.floor((cx - hwO - near) * d + pad));
    const i1 = Math.min(w, Math.ceil((cx + hwO + near) * d + pad) + 1);
    const sideA = 0.94 + 0.12 * hash2(Math.floor(y / 5), 1);
    const sideB = 0.94 + 0.12 * hash2(Math.floor(y / 5), 2);
    const bulge = hwO - hwD > 0.6;
    for (let i = i0; i < i1; i++) {
      const x = (i + 0.5 - pad) / d;
      const dx = Math.abs(x - cx);
      const lat = (hwO - dx) * cosA;
      const dO = lat < 0 && end < 0 ? -Math.hypot(lat, end) : Math.min(lat, end);
      if (dO < -near) continue;
      const k = j * w + i;
      dist[k] = dO;
      if (dO * d + 0.5 <= 0) continue;
      const dD = Math.min((hwD - dx) * cosA, end);
      const sideV = x < cx ? sideA : sideB;
      if (dD < h.sideW + inset) {
        if (dD <= 1.5 * inset && bulge) {
          // 張り出し（水線のすぐ上の丸い段）。舷との境は 3 画素でゆるく溶かす（斜めの縁が破線にならない）
          const t = Math.max(0, Math.min(1, dO / Math.max(0.5, dO - dD)));
          F.set(k, 0.6 + h.deckH * 0.32 * Math.sqrt(t), MAT.bulge, 1);
          if (dO < 0.5 + inset) F.set(k, F.z[k]!, MAT.boot, 1, Math.min(1, (0.5 - dO) * d + 0.5));
        }
        const on = bulge ? dD * d * 0.33 + 0.5 : dO * d + 1;
        if (on <= 0) continue;
        // 舷: 水線から甲板の縁へ（上ほど立つ）
        const t = Math.max(0, Math.min(1, dD / h.sideW));
        const foot = bulge ? h.deckH * 0.34 : 0.3;
        F.set(k, foot + (zd - foot) * (1 - (1 - t) * (1 - t)), MAT.hull, sideV, Math.min(1, on));
        const b = (h.sideW * 0.24 - dO) * d + 0.5; // 水線の暗い帯
        if (b > 0) F.set(k, F.z[k]!, MAT.boot, 1, Math.min(1, b));
      }
      const a = (dD - h.sideW) * d * 0.7 + 0.5;
      if (a <= 0) continue;
      const u = dx / Math.max(1, hwD);
      // 大きなむら（踏まれた所・潮の跡）と、縁の水はけの溝
      let v = 0.84 + 0.32 * deckNoise(x * 0.25 + 11, y * 0.1);
      if (dD < h.sideW + 0.8) v *= gutter + ((1 - gutter) * Math.max(0, dD - h.sideW)) / 0.8;
      const z = zd + h.camber * (1 - u * u);
      let style = base;
      if (zone) {
        // 木の甲板の前後の端は、板ごとに少しずれて鋼の甲板に替わる（まっすぐな切れ目にしない）
        const off = 5 * hash2(Math.floor((x - cx) / 1.35), 41);
        if (y > zone[0] * h.L + off && y < zone[1] * h.L - off) style = 'plank';
      }
      const mat = style === 'plank' || style === 'ply' ? MAT.wood : style === 'lino' ? MAT.lino : MAT.steelDeck;
      F.set(k, z, mat, v * deckTone(style, x - cx, y), Math.min(1, a));
    }
  }
}
