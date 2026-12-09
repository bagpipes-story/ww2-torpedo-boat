// 画面の端の印の並べ直し（v0.10.3 IP2。ui/edge-pack・ui/raid-markers）: 離れていれば動かさない・同じ所に集まれば道に沿って gap おきに元の点の周りへ広げる・重い印は動かさない・
// 右下の角の区間と角の両脇（cornerPx）には置かない・道の端では内へ寄せる・角をまたいでも離れる・確保なし（毎フレームの口に new が無い）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EdgePack, type EdgePackRect } from '../src/ui/edge-pack';

/** 論理 1280 × 720 の画面の隊の印の縁に近い矩形と右下の角（左 56・上 150・右 1100・下 664・角は x > 800 かつ y > 560）・角の両脇 72 */
const R: EdgePackRect = { left: 56, top: 150, right: 1100, bottom: 664, keepLeft: 800, keepTop: 560, cornerPx: 72, keepTopLeftX: 56, keepTopLeftY: 150 };
const C = R.cornerPx;
const GAP = 150;

/** 点を足して並べ、add の順の点を返す */
function packOf(points: readonly [number, number, number?][], gap = GAP): [number, number][] {
  const p = new EdgePack(points.length);
  p.begin(R);
  for (const [x, y, wt] of points) p.add(R, x, y, wt ?? 1);
  p.solve(R, gap);
  return points.map((_, i) => [p.outX[i]!, p.outY[i]!]);
}

const E = 1e-6;
/** 使える縁の上か（矩形の周のうち、右下の角の区間と角の両脇を除いた所） */
function onPath([x, y]: [number, number]): boolean {
  if (Math.abs(y - R.bottom) < E) return x >= R.left + C - E && x <= R.keepLeft + E;
  if (Math.abs(x - R.left) < E) return y >= R.top + C - E && y <= R.bottom - C + E;
  if (Math.abs(y - R.top) < E) return x >= R.left + C - E && x <= R.right + E;
  if (Math.abs(x - R.right) < E) return y >= R.top + C - E && y <= R.keepTop + E;
  return false;
}

/** 道のり（下の縁の keepLeft から時計回り。角の両脇と右下の角を除いてつないだ長さ） */
function pathU([x, y]: [number, number]): number {
  const wb = R.keepLeft - (R.left + C);
  const hl = R.bottom - R.top - 2 * C;
  const wt = R.right - (R.left + C);
  if (Math.abs(y - R.bottom) < E && x > R.left + E) return R.keepLeft - x;
  if (Math.abs(x - R.left) < E) return wb + (R.bottom - C - y);
  if (Math.abs(y - R.top) < E) return wb + hl + (x - (R.left + C));
  return wb + hl + wt + (y - (R.top + C));
}

/** 道のりの隣どうしの最小の間（区間のつなぎ目の 0.5 px を数えないので、つなぎ目をまたぐ組は gap より最大 1.5 px 短く出る） */
function minPathGap(pts: readonly [number, number][]): number {
  const u = pts.map(pathU).sort((a, b) => a - b);
  let m = Infinity;
  for (let i = 1; i < u.length; i++) m = Math.min(m, u[i]! - u[i - 1]!);
  return m;
}

