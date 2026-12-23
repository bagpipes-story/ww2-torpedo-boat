// 出撃準備の海図（v0.13.5。ui/briefing-chart-model・briefing-chart-frame・briefing-chart-plan）: 描くのは自分の側の物と、画面の文がもう言っている事だけ。機雷・沿岸砲・暴風の帯・中継の輪・列の航路・敵の出発点と数は、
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
import { capeSpread, chartView, chartX, chartY, cornerBlocked, homeRadius, overlap, shoreBoxes } from '../src/ui/briefing-chart-frame';
import { planChart } from '../src/ui/briefing-chart-plan';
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
  it.each(['ja', 'en'] as const)('%s: 名の重なりは 5 パーセント未満・枠の中・水路と浅瀬を隠さない。矢じりは海域の縁で自艇から見ても文の方角。出発と帰投はいつも出る', (lang) => {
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
          m.enemies.filter((e) => !e.anchored).forEach((e, i) => {
            const a = p.arrows[i]!;
            const rad = (a.deg * Math.PI) / 180;
            const beyond = cornerBlocked(m, e, v.s); // 角のすぐそばから出る自艇（jp_02）だけ海域の外＝枠の中
            const [x0, y0, x1, y1] = beyond ? [8, 8, box.w - 8, box.h - 8] : [v.ox, v.oy, v.ox + m.w * v.s, v.oy + m.h * v.s];
            expect(a.x >= x0 - 0.01 && a.x <= x1 + 0.01 && a.y >= y0 - 0.01 && a.y <= y1 + 0.01, `${n.id} ${W}`).toBe(true);
            // 矢じりは、自艇から見ても文の方角の側（45 度の内）にある
            const [dx, dy] = [a.x - Math.sin(rad) * 20 - chartX(v, m.start.x), a.y + Math.cos(rad) * 20 - chartY(v, m.start.y)];
            const off = Math.abs((((Math.atan2(dx, -dy) * 180) / Math.PI - a.deg + 900) % 360) - 180);
            expect(off, `${n.id} ${n.seed} ${W} 矢じり ${a.deg} 度`).toBeLessThan(45);
            expect(beyond, n.id).toBe(n.id === 'jp_02');
            // 自艇の印（26 px）にかからない
            expect(Math.hypot(dx, dy), n.id).toBeGreaterThan(36);
          });
          // 水路と浅瀬は名の下に隠れない（名の面積の 5 パーセント未満）・物差しはいつも出る
          for (const l of p.labels) {
            for (const q of m.shoals) expect(overlap(l, { x: chartX(v, q.x), y: chartY(v, q.y), w: q.w * v.s, h: q.h * v.s }), `${n.id} ${W} ${l.text}`).toBeLessThan(l.w * l.h * 0.09);
            for (const q of m.lanes) {
              for (let t = 0; t <= 1; t += 0.02) {
                const [x, y] = [chartX(v, q.x0 + (q.x1 - q.x0) * t), chartY(v, q.y0 + (q.y1 - q.y0) * t)];
                expect(x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h, `${n.id} ${W} 水路の上の名「${l.text}」`).toBe(false);
              }
            }
          }
          if (!loadout || !n.id.startsWith('jp')) expect(p.scale, `${n.id} ${W} 物差し`).not.toBeNull(); // 装備のボタンは米の艇だけ
          // 海域は枠に収まる
          expect(v.ox >= 9.9 && v.oy >= 11.9 && v.oy + m.h * v.s <= box.h - 11.9, `${n.id} ${W}`).toBe(true);
        }
      }
    }
  });

  it('jp_03: 壕 3 つと陰 1 つ（名つき）が見え、帰投の輪は中の壕の印より大きい。北の陸は枠の縁へ広がる岬で、北の印と名は岬に乗らない', () => {
    for (const [lang, cover] of [['ja', '陰'], ['en', 'Cover']] as const) {
      const { m } = chartOf('jp_03', false, 1, lang);
      expect(m.marks.filter((k) => k.kind === 'cave' || k.kind === 'cover').map((k) => k.kind).sort()).toEqual(['cave', 'cave', 'cave', 'cover']);
      for (const W of BRIEF_WIDTHS) {
        const box = missionLayoutJa('jp_03', false, W, '').l.rail.chart!;
        const v = chartView(m, box.w, box.h);
        const p = planChart(m, v, chartWords());
        expect(p.labels.some((l) => l.text === cover)).toBe(true);
        expect(homeRadius(m, v)).toBeGreaterThanOrEqual(16); // 壕の印は幅 18・高さ 16
        const cape = m.lands.flatMap((l) => shoreBoxes(m, v, l, 'cape'));
        expect(cape).toHaveLength(1);
        expect(cape[0]!.w).toBeGreaterThan(920 * v.s + 30); // 真っ直ぐな柱でない
        expect(overlap(p.north, cape[0]!), String(W)).toBe(0);
      }
    }
    // 水道の口（us_04）はふさがない: 片側の岸が寄るのは口の幅の 0.14 倍まで
    const { m } = chartOf('us_04', false, 1);
    const box = missionLayoutJa('us_04', false, 1560, '').l.rail.chart!;
    const v = chartView(m, box.w, box.h);
    const mouth = m.lands.flatMap((l) => shoreBoxes(m, v, l, 'mouth').map((b) => ({ b, reach: capeSpread(b.h, v, l) })));
    expect(mouth.length).toBeGreaterThan(0);
    for (const q of mouth) expect(q.reach * 2).toBeLessThan(q.b.w * 0.35);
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
