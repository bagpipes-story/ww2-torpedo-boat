// 右の盤が「今それを押せ」と呼んでよいか（v0.13.20。純粋。tests/pad-cues）: 任務ごとの事情を場面が毎フレーム書き、ui/pad-cues が読む。書かなければ（殴り込み）いつもの決め。確保しない。
import type { BoatTelemetry } from '../core/boat-telemetry';
import { G_HIDDEN } from '../core/evac-data';

/** 煙幕の呼びかけ: 見つかった時・沿岸砲に狙われた時だけ・狙われた（その間は真） */
export const SMOKE_ON_SEEN = 0;
export const SMOKE_QUIET = 1;
export const SMOKE_UNDER_GUNS = 2;

export interface PadHints {
  /** 煙幕を呼ぶ決め（SMOKE_*） */
  smoke: number;
  /** ［切替］を呼ぶ: 乗っている隊はもう隠れ、まだ外にいる隊がある（jp_03） */
  swap: boolean;
}
export const createPadHints = (): PadHints => ({ smoke: SMOKE_ON_SEEN, swap: false });

/** 任務: 機銃で戦う任務の煙幕は、張ると自分も撃てない＝沿岸砲に狙われている時だけ呼ぶ */
export function writeMissionHints(h: PadHints, t: BoatTelemetry): void {
  h.smoke = !t.gunMission ? SMOKE_ON_SEEN : t.batteryAlerted ? SMOKE_UNDER_GUNS : SMOKE_QUIET;
  const e = t.evac;
  h.swap = e.enabled && !e.settled && e.phase === G_HIDDEN && e.nextSwitch >= 0 && e.survivors > e.hiddenBoats;
}
