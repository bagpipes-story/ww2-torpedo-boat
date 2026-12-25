// 一時停止の画面の任務の中身（v0.13.12）: 左に任務の名・日付と場所・札（ハード・史実・カスタム）・達成の条件・［任務］の数（HUD の 4 行目と同じ文）・状態の升、右に今の位置の海図。
// 文と数は Briefing・Result・HUD が作る物そのまま（新しい敵の情報は出さない）。読むだけで世界は変えない。
import type Phaser from 'phaser';
import { paintChartBase, chartArtSeed } from '../assets/briefing-chart';
import { paintChartOwn, paintChartRings } from '../assets/briefing-chart-marks';
import { paintContacts, paintTrack } from '../assets/pause-art';
import { storePiece, type StoreArtQueue } from '../assets/store-art-queue';
import { briefingRecordEn, getBriefingRecord, missionAchieveEn, missionAchieveJa } from '../config/briefing-data';
import { GAME_WIDTH } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { OBJECTIVE_TAG_JA } from '../config/objective-hud-config';
import { PAUSE_CELL, PAUSE_CHART_JA, PAUSE_MISSION as M, PAUSE_TAG_JA, PAUSE_X, pauseLeftW, pauseMissionPlan } from '../config/pause-config';
import { STAGE_COL } from '../config/store-stage-config';
import { TITLE_COND_LABEL_JA } from '../config/title-layout-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { formatDateJa } from '../core/briefing';
import type { Sortie } from '../core/sortie';
import type { TrackLog } from '../core/track-log';
import { SEP, dateEn } from '../i18n/en/format';
import { OBJECTIVE_TAG_EN } from '../i18n/en/objective';
import { PAUSE_EN } from '../i18n/en/pause';
import { EN_TITLE } from '../i18n/en/title';
import { isEn, pick } from '../i18n/lang';
import type { WorldSetup } from '../systems/world-setup-types';
import { chartNames, chartWords } from './briefing-chart-names';
import { planChart } from './briefing-chart-plan';
import { chartView } from './briefing-chart-frame';
import { jaWidthPx } from './evac-text';
import { objectiveToneColor } from './objective-line';
import { objectiveSpecOf } from './objective-specs';
import { pauseChart } from './pause-chart-model';
import { pauseCells, pauseHead, pauseNum, pausePanel } from './pause-parts';
import { missionCells } from './pause-status';
import { wrapPara } from './store-info-layout';
import { StoreLabel } from './store-label';

/** 止めた任務（scenes/mission-scene の pauseSource と、scenes/hud-scene が覚えた航跡） */
export interface PauseMissionSource {
  readonly setup: WorldSetup;
  readonly sortie: Sortie;
  readonly data: GameData;
  readonly telemetry: BoatTelemetry;
}

/** 任務の中身を作る（title と note は呼ぶ側が今の言語で） */
export function buildPauseMission(scene: Phaser.Scene, art: StoreArtQueue, q: PauseMissionSource, track: TrackLog | null, title: string, note: string): void {
  const { setup, sortie, data, telemetry: t } = q;
  const { missionId: id, hard } = sortie;
  const W = GAME_WIDTH;
  const w = pauseLeftW(W);
  const recJa = getBriefingRecord(data, id, hard);
  const rec = isEn() ? briefingRecordEn(data, recJa, hard) : recJa;
  pauseHead(scene, title, note, rec.titleJa);
  const sep = isEn() ? SEP : ' ・ ';
  // 日付と場所（縮めても 16 px を割るなら場所を 2 行目へ）
  const date = isEn() ? dateEn(rec.date, 'long') : formatDateJa(rec.date);
  const one = `${date}${sep}${rec.place}`;
  const meta = jaWidthPx(one, M.metaMinPx) <= w ? [one] : [date, rec.place];
  meta.forEach((t, i) => void new StoreLabel(scene, PAUSE_X, M.metaY + i * M.metaLh, M.metaPx, STAGE_COL.soft).set(t, w));
  const tag = pick(PAUSE_TAG_JA, PAUSE_EN.tag);
  const tags = [...(hard ? [tag.hard] : []), ...(sortie.historical ? [tag.hist] : []), ...(sortie.custom ? [tag.custom] : [])];
  // 達成の条件（Briefing の「成功」の文）・［任務］の数（HUD の 4 行目。成否の数の無い任務は出さない）・状態の升
  const cond = wrapPara(isEn() ? missionAchieveEn(data, id, hard) : missionAchieveJa(data, id, hard), M.condPx, w).slice(0, M.condLines);
  const goal = objectiveSpecOf(t, setup.mission.convoy?.arrive_quota ?? 0);
  const goalLines = goal ? wrapPara(goal.text(t).replace(pick(OBJECTIVE_TAG_JA, OBJECTIVE_TAG_EN), ''), M.goalPx, w) : [];
  const cells = missionCells(t);
  const y = pauseMissionPlan(meta.length, tags.length > 0, cond.length, goalLines.length, Math.ceil(cells.length / PAUSE_CELL.cols));
  if (tags.length > 0) new StoreLabel(scene, PAUSE_X, y.tagY, M.tagPx, STAGE_COL.amber, { bold: true }).set(tags.join(sep), w);
  new StoreLabel(scene, PAUSE_X, y.condLabelY, M.condLabelPx, STAGE_COL.blue, { bold: true }).set(pick(TITLE_COND_LABEL_JA, EN_TITLE.condLabel), w);
  new StoreLabel(scene, PAUSE_X, y.condY, M.condPx, STAGE_COL.text, { lineH: M.condLh }).set(cond.join('\n'), w);
  if (goal) new StoreLabel(scene, PAUSE_X, y.goalY, M.goalPx, objectiveToneColor(goal.tone(t)), { bold: true, lineH: M.condLh }).set(goalLines.join('\n'), w);
  pauseCells(scene, cells, y.gridY, y.rowH);

  // 海図
  const c = pauseChart(setup, t, chartNames(setup));
  const words = pick(PAUSE_CHART_JA, PAUSE_EN.chart);
  const right = t.evac.enabled ? '' : t.atHome ? words.homeIn : words.home(pauseNum(Math.ceil(t.homeEdgeM / 100) * 100));
  pausePanel(scene, art, false, words.head, right, t.detectRangeM > 0 ? words.detect(pauseNum(t.detectRangeM)) : words.track, (cw, ch, k) => {
    const v = chartView(c.model, cw, ch);
    return storePiece(scene, 'pause-chart', cw, ch, k, (ctx) => [
      () => paintChartBase(ctx, c.model, v, chartArtSeed(id)),
      () => {
        paintChartRings(ctx, c.model, v);
        if (track) paintTrack(ctx, v, track.xy, track.count, c.model.start);
        paintContacts(ctx, v, c.contacts);
        paintChartOwn(ctx, c.model, v, planChart(c.model, v, { ...chartWords(), start: words.own }));
      },
    ], 2);
  });
}
