// 海峡の夜（us_04）と片道の列（us_05）のレーダーと列の英語（v0.11.0 S5）: ui/radar-lines の radarEventLineJa・ui/strait-lines の straitLine・ui/radar-result・ui/strait-result と
// 同じ分かれ・同じ色・同じ数。句は i18n/en/strait。出来事の文は ui/strait-line-clock が出来事の時に今の言語で 1 回組む。Phaser・DOM を読まない。
import { HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import { BOW_ON_STEP_M, RADAR_LINE_STEP_M } from '../config/strait-hud-config';
import type { RadarTelemetry } from '../core/boat-telemetry';
import { bearingJa } from '../core/briefing';
import { RADAR_LINE_EN, RADAR_RESULT_EN, bowOnEn, straitResultEn } from '../i18n/en/strait';
import type { HudLine } from './hud-lines';
import { MISSION_BOW_ON, MISSION_RADAR_EVENT } from './mission-mode';
import { RADAR_EV_FIRST, RADAR_EV_NEW, RADAR_EV_RETURN, RADAR_EV_VILA } from './radar-lines';
import { RADAR_RESULT_SOON_S, type RadarResult } from './radar-result';
import type { StraitLineView } from './strait-lines';
import type { StraitResult } from './strait-result';

const dirJa = (fromX: number, fromY: number, x: number, y: number): string => bearingJa((Math.atan2(x - fromX, fromY - y) * 180) / Math.PI);
const distStepM = (fromX: number, fromY: number, x: number, y: number): number => Math.round(Math.hypot(x - fromX, y - fromY) / RADAR_LINE_STEP_M) * RADAR_LINE_STEP_M;

/** 出来事の種類の文（radarEventLineJa の英語） */
export function radarEventLineEn(kind: number, r: RadarTelemetry): string {
  if (kind === RADAR_EV_FIRST) return RADAR_LINE_EN.first(dirJa(r.firstFromX, r.firstFromY, r.firstX, r.firstY), distStepM(r.firstFromX, r.firstFromY, r.firstX, r.firstY), r.contacts);
  if (kind === RADAR_EV_NEW) return RADAR_LINE_EN.fresh(dirJa(r.fromX, r.fromY, r.newX, r.newY), distStepM(r.fromX, r.fromY, r.newX, r.newY), r.contacts);
  if (kind === RADAR_EV_VILA) return RADAR_LINE_EN.gone(r.eastJa, r.eastOneWay === true);
  if (kind === RADAR_EV_RETURN) return RADAR_LINE_EN.back(distStepM(r.fromX, r.fromY, r.newX, r.newY));
  return '';
}

/** 海峡の 2 つのモードの行（straitLine の英語。レーダーの出来事の文は時計が今の言語で組んだ物） */
export function straitLineEn(mode: number, c: StraitLineView): HudLine | null {
  if (mode === MISSION_BOW_ON) return { text: bowOnEn(c.bowStep * BOW_ON_STEP_M, c.bowPicket === true), color: HUD_COLOR_WARN };
  if (mode === MISSION_RADAR_EVENT) return { text: c.radarText, color: c.radarKind === RADAR_EV_RETURN ? HUD_COLOR_WARN : HUD_COLOR_STRONG };
  return null;
}

/** Result のレーダーの 1 行（radarResultLineJa の英語） */
export function radarResultLineEn(r: RadarResult): string {
  let first: string = RADAR_RESULT_EN.none;
  if (!Number.isNaN(r.firstS)) {
    const dir = bearingJa((Math.atan2(r.firstDx, -r.firstDy) * 180) / Math.PI);
    const dist = Math.round(Math.hypot(r.firstDx, r.firstDy) / RADAR_LINE_STEP_M) * RADAR_LINE_STEP_M;
    first = RADAR_RESULT_EN.first(dir, dist, r.firstS < RADAR_RESULT_SOON_S, Math.round(r.firstS));
  }
  return RADAR_RESULT_EN.line(first, r.unseenShots, r.unseenHits);
}

/** Result の列の通過の 1 行（straitResultLineJa の英語） */
export function straitResultLineEn(s: StraitResult): string {
  return straitResultEn(s.forceJa, s.inCount, s.outCount, s.sunk, s.vilaJa, s.away, s.inbound);
}
