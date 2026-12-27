// 掃海済みの水路（us_07）の帯の輪郭: つながった区間の真ん中の線から half m の内だけの 1 つの多角形（曲がりの外の側は丸く、内の側は 2 本の縁の交わる点）。
// 区間ごとの四角を重ねると、曲がり角で濃さが二重になり角ばって見えた。中の点はどれも、どこかの区間から half m の内＝水路の本当の広さより外を塗らない。Phaser に依らない。
export interface LaneSeg { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
interface Pt { x: number; y: number }

/** 曲がりの外の弧の刻み（ラジアン） */
const ARC = 0.12;

/** 片側の縁（side −1 左・1 右）。区間は前の終わりが次の始まり */
function edge(S: readonly LaneSeg[], half: number, side: number): Pt[] {
  const out: Pt[] = [];
  const dir = S.map((l) => Math.atan2(l.y1 - l.y0, l.x1 - l.x0));
  const at = (x: number, y: number, a: number): Pt => ({ x: x - Math.sin(a) * half * side, y: y + Math.cos(a) * half * side });
  out.push(at(S[0]!.x0, S[0]!.y0, dir[0]!));
  for (let i = 0; i + 1 < S.length; i++) {
    const { x1: x, y1: y } = S[i]!;
    const a = dir[i]!;
    const turn = Math.atan2(Math.sin(dir[i + 1]! - a), Math.cos(dir[i + 1]! - a));
    if (turn * side > 0) { // 内の側: 縁どうしの交わる点
      const m = half / Math.max(0.3, Math.cos(turn / 2));
      const b = a + turn / 2;
      out.push({ x: x - Math.sin(b) * m * side, y: y + Math.cos(b) * m * side });
      continue;
    }
    const n = Math.max(1, Math.ceil(Math.abs(turn) / ARC));
    for (let k = 0; k <= n; k++) out.push(at(x, y, a + (turn * k) / n));
  }
  const e = S[S.length - 1]!;
  out.push(at(e.x1, e.y1, dir[dir.length - 1]!));
  return out;
}

/** 帯の輪郭（右の縁を行き、左の縁を戻る） */
export function laneOutline(S: readonly LaneSeg[], half: number): Pt[] {
  return S.length === 0 ? [] : [...edge(S, half, 1), ...edge(S, half, -1).reverse()];
}

/** 区間の並びを、つながった帯ごとに分ける（前の帯の終わりから始まれば同じ帯）。ほかの帯の角で終わる枝は、その帯の縁の手前で止める＝重なった所だけ濃くならない */
export function laneBands(S: readonly LaneSeg[], half: number): LaneSeg[][] {
  const bands: LaneSeg[][] = [];
  for (const l of S) {
    const b = bands.find((x) => x[x.length - 1]!.x1 === l.x0 && x[x.length - 1]!.y1 === l.y0);
    if (b) b.push(l);
    else bands.push([l]);
  }
  bands.forEach((b, i) => {
    const e = b[b.length - 1]!;
    if (!bands.some((x, j) => j !== i && x.some((l) => (l.x0 === e.x1 && l.y0 === e.y1) || (l.x1 === e.x1 && l.y1 === e.y1)))) return;
    const len = Math.hypot(e.x1 - e.x0, e.y1 - e.y0);
    const k = Math.max(0.01, 1 - half / len);
    if (b.length === 1) b[0] = { x0: e.x0, y0: e.y0, x1: e.x0 + (e.x1 - e.x0) * k, y1: e.y0 + (e.y1 - e.y0) * k };
  });
  return bands;
}
