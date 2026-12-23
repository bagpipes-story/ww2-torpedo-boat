// 出撃準備の海図の持ち主（v0.13.5）: 下地・距離の輪・自分の側・敵の 4 枚を 1 枚ずつの仕事で作り（1 コマに 1 枚）、入りで輪を自艇から開き、敵を後から浮かべる。中身と置き場は briefing-chart-model・briefing-chart-plan。
import { briefImage } from '../assets/briefing-art';
import { chartArtSeed, paintChartBase } from '../assets/briefing-chart';
import { paintChartOwn, paintChartRings } from '../assets/briefing-chart-marks';
import { paintChartEnemy } from '../assets/briefing-chart-threat';
import { paintPanel } from '../assets/briefing-scrim';
import { BRF_DEPTH_CHART, BRF_DEPTH_PANEL, BRF_ENTRY, BRF_GROW_AT, BRF_GROW_MS, BRF_HOME, BRF_PANEL_STROKE_A, BRF_RING_FROM } from '../config/briefing-layout-config';
import { chartView, chartX, chartY } from './briefing-chart-frame';
import { planChart } from './briefing-chart-plan';
import { easeOutCubic } from './briefing-entry';
import { stageBlock, type BriefStage } from './briefing-stage';

/** 右の柱の地の板と枠（海図の下の線も） */
export function addRailPanel(s: BriefStage): void {
  const { scene, layout } = s;
  const { panel: p, chart } = layout.rail;
  stageBlock(s, BRF_ENTRY.rail, () => {
    briefImage(scene, 'panel', p.x, p.y, 4, 64, (c) => paintPanel(c, 4, 64, false), 1).setDisplaySize(p.w, p.h).setDepth(BRF_DEPTH_PANEL);
    scene.add.rectangle(p.x + p.w / 2, p.y + p.h / 2, p.w, p.h).setStrokeStyle(2, BRF_HOME, BRF_PANEL_STROKE_A).setDepth(BRF_DEPTH_CHART + 0.5);
    if (chart) scene.add.rectangle(chart.x + chart.w / 2, chart.y + chart.h, chart.w, 2, BRF_HOME, BRF_PANEL_STROKE_A).setDepth(BRF_DEPTH_CHART + 0.5);
  });
}

/** 海図を描く仕事（1 つ = 1 コマ）。海図の無い夜（港内空襲の 2 択）は空 */
export function chartJobs(s: BriefStage): (() => void)[] {
  const box = s.layout.rail.chart;
  if (!box) return [];
  const { scene, data, entry } = s;
  const m = data.chart;
  const v = chartView(m, box.w, box.h);
  const plan = planChart(m, v, data.chartWords);
  return [
    () => stageBlock(s, BRF_ENTRY.rail, () => briefImage(scene, 'chart', box.x, box.y, box.w, box.h, (c) => paintChartBase(c, m, v, chartArtSeed(data.missionId))).setDepth(BRF_DEPTH_CHART)),
    () => {
      const rings = briefImage(scene, 'rings', box.x, box.y, box.w, box.h, (c) => paintChartRings(c, m, v)).setDepth(BRF_DEPTH_CHART + 0.1);
      const x = chartX(v, m.start.x);
      const y = chartY(v, m.start.y);
      const [sx, sy] = [rings.scaleX, rings.scaleY];
      rings.setOrigin(x / box.w, y / box.h).setPosition(box.x + x, box.y + y);
      entry.motion(BRF_GROW_AT, BRF_GROW_MS, (u) => {
        const e = easeOutCubic(u);
        const k = BRF_RING_FROM + (1 - BRF_RING_FROM) * e;
        rings.setScale(sx * k, sy * k).setAlpha(e);
      });
    },
    () => stageBlock(s, BRF_ENTRY.rail, () => briefImage(scene, 'own', box.x, box.y, box.w, box.h, (c) => paintChartOwn(c, m, v, plan)).setDepth(BRF_DEPTH_CHART + 0.2)),
    () => stageBlock(s, BRF_ENTRY.threat, () => briefImage(scene, 'enemy', box.x, box.y, box.w, box.h, (c) => paintChartEnemy(c, m, v, plan)).setDepth(BRF_DEPTH_CHART + 0.3)),
  ];
}
