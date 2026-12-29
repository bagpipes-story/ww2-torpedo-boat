// 影の地図: 16 の方位（22.5° おき）それぞれから、月の高さの光が来た時の日なたの割合を焼く（半分の細かさ・1 画素に 4 方位 × 4 枚。表の C の区画）。
// 光の来る側から順に「影の屋根」（高さが 1 画素ごとに光の傾きだけ下がる）を引き継ぐ 1 回の走査なので、1 方位の仕事は画素の数だけ（光線を何十歩も進めない＝細い砲身やマストの影も切れない）。
// 描画の側は、艦の向きに合わせて隣り合う 2 方位を混ぜる（月）・爆発や砲口の光もその方位の影をそのまま使う。Phaser に依らない。

export const SHADOW_DIRS = 16;

/** z を半分の細かさへ（2 × 2 の一番高い所と平均の間＝細い物が消えない） */
export function halfHeights(z: Float32Array, w: number, h: number, hw: number, hh: number, out: Float32Array): Float32Array {
  for (let j = 0; j < hh; j++) {
    const a = Math.min(h - 1, j * 2) * w;
    const b = Math.min(h - 1, j * 2 + 1) * w;
    for (let i = 0; i < hw; i++) {
      const p = i * 2 < w ? i * 2 : w - 1;
      const q = p + 1 < w ? p + 1 : p;
      const z0 = z[a + p]!;
      const z1 = z[a + q]!;
      const z2 = z[b + p]!;
      const z3 = z[b + q]!;
      let m = z0 > z1 ? z0 : z1;
      if (z2 > m) m = z2;
      if (z3 > m) m = z3;
      out[j * hw + i] = m * 0.6 + (z0 + z1 + z2 + z3) * 0.1;
    }
  }
  return out;
}

/** z（w × h。1 単位 d 画素）の 16 方位の日なたを data（幅 stride 画素の RGBA）の x0 の列から書く。tan は光の高さ（水平 1 単位ごとの下がり）・skip は船体の外の余白（画素。海の側の影は読まれないので飛ばす） */
export function writeShadows(z: Float32Array, w: number, h: number, d: number, tan: number, data: Uint8Array, stride: number, x0: number, skip = 0): void {
  for (let k = 0; k < SHADOW_DIRS; k++) writeShadow(k, z, w, h, d, tan, data, stride, x0, skip);
}
/** 方位 k の 1 枚（大きな絵は方位ごとに分けて進める） */
export function writeShadow(k: number, z: Float32Array, w: number, h: number, d: number, tan: number, data: Uint8Array, stride: number, x0: number, skip = 0): void {
  // 端の外を読む分の余白つきの「影の屋根」
  const s0 = new Float32Array(Math.max(w, h) + 4);
  const s1 = new Float32Array(Math.max(w, h) + 4);
  const page = k >> 2;
  const base = ((page & 1) * h * stride + x0 + (page >> 1) * w) * 4 + (k & 3);
  const a = (k * 2 * Math.PI) / SHADOW_DIRS;
  // 光の来る向き（艦首が −y）
  const lx = Math.sin(a);
  const ly = -Math.cos(a);
  const horiz = Math.abs(lx) > Math.abs(ly);
  const major = horiz ? lx : ly;
  const minor = (horiz ? ly : lx) / Math.abs(major);
  const drop = tan / (d * Math.abs(major));
  const nMaj = horiz ? w : h;
  const nMin = horiz ? h : w;
  const zMaj = horiz ? 1 : w;
  const zMin = horiz ? w : 1;
  const oMaj = horiz ? 4 : stride * 4;
  const oMin = horiz ? stride * 4 : 4;
  const m0 = Math.floor(minor);
  const fr = minor - m0;
  let prev = s0;
  let cur = s1;
  prev.fill(-1e3);
  cur.fill(-1e3);
  for (let n = skip; n < nMaj - skip; n++) {
    const p = major > 0 ? nMaj - 1 - n : n; // 光の側の縁から遠い側へ
    let c = p * zMaj + skip * zMin;
    let o = base + p * oMaj + skip * oMin;
    for (let q = skip; q < nMin - skip; q++, c += zMin, o += oMin) {
      // 1 つ光の側の列の、斜めの分だけずれた所（線形に混ぜる）
      const r0 = prev[q + m0 + 2]!;
      const roof = r0 + (prev[q + m0 + 3]! - r0) * fr - drop;
      const zc = z[c]!;
      const depth = roof - zc;
      cur[q + 2] = depth > 0 ? roof : zc;
      data[o] = depth <= 0.12 ? 255 : depth >= 1.05 ? 0 : 255 - (depth - 0.12) * 274;
    }
    const t = prev;
    prev = cur;
    cur = t;
  }
}