describe('EdgePack（ui/edge-pack）', () => {
  it('離れていれば動かさない（上・左・下・右の縁）', () => {
    const pts: [number, number][] = [[300, R.top], [700, R.top], [R.left, 400], [400, R.bottom], [R.right, 300]];
    const out = packOf(pts);
    out.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(pts[i]![0], 6);
      expect(p[1]).toBeCloseTo(pts[i]![1], 6);
    });
  });

  it('同じ点に 3 本なら、縁に沿って gap おきに元の点を真ん中に広げる（重みが同じ）', () => {
    const out = packOf([[R.left, 400], [R.left, 400], [R.left, 400]]);
    const ys = out.map((p) => p[1]).sort((a, b) => a - b);
    expect(out.every((p) => Math.abs(p[0] - R.left) < 1e-6)).toBe(true);
    expect(ys[0]).toBeCloseTo(400 - GAP, 6);
    expect(ys[1]).toBeCloseTo(400, 6);
    expect(ys[2]).toBeCloseTo(400 + GAP, 6);
  });

  it('重い印（旗艦）は動かさず、ほかの印をその両側へ（上の縁）', () => {
    const out = packOf([[500, R.top, 1e6], [510, R.top], [490, R.top]]);
    expect(out[0]![0]).toBeCloseTo(500, 3);
    const xs = [out[1]![0], out[2]![0]].sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(500 - GAP, 3);
    expect(xs[1]).toBeCloseTo(500 + GAP, 3);
  });

  it('上の縁より上の点（旗艦の印は上の余白が小さい）は上の縁として並べる', () => {
    const out = packOf([[500, R.top - 38, 1e6], [500, R.top]]);
    expect(Math.abs(out[1]![0] - 500)).toBeCloseTo(GAP, 3);
  });

  it('右下の角の区間と角の両脇には置かない（道のりで一番近い区間の端へ。端の近くの塊は内へ寄せる）', () => {
    expect(packOf([[R.right, 620]])[0]).toEqual([R.right, R.keepTop]);
    expect(packOf([[1000, R.bottom]])[0]).toEqual([R.keepLeft, R.bottom]);
    // 左の縁の上の角の下（角の両脇）は左の縁の区間の端へ・上の縁の左の角の右は上の縁の区間の頭へ・左の縁の下の角の 10 px 上は道のりで近い左の縁の区間の頭へ（下の縁の区間の端は 82 px・左は 62 px）
    expect(packOf([[R.left, R.top + 20]])[0]).toEqual([R.left, R.top + C]);
    expect(packOf([[R.left + 20, R.top]])[0]).toEqual([R.left + C, R.top]);
    expect(packOf([[R.left, R.bottom - 10]])[0]).toEqual([R.left, R.bottom - C]);
    expect(packOf([[R.left + 10, R.bottom]])[0]).toEqual([R.left + C, R.bottom]);
    // 右の縁の上の角の下: 30 px なら上の縁の終わり（右上の角。上の縁は右の角まで使える）・50 px なら右の縁の区間の頭
    expect(packOf([[R.right, R.top + 30]])[0]).toEqual([R.right, R.top]);
    expect(packOf([[R.right, R.top + 50]])[0]).toEqual([R.right, R.top + C]);
    const near = packOf([[R.right, 550], [R.right, 550], [R.right, 550]]);
    for (const p of near) expect(onPath(p)).toBe(true);
    expect(Math.max(...near.map((p) => p[1]))).toBeCloseTo(R.keepTop, 6);
    expect(minPathGap(near)).toBeGreaterThanOrEqual(GAP - 1.5);
  });

  it('9 本が同じ所に集まっても、みな使える縁の上で道のりで gap 以上離れ、角をまたぐ組も画面で離れる', () => {
    for (const at of [[R.left, R.top + 10], [R.left + 5, R.top], [R.right, R.top + 20], [R.left, R.bottom - 5], [700, R.bottom], [R.right, 300]] as [number, number][]) {
      const out = packOf(Array.from({ length: 9 }, () => at));
      for (const p of out) expect(onPath(p), `${at} → ${p}`).toBe(true);
      expect(minPathGap(out)).toBeGreaterThanOrEqual(GAP - 1.5);
      // 角の両脇を空けるので、別の縁の 2 本は角の両脇の分（√2 × cornerPx）より近づかない
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i]![0] - out[j]![0], out[i]![1] - out[j]![1])).toBeGreaterThanOrEqual(Math.min(GAP, Math.SQRT2 * C) - 1e-6);
    }
  });

  it('左上の HUD の塊（一時停止と衛星）の左と上は使わない: 上の縁は keepTopLeftX から・左の縁は keepTopLeftY まで（中の点は道のりで近い端へ）', () => {
    const k: EdgePackRect = { ...R, keepTopLeftX: 260, keepTopLeftY: 430 };
    const one = (x: number, y: number): [number, number] => {
      const p = new EdgePack(1);
      p.begin(k);
      p.add(k, x, y, 1);
      p.solve(k, GAP);
      return [p.outX[0]!, p.outY[0]!];
    };
    expect(one(200, R.top)).toEqual([260, R.top]);
    expect(one(400, R.top)).toEqual([400, R.top]);
    expect(one(R.left, 300)).toEqual([R.left, 430]);
    expect(one(R.left, 500)).toEqual([R.left, 500]);
    // 塊の内側の角（左上）は道のりで近い方: 左の縁の上 30 px は左の縁の端（430）より上の縁の頭（260）が近い
    expect(one(R.left, R.top + 30)).toEqual([260, R.top]);
    // 9 本が左上に集まっても塊の左と上には置かない
    const p = new EdgePack(9);
    p.begin(k);
    for (let i = 0; i < 9; i++) p.add(k, R.left, 300, 1);
    p.solve(k, GAP);
    for (let i = 0; i < 9; i++) {
      const x = p.outX[i]!;
      const y = p.outY[i]!;
      expect(!(Math.abs(y - R.top) < 1e-6 && x < 260 - 1e-6) && !(Math.abs(x - R.left) < 1e-6 && y < 430 - 1e-6)).toBe(true);
    }
  });

  it('並びは道の順を保つ（交差しない）・足した数が cap を越えれば -1', () => {
    const out = packOf([[R.left, 300], [R.left, 310], [R.left, 320]]);
    // 左の縁の道は下から上へ: y の大きい（下の）点が先
    expect(out[2]![1]).toBeGreaterThan(out[1]![1]);
    expect(out[1]![1]).toBeGreaterThan(out[0]![1]);
    const p = new EdgePack(1);
    p.begin(R);
    expect(p.add(R, R.left, 300, 1)).toBe(0);
    expect(p.add(R, R.left, 300, 1)).toBe(-1);
    expect(p.count).toBe(1);
  });

  it('毎フレームの口（begin・add・solve・place）は確保しない（new・配列の map/filter・オブジェクトのリテラルなし）', () => {
    const s = readFileSync('src/ui/edge-pack.ts', 'utf8');
    for (const name of ['begin', 'add', 'solve', 'place']) {
      const head = s.indexOf(`  ${name === 'place' ? 'private place' : name}(`);
      expect(head, name).toBeGreaterThan(0);
      let depth = 0;
      let i = s.indexOf('{', head);
      const start = i;
      for (; i < s.length; i++) {
        if (s[i] === '{') depth++;
        else if (s[i] === '}' && --depth === 0) break;
      }
      const body = s.slice(start, i);
      expect(body, name).not.toMatch(/\bnew\s/);
      expect(body, name).not.toMatch(/\.(map|filter|slice|concat)\(/);
      expect(body, name).not.toMatch(/\{\s*\w+\s*:/);
    }
  });
});
