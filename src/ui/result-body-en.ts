// Result の本文の英語（v0.11.0 S3b）: ui/result-body の resultBodyLines と同じ枝・同じ大きさと色・同じ節の間。句は i18n/en/result。
// 任務の固有の枝（大発掃討 us_03・救助 us_07・米PT jp_01/jp_04/jp_05・夜の哨戒機 jp_02・空襲下の退避 jp_03）と魚雷の枝の後ろの任務の行（レーダー・列の通過 us_04・
// 止まった艦 us_06・報告 us_05）は S4・S5 まで日本語の関数のまま（resultMissionBodyLines を共に使う）。兵装の 1 行はどの枝の後ろでも英語。
// scene（scenes/result-scene）が isEn() ? 英語 : 日本語 で選ぶ。Phaser・DOM を読まない（tests から型検査ごと読める）。
import { HUD_COLOR_STRONG, HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STEP_PX } from '../config/hud-text-config';
import { HUD_COLOR_KPI } from '../config/result-text-config';
import { KPI_EN, NO_LAUNCH_EN, bandRowEn, torpedoTotalsEn } from '../i18n/en/result';
import { anchorResultLineJa } from './anchor-result';
import { armsResultLineEn } from './arms-lines';
import { radarResultLineJa } from './radar-result';
import { reconFleetLineJa, reconReportLineJa } from './recon-result';
import { resultMissionBodyLines, type ResultBodyLine, type ResultBodySource } from './result-body';
import { straitResultLineJa } from './strait-result';
import { torpedoDefenseResultLineEn } from './torpedo-defense-lines';

/** 見出しの下の本文（resultBodyLines の英語） */
export function resultBodyLinesEn(r: ResultBodySource, hardV: boolean): ResultBodyLine[] {
  const out = resultMissionBodyLines(r, hardV) ?? resultTorpedoBodyLinesEn(r);
  if (r.arms) out.push({ text: armsResultLineEn(r.arms), px: HUD_FONT_STATUS_PX, color: HUD_COLOR_KPI, sectionAfter: false });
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
  // 海峡の夜（us_04）・止まった艦（us_06）・報告（us_05）の行は S5 まで日本語
  if (r.radar) line(radarResultLineJa(r.radar), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  if (r.strait) line(straitResultLineJa(r.strait), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  if (r.anchor) line(anchorResultLineJa(r.anchor), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  if (r.recon) for (const l of [reconReportLineJa(r.recon), reconFleetLineJa(r.recon)]) line(l, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  return out;
}
