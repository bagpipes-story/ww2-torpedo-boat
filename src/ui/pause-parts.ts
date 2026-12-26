// 一時停止の画面の、任務と殴り込みで同じ部品（v0.13.12）: 頭（一時停止の印と語・一言・名）・状態の升・右の板。物は開いた時に 1 回だけ作る（§7。止まっている画面なので毎フレームの仕事は無い）。
import type Phaser from 'phaser';
import type { StoreArtPiece, StoreArtQueue } from '../assets/store-art-queue';
import { DEPTH, GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { PAUSE_CELL as C, PAUSE_COLOR, PAUSE_HEAD as H, PAUSE_PANEL as P, PAUSE_TEXT, PAUSE_X, pauseChartRect, pauseLeftW, pausePanelRect } from '../config/pause-config';
import { STAGE_AMBER, STAGE_COL } from '../config/store-stage-config';
import type { PauseBar, PauseCell } from './pause-status';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';

const D = DEPTH.hud;

/** 頭: ❚❚ 一時停止・一言・名（1 行に収まるまで縮める） */
export function pauseHead(scene: Phaser.Scene, title: string, note: string, name: string): void {
  const w = pauseLeftW(GAME_WIDTH);
  for (const i of [0, 1]) scene.add.rectangle(PAUSE_X + i * (H.barsW + H.barsGap), H.y + 4, H.barsW, H.barsH, STAGE_AMBER).setOrigin(0, 0).setDepth(D);
  new StoreLabel(scene, PAUSE_X + H.barsDx, H.y, H.px, STAGE_COL.amber, { bold: true }).set(title, w - H.barsDx);
  new StoreLabel(scene, PAUSE_X, H.noteY, H.notePx, STAGE_COL.soft).set(note, w);
  new StoreLabel(scene, PAUSE_X, H.nameY, H.namePx, STAGE_COL.name, { bold: true }).set(name, w, H.nameMinK);
}

/** 割合の帯（下地・中身・青い目盛り） */
export function pauseBar(scene: Phaser.Scene, x: number, y: number, w: number, h: number, b: PauseBar): void {
  scene.add.rectangle(x, y, w, h, PAUSE_COLOR.barBack, 0.95).setOrigin(0, 0).setDepth(D);
  if (b.k > 0) scene.add.rectangle(x, y, Math.max(1, w * b.k), h, b.color, 1).setOrigin(0, 0).setDepth(D + 0.1);
  if (b.need !== undefined) scene.add.rectangle(x + w * b.need, y + h / 2, 3, h + 9, PAUSE_COLOR.need, 1).setDepth(D + 0.2);
}

/** 状態の升（3 列。y0 から rowH ごと） */
export function pauseCells(scene: Phaser.Scene, cells: readonly PauseCell[], y0: number, rowH: number): void {
  const cw = pauseLeftW(GAME_WIDTH) / C.cols;
  cells.forEach((q, i) => {
    const x = PAUSE_X + (i % C.cols) * cw;
    const y = y0 + Math.floor(i / C.cols) * rowH;
    const w = cw - C.padR;
    new StoreLabel(scene, x, y, C.labelPx, q.warn ? PAUSE_TEXT.warn : STAGE_COL.soft).set(q.label, w + C.padR - 4);
    const unit = new StoreLabel(scene, x, y + C.numDy + C.unitDy, C.unitPx, STAGE_COL.soft);
    const uw = unit.set(q.unit);
    const nw = new StoreLabel(scene, x, y + C.numDy, C.numPx, q.warn ? PAUSE_TEXT.warn : PAUSE_TEXT.num, { bold: true }).set(q.value, w - uw - (q.unit ? C.unitGap : 0) + 6, 0.7);
    unit.move(x + nw + C.unitGap);
    if (q.bar) pauseBar(scene, x, y + C.barDy, w, C.barH, q.bar);
  });
}

/** 右の板: 頭の行（左に題・右に青い距離）・図・下の一言 */
export function pausePanel(scene: Phaser.Scene, art: StoreArtQueue, raid: boolean, head: string, right: string, note: string, piece: (w: number, h: number, k: number) => StoreArtPiece): void {
  const p = pausePanelRect(GAME_WIDTH, raid);
  const c = pauseChartRect(GAME_WIDTH, raid);
  scene.add.rectangle(p.x, p.y, p.w, p.h, 0x050c16, 0.88).setOrigin(0, 0).setStrokeStyle(2, 0x8fc8ff, 0.42).setDepth(D - 0.5);
  const y = p.y + P.headH / 2 + 1;
  const rw = new StoreLabel(scene, p.x + p.w - P.headPad, y, P.headPx, STAGE_COL.blue, { bold: true, align: 'right', v: 'mid' }).set(right);
  new StoreLabel(scene, p.x + P.headPad, y, P.headPx, STAGE_COL.amber, { bold: true, v: 'mid' }).set(head, p.w - 2 * P.headPad - rw - 10);
  new StoreLabel(scene, p.x + p.w / 2, p.y + p.h - P.noteH / 2, P.notePx, STAGE_COL.soft, { align: 'center', v: 'mid' }).set(note, p.w - 2 * P.headPad);
  const k = Math.min(3, RENDER_SCALE);
  new StorePic(scene, art, c.x + c.w / 2, c.y + c.h / 2, D - 0.3).set(piece(c.w, c.h, k), (img) => void img.setDisplaySize(c.w, c.h));
}
/** 距離の数（1,000 ごとの区切り） */
export const pauseNum = (m: number): string => String(Math.max(0, Math.round(m))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
