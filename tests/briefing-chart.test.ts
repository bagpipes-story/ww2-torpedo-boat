// 出撃準備の海図（v0.13.5。ui/briefing-chart-model・briefing-chart-plan）: 描くのは自分の側の物と、画面の文がもう言っている事だけ。機雷・沿岸砲・暴風の帯・中継の輪・列の航路・敵の出発点と数は、
// 中身（model）に鍵ごと無い。敵の矢じりの向きは「敵」の行の 8 方位と同じ、輪は「月（時）」の行の 3 つの距離と同じ。名は重ならず、英語の名に漢字・かなが無い。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { getCampaigns, playableMissionIds } from '../src/config/campaign-data';
import { enemyNameJa, getBriefingRecord, riskLabelJa } from '../src/config/briefing-data';
import { gameData } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { briefingRows } from '../src/core/briefing';
import { directSortie } from '../src/core/sortie';
import { setLang, type Lang } from '../src/i18n/lang';
import { chartModel, type ChartModel } from '../src/ui/briefing-chart-model';
import { chartNames, chartWords } from '../src/ui/briefing-chart-names';
import { chartView, planChart } from '../src/ui/briefing-chart-plan';
import { briefView, dirsOf } from '../src/ui/briefing-typeset';
import { briefingNumbers, buildWorldSetup, type WorldSetup } from '../src/systems/world-setup';
import { BRIEF_WIDTHS, missionLayoutJa } from './briefing-layout-kit';

afterEach(() => setLang('ja'));
const IDS = getCampaigns(gameData).flatMap((c) => playableMissionIds(gameData, c.id));
const SEEDS = [1, 2, 3, 4, 5, 12345];

function chartOf(id: string, hard: boolean, seed: number, lang: Lang = 'ja'): { s: WorldSetup; m: ChartModel; from: string; bars: number[] } {
  setLang('ja');
  const s = buildWorldSetup(gameData, id, { sortie: directSortie(id, seed, 'none', hard, false), hard });
  const rec = { ...getBriefingRecord(gameData, id, hard), hazardIds: s.hazardsTonight, absentHazardIds: s.absentHazards };
  const v = briefView(briefingRows(rec, briefingNumbers(s, ''), (e) => enemyNameJa(gameData, e), (h) => riskLabelJa(gameData, h)));
  setLang(lang);
  return { s, m: chartModel(s, v.bars, v.from, chartNames(s)), from: v.from, bars: v.bars.map((b) => b.m) };
}
const nights = IDS.flatMap((id) => (hasHardVariant(gameData, id) ? [false, true] : [false]).flatMap((hard) => SEEDS.map((seed) => ({ id, hard, seed }))));

