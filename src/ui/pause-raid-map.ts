// 一時停止の「今の戦況」の図の中身（v0.13.12。純粋・開いた時に 1 回だけ）: 殴り込みの世界の今の位置を、海の四角を枠に収めた図へ。敵の艦と味方の位置は戦闘の画面と端の印がもう見せている物だけ。
// 艦は位置の縮尺より大きく描く（形と向きが見える大きさ）。隊の番号は 8 方向の候補のうち、ほかの物と重ならない所へ。
import type { RaidWorld } from '../core/raid-types';
import { raidLeaderOf } from '../core/raid-manual';

export type RaidMarkKind = 'flag' | 'enemy' | 'ally' | 'squad' | 'own' | 'wreck';
export interface RaidMapMark {
  readonly kind: RaidMarkKind;
  readonly x: number;
  readonly y: number;
  readonly deg: number;
  /** 描く長さ px */
  readonly len: number;
  /** 隊の番号（隊だけ。ほかは ''） */
  readonly label: string;
  /** 番号の真ん中 */
  readonly lx: number;
  readonly ly: number;
}
export interface RaidMap {
  readonly ox: number;
  readonly oy: number;
  /** 1 m の px */
  readonly s: number;
  readonly w: number;
  readonly h: number;
  readonly marks: readonly RaidMapMark[];
}

/** 図の余白と、艦の長さ（m）から描く長さ px・番号の大きさ */
const PAD = 10;
const drawLen = (m: number): number => 9 + m * 0.085;
export const RAID_MAP_NUM_PX = 16;
const NUM_R = 9;
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), -Math.cos((i * Math.PI) / 4)] as const);

export function raidPauseMap(w: RaidWorld, boarded: number, pw: number, ph: number): RaidMap {
  const b = w.setup.bounds;
  const s = Math.min((pw - 2 * PAD) / b.width, (ph - 2 * PAD) / b.height);
  const ox = (pw - b.width * s) / 2;
  const oy = (ph - b.height * s) / 2;
  const marks: RaidMapMark[] = [];
  const put = (kind: RaidMarkKind, st: { x: number; y: number; headingDeg: number }, len: number, label = ''): void => {
    marks.push({ kind, x: ox + st.x * s, y: oy + st.y * s, deg: st.headingDeg, len, label, lx: 0, ly: 0 });
  };
  w.ships.forEach((q, i) => put(q.sinking ? 'wreck' : i === 0 ? 'flag' : 'enemy', q.state, drawLen(q.kit.lengthM)));
  for (const a of w.allies) if (!a.gone) put(a.afloat ? 'ally' : 'wreck', a.state, drawLen(a.kit.lengthM));
  const heads: number[] = [];
  w.squads.forEach((q, i) => {
    const lead = raidLeaderOf(q);
    if (!lead) return;
    for (const c of q.boats) if (c !== lead && c.afloat && !c.gone) put(i === boarded ? 'own' : 'squad', c.state, 9);
    heads.push(marks.length);
    put(i === boarded ? 'own' : 'squad', lead.state, 14, String(i + 1));
  });
  // 番号の置き場（隊ごとに、ほかの物と置いた番号から一番離れた候補）
  const taken: { x: number; y: number; r: number }[] = marks.map((m) => ({ x: m.x, y: m.y, r: m.len / 2 }));
  for (const k of heads) {
    const m = marks[k]!;
    let best = { x: m.x, y: m.y, cost: Infinity };
    for (const reach of [15, 24]) {
      for (const [dx, dy] of AROUND) {
        const x = m.x + dx * reach;
        const y = m.y + dy * reach;
        const out = x < NUM_R || y < NUM_R || x > pw - NUM_R || y > ph - NUM_R ? 200 : 0;
        const cost = out + reach * 0.2 + taken.reduce((a, t) => a + Math.max(0, t.r + NUM_R - Math.hypot(x - t.x, y - t.y)), 0);
        if (cost < best.cost) best = { x, y, cost };
      }
    }
    taken.push({ x: best.x, y: best.y, r: NUM_R });
    marks[k] = { ...m, lx: best.x, ly: best.y };
  }
  return { ox, oy, s, w: b.width, h: b.height, marks };
}
