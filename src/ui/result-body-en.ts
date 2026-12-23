// Result の本文の英語（v0.11.0 S3b）: ui/result-body の resultBodyLines と同じ枝・同じ大きさと色・同じ節の間。句は i18n/en/result。
// 任務の固有の枝のうち米PT（jp_01・jp_05。輸送隊・隼艇・機関の行も）と夜の哨戒機（jp_02）は英語（v0.11.0 S4a）、揚陸 jp_04（卯月の行も）と空襲下の退避 jp_03 は S4b から英語。
// 大発掃討 us_03・救助 us_07 の枝と魚雷の枝の後ろの任務の行（レーダー・列の通過 us_04・止まった艦 us_06・報告 us_05）は S5 から英語（日本語の関数へは渡さない）。兵装の 1 行はどの枝の後ろでも英語。
// isEn() ? 英語 : 日本語 で選ぶのは ui/result-view-data の buildResultDoc（v0.13.6）。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { HUD_COLOR_STRONG, HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STEP_PX } from '../config/hud-text-config';
import { HUD_COLOR_KPI } from '../config/result-text-config';
import { KPI_EN, NO_LAUNCH_EN, bandRowEn, torpedoTotalsEn } from '../i18n/en/result';
import { anchorResultLineEn } from './anchor-lines-en';
import { bargeResultHeadEn, bargeResultLinesEn } from './barge-lines-en';
import { armsResultLineEn } from './arms-lines';
import { convoyResultLineEn, gunboatResultRowEn } from './convoy-lines-en';
import { allyGunShare } from './ally-result';
import { evacResultLinesEn } from './evac-result-en';
import { allyResultLineEn, landingResultLinesEn } from './landing-result-en';
import { engineResultLineEn, patrolBombResultEn, patrolSearchResultEn } from './patrol-lines-en';
import { ptResultLinesEn } from './pt-lines-en';
import { reconFleetLineEn, reconReportLineEn } from './recon-lines-en';
import { rescueFriendlyLineEn, rescueResultLinesEn } from './rescue-lines-en';
import type { ResultBodyLine, ResultBodySource } from './result-body';
import { radarResultLineEn, straitResultLineEn } from './strait-lines-en';
import { torpedoDefenseResultLineEn } from './torpedo-defense-lines';

/** 見出しの下の本文（resultBodyLines の英語） */
export function resultBodyLinesEn(r: ResultBodySource, hardV: boolean): ResultBodyLine[] {
  const out = resultMissionBodyLinesEn(r, hardV) ?? resultTorpedoBodyLinesEn(r);
  if (r.arms) out.push({ text: armsResultLineEn(r.arms), px: HUD_FONT_STATUS_PX, color: HUD_COLOR_KPI, sectionAfter: false });
  return out;
}