describe('描く物は文と同じ事だけ', () => {
  it('中身の鍵は決めた物だけ（機雷・沿岸砲・暴風・中継・航路・敵の点の鍵は無い）', () => {
    for (const n of nights) {
      const { m } = chartOf(n.id, n.hard, n.seed);
      expect(Object.keys(m).sort(), n.id).toEqual(['enemies', 'h', 'home', 'laneText', 'lands', 'lanes', 'marks', 'rings', 'shoals', 'start', 'w'].sort());
      for (const e of m.enemies) expect(Object.keys(e).sort()).toEqual(['anchored', 'corner', 'deg', 'from']);
      for (const k of m.marks) expect(['ally', 'wreck', 'cave', 'cover', 'transport', 'beach', 'squad']).toContain(k.kind);
    }
    // 描く側も WorldSetup を読まない（中身と置き場だけ）
    for (const f of ['briefing-chart', 'briefing-chart-marks', 'briefing-chart-threat']) expect(readFileSync(`src/assets/${f}.ts`, 'utf8')).not.toMatch(/world-setup|WorldSetup/);
    const src = readFileSync('src/ui/briefing-chart-model.ts', 'utf8').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/shoreBatter|storm|recon|transit|enemyFrom|minefield\?*\.fields|\.mines|anchors\.|starts/);
  });

  it('敵の出発点・沿岸砲・機雷の座標が、どの数にも紛れていない', () => {
    for (const n of nights) {
      const { s, m } = chartOf(n.id, n.hard, n.seed);
      const secret: { x: number; y: number }[] = [...(s.destroyer?.starts ?? []), ...s.shoreBatteries, ...(s.enemyFrom ? [s.enemyFrom] : [])];
      const pts = [...m.marks, ...m.enemies.map((e) => e.from), m.start, m.home, ...m.lanes.flatMap((l) => [{ x: l.x0, y: l.y0 }, { x: l.x1, y: l.y1 }])];
      for (const q of secret) expect(pts.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 1), `${n.id} ${n.seed}`).toBe(false);
    }
  });

  it('敵の向きは「敵」の行の 8 方位と同じ数・同じ度。止まった艦（us_06）は扇だけ、ほかは縁の矢じり', () => {
    for (const n of nights) {
      const { m, from } = chartOf(n.id, n.hard, n.seed);
      expect(m.enemies.map((e) => e.deg), `${n.id} ${from}`).toEqual(dirsOf(from));
      expect(m.enemies.length, n.id).toBeGreaterThan(0);
      expect(m.enemies.every((e) => e.anchored === (n.id === 'us_06')), n.id).toBe(true);
    }
  });

  it('距離の輪は「月（時）」の行の 3 つの距離（計器の棒）と同じ数。自艇と帰投の輪は出撃の値', () => {
    for (const n of nights) {
      const { s, m, bars } = chartOf(n.id, n.hard, n.seed);
      expect(m.rings.map((r) => r.r), n.id).toEqual(bars);
      expect(m.start).toEqual({ x: s.playerStart.x, y: s.playerStart.y, deg: s.playerStart.headingDeg });
      expect(m.home).toEqual({ x: s.mission.returnPoint.x, y: s.mission.returnPoint.y, r: s.mission.returnPoint.radiusM });
      expect(m.shoals.length, n.id).toBe(s.mission.shallows.length);
      expect(m.lanes.length > 0, n.id).toBe(n.id === 'us_07'); // 掃海された水路は目的の文が言い、画面でもブイが示す
    }
  });
});

describe('置き場', () => {
  it.each(['ja', 'en'] as const)('%s: 名の重なりは 5 パーセント未満・枠の中・矢じりは海域の縁。出発と帰投はいつも出る', (lang) => {
    for (const n of nights) {
      const { m } = chartOf(n.id, n.hard, n.seed, lang);
      for (const W of BRIEF_WIDTHS) {
        for (const loadout of [false, true]) {
          const box = missionLayoutJa(n.id, n.hard, W, '', { loadout }).l.rail.chart!;
          const v = chartView(m, box.w, box.h);
          const words = chartWords();
          const p = planChart(m, v, words);
          expect(p.over, `${n.id} ${n.seed} ${W}`).toBeLessThan(0.05);
          expect(p.labels.map((l) => l.text)).toEqual(expect.arrayContaining([words.start, words.home]));
          for (const l of p.labels) expect(l.x >= 5.9 && l.x + l.w <= box.w - 5.9 && l.y >= 5.9 && l.y + l.h <= box.h - 5.9, `${n.id} ${W} ${l.text}`).toBe(true);
          expect(p.arrows.length).toBe(m.enemies.filter((e) => !e.anchored).length);
          for (const a of p.arrows) expect(a.x >= v.ox - 0.01 && a.x <= v.ox + m.w * v.s + 0.01 && a.y >= v.oy - 0.01 && a.y <= v.oy + m.h * v.s + 0.01, `${n.id} ${W}`).toBe(true);
          // 海域は枠に収まる
          expect(v.ox >= 9.9 && v.oy >= 11.9 && v.oy + m.h * v.s <= box.h - 11.9, `${n.id} ${W}`).toBe(true);
        }
      }
    }
  });

  it('英語の海図の名は英語の字だけ（表に無い名が日本語に戻らない・一般の語にも落ちない）', () => {
    for (const id of IDS) {
      const { m } = chartOf(id, false, 1, 'en');
      const texts = [m.laneText, ...m.marks.map((k) => k.text), ...m.lands.flatMap((l) => l.labels.map((t) => t.text)), ...Object.values(chartWords())];
      for (const t of texts) expect(t, id).toMatch(/^[\x20-\x7e]*$/);
      expect(texts.filter((t) => ['Coast', 'Island', 'Ship', 'Destroyer'].includes(t)), id).toEqual([]);
    }
  });
});
