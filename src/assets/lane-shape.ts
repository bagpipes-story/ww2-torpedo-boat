// 掃海済みの水路（us_07）の帯の形: つながった区間を 1 本の帯に（曲がりの外の側は丸く、内の側は 2 本の縁の交わる点）、縁へ soft m でなめらかに消える行の並びにする。
// 区間ごとの四角を重ねると、曲がり角で濃さが二重になり角ばって見えた。どの点も、どこかの区間から half m の内＝水路の本当の広さより外を塗らない。形は 1 回だけ作り、描く側は行をなぞるだけ。Phaser に依らない。
export interface LaneSeg { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** 行 1 つの数: 左の縁・左の芯・右の芯・右の縁（世界の x, y）と、行の濃さ 0〜1。縁の濃さはいつも 0 */
export const LANE_ROW = 9;
/** 曲がりの外の弧の刻み（ラジアン） */
const ARC = 0.12;

/** 区間の並びを、つながった帯ごとに分ける（前の帯の終わりから始まれば同じ帯） */
export function laneBands(S: readonly LaneSeg[]): LaneSeg[][] {
  const bands: LaneSeg[][] = [];
  for (const l of S) {
    const b = bands.find((x) => x[x.length - 1]!.x1 === l.x0 && x[x.length - 1]!.y1 === l.y0);
    if (b) b.push(l);
    else bands.push([l]);
  }
  return bands;
}

/** 帯ごとの行の並び。帯の端は soft m で消える。ほかの帯の角で終わる枝は、その帯の縁から芯までの間で消える＝重なった所の濃さの和が変わらない */
export function laneRows(S: readonly LaneSeg[], half: number, soft: number): Float32Array[] {
  const bands = laneBands(S);
  return bands.map((b, i) => {
    const out: number[] = [];
    const dir = b.map((l) => Math.atan2(l.y1 - l.y0, l.x1 - l.x0));
    /** 点 (x, y)・区間の向き a の行。turn（曲がり全体の角）があれば、内の側（turn の向く側）は 2 本の縁の交わる点 */
    const row = (x: number, y: number, a: number, k: number, from = a, turn = 0): void => {
      for (const [side, off] of [[-1, half], [-1, half - soft], [1, half - soft], [1, half]] as const) {
        const inner = turn * side > 0;
        const q = inner ? from + turn / 2 : a;
        const m = inner ? off / Math.max(0.3, Math.cos(turn / 2)) : off;
        out.push(x - Math.sin(q) * m * side, y + Math.cos(q) * m * side);
      }
      out.push(k);
    };
    const first = b[0]!;
    row(first.x0, first.y0, dir[0]!, 0);
    row(first.x0 + Math.cos(dir[0]!) * soft, first.y0 + Math.sin(dir[0]!) * soft, dir[0]!, 1);
    for (let s = 0; s + 1 < b.length; s++) {
      const a = dir[s]!;
      const turn = Math.atan2(Math.sin(dir[s + 1]! - a), Math.cos(dir[s + 1]! - a));
      const n = Math.max(1, Math.ceil(Math.abs(turn) / ARC));
      for (let k = 0; k <= n; k++) row(b[s]!.x1, b[s]!.y1, a + (turn * k) / n, 1, a, turn);
    }
    const e = b[b.length - 1]!;
    const a = dir[dir.length - 1]!;
    const joins = bands.some((x, j) => j !== i && x.some((l) => (l.x0 === e.x1 && l.y0 === e.y1) || (l.x1 === e.x1 && l.y1 === e.y1)));
    const back = joins ? half : soft; // 濃い所の終わり（帯の終わりの点から手前へ m）
    row(e.x1 - Math.cos(a) * back, e.y1 - Math.sin(a) * back, a, 1);
    row(e.x1 - Math.cos(a) * (back - soft), e.y1 - Math.sin(a) * (back - soft), a, 0);
    return new Float32Array(out);
  });
}

/** 縁の光の筋の行 1 つの数: 外（縁）・山・内の点（世界の x, y）と、行の濃さ 0〜1（山の濃さ。外と内は 0） */
export const LANE_LINE = 7;

/** 点 (x, y) から区間 l までの距離 m */
function distTo(l: LaneSeg, x: number, y: number): number {
  const dx = l.x1 - l.x0;
  const dy = l.y1 - l.y0;
  const t = Math.min(1, Math.max(0, ((x - l.x0) * dx + (y - l.y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - l.x0 - dx * t, y - l.y0 - dy * t);
}

/** 水路の両縁の内側に沿う、幅 w m のやわらかい光の筋（縁ごとに 1 本。長い区間は step m ごとに割る）。ほかの帯の口を横切る所では消える＝枝の入口をふさがない */
export function laneLines(S: readonly LaneSeg[], half: number, w: number, step = 40): Float32Array[] {
  const bands = laneBands(S);
  const out: Float32Array[] = [];
  laneRows(S, half, w).forEach((r, i) => {
    const others = bands.flatMap((b, j) => (j === i ? [] : b));
    for (const [a, b] of [[0, 2], [6, 4]] as const) {
      const line: number[] = [];
      for (let o = 0; o + LANE_ROW < r.length; o += LANE_ROW) {
        const at = (c: number, t: number): number => r[o + c]! + (r[o + LANE_ROW + c]! - r[o + c]!) * t;
        const n = Math.max(1, Math.ceil(Math.hypot(at(a, 1) - at(a, 0), at(a + 1, 1) - at(a + 1, 0)) / step));
        for (let k = o === 0 ? 0 : 1; k <= n; k++) {
          const t = k / n;
          const [ox, oy, ix, iy] = [at(a, t), at(a + 1, t), at(b, t), at(b + 1, t)];
          const px = (ox + ix) / 2;
          const py = (oy + iy) / 2;
          const near = others.length === 0 ? Infinity : Math.min(...others.map((l) => distTo(l, px, py)));
          const swell = 0.72 + 0.28 * Math.sin(px * 0.026 + py * 0.019) * Math.sin(px * 0.011 - py * 0.017 + 1); // 海の面の筋らしく、濃さがゆるくうねる（定規の線に見えない）
          line.push(ox, oy, px, py, ix, iy, swell * at(8, t) * Math.min(1, Math.max(0, (near - half + w) / (w * 2))));
        }
      }
      out.push(new Float32Array(line));
    }
  });
  return out;
}
