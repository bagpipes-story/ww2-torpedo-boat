// Result の戦闘記録（v0.13.6）: 左に任務の経過（今までの Result の行）、右にくわしい記録（距離帯の表＝今夜の点・目標の帯・通算の印と、命中率を合わせる根拠の行。CLAUDE.md §9）。
// 頭は今までの見出しの 1 行のまま。置き場と折り返しは ui/result-log-layout。作るのは現れ終わった次のコマか初めて開いた時の 1 回だけ（create では作らない）。
import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/game-config';
import { RESULT_COL as K, RESULT_NIGHT_JA, RESULT_RECORD_JA, RESULT_UI as U, type FigureKind, type IconKind } from '../config/result-layout-config';
import { HOME_COLOR_TEXT, HUD_COLOR_WARN } from '../config/ui-config';
import { RESULT_SCREEN_EN } from '../i18n/en/result';
import { pick } from '../i18n/lang';
import type { ResultRowKind } from './result-doc';
import { addResultGroup, addResultIcon, addResultShapes, addResultText, box, type ResultGroup } from './result-kit';
import { BAND_DOT, BAND_X, resultLog, type LogBand, type LogRow } from './result-log-layout';
import type { Box } from './result-layout';
import type { ResultDoc } from './result-view-data';
import type { Measure } from './result-wrap';

/** 行の種類ごとの絵（頭の行は任務の相手＝ResultDoc.leadIcon） */
const ROW_ICON: Readonly<Record<Exclude<ResultRowKind, 'lead'>, IconKind>> = {
  fact: 'note', status: 'flag', raid: 'raid', dawn: 'sun', chase: 'plane', clock: 'clock', escort: 'boat', friendly: 'plane', seaplane: 'floatplane', crew: 'crew', storm: 'storm', home: 'home', record: 'note', legend: 'note', boat: 'boat',
};
const ICON_PX = 22;
const NOTE_PX = 18;
const PALE = 0x8fc8ff;

export class ResultLogView {
  private readonly group: ResultGroup;
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly d: ResultDoc, m: Measure) {
    const lay = resultLog(GAME_WIDTH, d, m);
    this.group = addResultGroup(scene).setVisible(false);
    this.g = addResultShapes(this.group);
    const s = lay.sheet;
    const x = s.x + U.SHEET_PAD;
    const w = s.w - 2 * U.SHEET_PAD;
    box(this.g, s, K.sheet, K.sheetA, K.stroke, K.strokeA);
    addResultText(this.group, x, s.y + 14, d.headLine, 24, d.achieved ? HOME_COLOR_TEXT : HUD_COLOR_WARN, { maxW: w, blur: 0 });
    this.g.fillStyle(PALE, 0.26).fillRect(x, s.y + 50, w, 1.5);
    this.g.fillStyle(PALE, 0.16).fillRect(s.x + s.w / 2, s.y + 62, 1.5, s.h - 76);
    this.caption(lay.left, pick(RESULT_NIGHT_JA, RESULT_SCREEN_EN.night));
    this.caption(lay.right, pick(RESULT_RECORD_JA, RESULT_SCREEN_EN.record));
    for (const r of lay.night) this.row(r, lay.left.w);
    for (const r of lay.record) this.row(r, lay.right.w);
    lay.bands.forEach((b, i) => this.band(b, i, lay.right, lay.barW));
  }

  setVisible(v: boolean): void {
    this.group.setVisible(v);
  }

  private caption(b: Box, text: string): void {
    this.g.fillStyle(0xffc66b, 1).fillRect(b.x, U.SHEET_Y + 66, 4, 18);
    addResultText(this.group, b.x + 13, U.SHEET_Y + 65, text, 18, K.amber, { blur: 0 });
  }

  /** 1 行: 絵と文（折った行は 1 つの字に） */
  private row(r: LogRow, w: number): void {
    const { kind, quiet } = r.row;
    const lead = kind === 'lead';
    const icon = lead ? this.d.leadIcon : ROW_ICON[kind];
    const kpi = kind === 'record' || kind === 'legend';
    const color = quiet ? '#8296ac' : lead ? '#ffffff' : kind === 'home' ? K.warn : kpi ? K.kpi : kind === 'boat' ? '#c6d6e6' : K.strong;
    if (r.ruleY > 0) this.g.fillStyle(PALE, 0.12).fillRect(r.x, r.ruleY, w, 1);
    const note = icon === 'note';
    const s = note ? NOTE_PX : ICON_PX;
    const tint = lead ? (this.d.achieved ? 0x8fc8ff : 0xff8a7a) : kind === 'home' ? 0xff8a7a : note ? (kpi ? 0xe8d48a : 0x9fb3c8) : quiet ? 0x5d7086 : 0x8fa6be;
    addResultIcon(this.group, icon, r.x + (ICON_PX - s) / 2, r.y + (r.lh - s) / 2 + 1, s, s, tint, note ? 0.6 : 1);
    addResultText(this.group, r.x + U.LOG_ICON_W, r.y + r.px * 0.12, r.lines.join('\n'), r.px, color, { bold: lead, blur: 0, lineH: r.lh, maxW: w - U.LOG_ICON_W });
  }

  /** 距離帯の 1 段: 帯の名・今夜の「命中 / 発射」と魚雷の点・通算の文と、0〜100% の棒（砂色 = 目標・白 = 通算） */
  private band(b: LogBand, i: number, col: Box, barW: number): void {
    const q = b.band;
    const g = this.g;
    if (i > 0) g.fillStyle(PALE, 0.12).fillRect(col.x, b.y - 0.5, col.w, 1);
    const mid = b.y + b.h / 2;
    const y = q.career === '' ? mid - b.px * 0.56 : mid - b.px * 1.2 - 1;
    const x = col.x + BAND_X;
    const hit = q.hits > 0;
    const namePx = Math.max(18, b.px - 1);
    addResultText(this.group, col.x, mid - namePx * 0.58, q.band, namePx, K.strong, { blur: 0, maxW: BAND_X - 12 });
    const t = addResultText(this.group, x, y, q.tonight, b.px, hit ? '#ffffff' : K.soft, { bold: hit, blur: 0 });
    const cy = y + b.px * 0.52;
    let dx = x + Math.max(t.width + BAND_DOT.gap, BAND_DOT.min);
    const dots = (n: number, kind: FigureKind, tint: number, a: number): void => {
      for (let k = 0; k < n; k++, dx += BAND_DOT.pitch) addResultIcon(this.group, kind, dx - 2, cy - 8, 16, 16, tint, a);
    };
    dots(q.hits, 'dotHit', 0x8fc8ff, 1);
    dots(q.duds, 'dotDud', 0xffc66b, 1);
    dots(q.misses, 'dotMiss', 0x9fb3c8, 0.75);
    if (q.career === '') return;
    addResultText(this.group, x, mid + 1, q.career, b.careerPx, K.kpi, { blur: 0, maxW: col.w - BAND_X });
    if (!q.tally) return;
    const w = barW;
    const x0 = col.x + col.w - w;
    const [, , pct, lo, hi] = q.tally;
    g.fillStyle(0x9fb3c8, 0.24).fillRect(x0, cy - 3, w, 6);
    g.fillStyle(0xe8d48a, 0.7).fillRect(x0 + (w * lo) / 100, cy - 3, (w * (hi - lo)) / 100, 6);
    g.fillStyle(0xffffff, 1).fillRect(x0 + (w * pct) / 100 - 1.5, cy - 7, 3, 14);
  }
}
