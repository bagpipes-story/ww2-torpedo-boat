// 出撃準備の海図の中身（v0.13.5。純粋な関数・Briefing を作る 1 回だけ）: WorldSetup から、自分の側の物（出発点・帰投の輪・味方・陸・浅瀬・掃海された水路）と、画面の文がもう言っていること
// （見える・見つかる距離の輪・「敵」の行の 8 方位）だけを取り出す。描かない物: 機雷・沿岸砲・暴風の帯・報告の中継の輪・列の航路・敵の出発点と数（tests/briefing-chart が鍵の無いことを見る）。
import type { WorldSetup } from '../systems/world-setup-types';
import { dirsOf, type BriefBar, type RangeKind } from './briefing-typeset';

export interface ChartPoint {
  x: number;
  y: number;
}
/** 陸の 1 辺（海域の北か南の外）。gaps は陸の切れ目（縁まで届く切れ目は枠の端まで開く） */
export interface ChartLand {
  side: 'north' | 'south';
  gaps: { x0: number; x1: number }[];
  labels: { text: string; x: number }[];
}
/** 敵の来る向き。from は文と同じ基準点。corner = 海域の中心から見た斜めの方角（矢じりは海域の角から）。anchored = 停泊（扇の形だけ） */
export interface ChartEnemy {
  deg: number;
  from: ChartPoint;
  anchored: boolean;
  corner: boolean;
}
export interface ChartMark extends ChartPoint {
  kind: 'ally' | 'wreck' | 'cave' | 'cover' | 'transport' | 'beach' | 'squad';
  text: string;
}
export interface ChartModel {
  w: number;
  h: number;
  lands: ChartLand[];
  shoals: { x: number; y: number; w: number; h: number }[];
  start: ChartPoint & { deg: number };
  home: ChartPoint & { r: number };
  rings: { r: number; kind: RangeKind }[];
  enemies: ChartEnemy[];
  marks: ChartMark[];
  lanes: { x0: number; y0: number; x1: number; y1: number; w: number }[];
  laneText: string;
}

/** 名の言葉（日本語の data の名 → 今の言語）と、海図だけの語 */
export interface ChartNames {
  coast(ja: string): string;
  shore(ja: string): string;
  ship(ja: string): string;
  landing: string;
  lane: string;
  /** 空襲から隠れる陰（jp_03。「成功」の行の「陰 1 か所」と同じ語） */
  cover: string;
}

/** 枠の外まで開いた切れ目・閉じた陸の端 */
const FAR = 1e6;
/** jp_03 の屋我地の岸の半分の幅 m（任務の絵と同じ） */
const COVER_HALF_M = 460;

export function chartModel(s: WorldSetup, bars: readonly BriefBar[], from: string, names: ChartNames): ChartModel {
  const m = s.mission;
  const W = m.bounds.width;
  const H = m.bounds.height;
  const lands: ChartLand[] = [];
  const marks: ChartMark[] = [];
  if (m.coast) lands.push({ side: 'south', gaps: [], labels: [{ text: names.coast(m.coast.label), x: W / 2 }] });
  if (s.shores) {
    for (const side of ['north', 'south'] as const) {
      const b = s.shores[side];
      lands.push({
        side,
        gaps: b.gaps.map((g) => ({ x0: g.x0 <= 0 ? -FAR : g.x0, x1: g.x1 >= W ? FAR : g.x1 })),
        labels: b.labels.map((l) => ({ text: names.shore(l.labelJa), x: l.x })),
      });
    }
  }
  if (s.evac) {
    const e = s.evac.params;
    for (const q of e.shelters) {
      if (q.kind === 1) lands.push({ side: 'north', gaps: [{ x0: -FAR, x1: q.x - COVER_HALF_M }, { x0: q.x + COVER_HALF_M, x1: FAR }], labels: [] });
      marks.push({ x: q.x, y: q.y, kind: q.kind === 0 ? 'cave' : 'cover', text: q.kind === 0 ? '' : names.cover });
    }
    e.groups.forEach((g, i) => { if (i !== e.startGroup) marks.push({ x: g.x, y: g.y, kind: 'squad', text: '' }); });
  }
  if (s.landing) marks.push({ x: s.landing.params.x, y: s.landing.params.y, kind: 'transport', text: names.ship(s.landing.params.labelJa) });
  if (s.allyDestroyer) marks.push({ x: s.allyDestroyer.x, y: s.allyDestroyer.y, kind: 'ally', text: names.ship(s.allyDestroyer.labelJa) });
  if (s.convoy) marks.push({ x: s.convoy.params.landingX, y: H, kind: 'beach', text: names.landing });
  if (s.rescue) {
    const { fitch, corry } = s.rescue;
    marks.push({ x: fitch.x, y: fitch.y, kind: 'ally', text: names.ship(fitch.labelJa) }, { x: corry.x, y: corry.y, kind: 'wreck', text: names.ship(corry.labelJa) });
  }
  const lanes = (s.minefield?.lanes ?? []).map((l) => ({ x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1, w: l.widthM }));
  // 向きの基準点は文と同じ（systems/briefing-numbers の enemyFromJa）: 揚陸は泊地、米PT と止まった艦は自艇の出発点、ほかは海域の中心
  const own = s.ptBoats !== null || s.anchors !== undefined;
  const ref: ChartPoint = s.landing ? { x: s.landing.params.x, y: s.landing.params.y } : own ? { x: s.playerStart.x, y: s.playerStart.y } : { x: W / 2, y: H / 2 };
  const centered = !s.landing && !own;
  return {
    w: W,
    h: H,
    lands,
    marks,
    lanes,
    laneText: lanes.length > 0 ? names.lane : '',
    shoals: m.shallows.map((q) => ({ x: q.x, y: q.y, w: q.w, h: q.h })),
    start: { x: s.playerStart.x, y: s.playerStart.y, deg: s.playerStart.headingDeg },
    home: { x: m.returnPoint.x, y: m.returnPoint.y, r: m.returnPoint.radiusM },
    rings: bars.map((b) => ({ r: b.m, kind: b.kind })),
    enemies: dirsOf(from).map((deg) => ({ deg, from: ref, anchored: s.anchors !== undefined, corner: deg % 90 !== 0 && centered })),
  };
}