/** 任務の固有の枝（resultMissionBodyLines の英語。同じ枝・同じ大きさと色と節。魚雷の枝の任務は null） */
function resultMissionBodyLinesEn(r: ResultBodySource, hardV: boolean): ResultBodyLine[] | null {
  const out: ResultBodyLine[] = [];
  const line = (text: string, px: number, color?: string): void => void out.push({ text, px, color, sectionAfter: false });
  const section = (): void => void (out[out.length - 1]!.sectionAfter = true);
  const h = r.hunt;
  if (h) {
    // 大発掃討（us_03。v0.11.0 S5）
    line(bargeResultHeadEn(h), HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    section();
    for (const l of bargeResultLinesEn(h)) line(l, HUD_FONT_HEADING_PX);
  } else if (r.rescue) {
    // 救助の任務（us_07。v0.11.0 S5）
    const [a, b, c, d] = rescueResultLinesEn(r.rescue, r.pt, r.returned);
    line(a, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    const fl = rescueFriendlyLineEn(r.rescue);
    if (fl) line(fl, HUD_FONT_STATUS_PX, HUD_COLOR_STRONG);
    section();
    for (const l of [b, c, d]) line(l, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else if (r.pt) {
    const [a, b, c, d] = ptResultLinesEn(r.pt, r.detections, r.returned && !r.landing, r.convoy !== null, r.gunboat, allyGunShare(r.landing?.ally));
    if (r.convoy) {
      line(convoyResultLineEn(r.convoy, hardV ? r.objectiveDone : undefined), HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
      if (r.gunboat) line(gunboatResultRowEn(r.gunboat), HUD_FONT_HEADING_PX);
      section();
      line(a, HUD_FONT_HEADING_PX);
    } else if (r.landing) {
      // 揚陸（jp_04。v0.11.0 S4b）: 日本語の枝と同じ大きさと色と節（輸送船の結末・雷撃・米PT の魚雷・卯月の行）
      const [l1, l2, l3] = landingResultLinesEn(r.landing, r.pt.gunLabel);
      line(l1, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
      line(l2, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
      line(l3, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
      if (r.landing.ally) line(allyResultLineEn(r.landing.ally), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
      section();
      line(a, HUD_FONT_HEADING_PX);
    } else {
      line(a, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
      section();
    }
    line(b, HUD_FONT_HEADING_PX);
    line(c, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    if (d) line(d, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    if (r.engine) line(engineResultLineEn(r.engine), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else if (r.patrol) {
    line(patrolSearchResultEn(r.patrol), HUD_FONT_HEADING_PX, HUD_COLOR_STRONG);
    line(patrolBombResultEn(r.patrol), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else if (r.evac) {
    // 空襲下の退避（jp_03。v0.11.0 S4b）: 日本語の枝と同じ大きさと色と節
    const [a, b, c, d] = evacResultLinesEn(r.evac, r.objectiveDone);
    line(a, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    section();
    line(b, HUD_FONT_HEADING_PX);
    line(c, HUD_FONT_HEADING_PX);
    line(d, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else return null;
  return out;
}

/** 魚雷の枝（ui/result-body の resultTorpedoBodyLinesJa の英語。同じ行・同じ順） */
function resultTorpedoBodyLinesEn(r: ResultBodySource): ResultBodyLine[] {
  const out: ResultBodyLine[] = [];
  const line = (text: string, px: number, color?: string): void => void out.push({ text, px, color, sectionAfter: false });
  const section = (): void => void (out[out.length - 1]!.sectionAfter = true);
  const shotDown = r.torpedoDefense ? r.torpedoDefense.destroyed : 0;
  const fired = r.shots.length + shotDown;
  const unfired = r.capacity - fired - (r.arms?.blindTorpedoes ?? 0);
  line(torpedoTotalsEn(r.hits, fired, r.duds, r.misses, unfired), HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
  if (shotDown > 0) line(torpedoDefenseResultLineEn(shotDown), HUD_FONT_HEADING_PX);
  section();
  const bandsFired = r.bands.filter((b) => b.shots > 0);
  if (bandsFired.length === 0) line(NO_LAUNCH_EN, HUD_FONT_HEADING_PX);
  const kpi = r.kpi;
  r.bands.forEach((b, i) => {
    if (b.shots > 0) line(bandRowEn(b.band, b.hits, b.shots, b.duds, kpi ? kpi.byBand[i] ?? '' : null), HUD_FONT_HEADING_PX);
  });
  if (kpi) line(kpi.legend, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  else if (r.sortie.historical) line(KPI_EN.historical, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  else if (r.sortie.custom) line(KPI_EN.custom, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  else line(KPI_EN.campaign, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  // 海峡の夜（us_04）・止まった艦（us_06）・報告（us_05）の行（v0.11.0 S5）
  if (r.radar) line(radarResultLineEn(r.radar), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  if (r.strait) line(straitResultLineEn(r.strait), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  if (r.anchor) line(anchorResultLineEn(r.anchor), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  if (r.recon) for (const l of [reconReportLineEn(r.recon), reconFleetLineEn(r.recon)]) line(l, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  return out;
}
