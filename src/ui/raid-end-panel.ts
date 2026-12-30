// 殴り込みの夜の終わりの画面（v0.10.1 S1b の黒い板を v0.13.20 で任務の結果の画面と同じ姿に）: 終わった戦闘を暗く沈め、左上に大きい語（勝利・夜明け・全滅 …）と理由と面の進み、下に数の帯
// （旗艦への命中・撃沈した護衛・命中・沈んだ艇・ストアの点）、いちばん下に「編成へ」「もう一度」「次の面へ」。金のボタンは次にする事（次の面が開いていれば次の面へ・でなければもう一度）。
// 文は ui/raid-lines（日本語）・raid-lines-en（英語）が組んだ行のまま＝ui/raid-end-doc が切って置くだけ。決着から RAID_END_PANEL_DELAY_MS 後に 1 回だけ作る（毎フレームの仕事は現れる間の tween だけ）。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { PAUSE_SKIN } from '../config/pause-config';
import { RAID_END_DIM as DIM, RAID_END_IN as IN, RAID_END_UI as U, raidEndButtonX, raidEndCellW } from '../config/raid-end-config';
import { RAID_NEXT_JA, RAID_RETRY_JA, RAID_TO_MENU_JA } from '../config/raid-hud-config';
import { RESULT_COL as K } from '../config/result-layout-config';
import { SCREEN_BLEED } from '../config/screen-bleed';
import { TITLE_SKIN_GOLD } from '../config/title-layout-config';
import { hudTextStyle } from '../config/ui-config';
import type { RaidStoreNote } from '../core/raid-allies';
import { raidNextOpen, type RaidEndNote } from '../core/raid-progress';
import { RAID_END_WIN, type RaidWorld } from '../core/raid-types';
import { RAID_END_EN } from '../i18n/en/raid';
import { isEn, pick } from '../i18n/lang';
import { MenuButton } from './menu-ui';
import { raidEndDoc, raidEndNoteRows, raidEndShown, type RaidEndDoc, type RaidEndTile } from './raid-end-doc';
import { raidEndPanelLines, raidEndTitleJa } from './raid-lines';
import { raidEndPanelLinesEn, raidEndTitleEn, raidStageNameEn } from './raid-lines-en';
import { addResultGroup, addResultShapes, addResultText, box, type ResultGroup } from './result-kit';

/** 語の光が枠で切れない余白 */
const WORD_PAD = 28;
/** 結果の板のボタンの頼み（v0.10.1 S1b） */
export interface RaidEndActions {
  menu(): void;
  retry(): void;
  next(): void;
}

export class RaidEndPanel {
  /** 帯の升と同じ順の文書（道具と tests が読む） */
  readonly doc: RaidEndDoc;
  private readonly win: boolean;
  private readonly shade: Phaser.GameObjects.GameObject[] = [];
  private readonly groups: ResultGroup[] = [];
  private readonly buttons: MenuButton[] = [];

  constructor(private readonly scene: Phaser.Scene, w: RaidWorld, stageNameJa: string, note: RaidEndNote | null, store: RaidStoreNote | null, on: RaidEndActions) {
    const lines = isEn() ? raidEndPanelLinesEn(w, raidStageNameEn(w.setup.rules, w.setup.stage.n), note, store) : raidEndPanelLines(w, stageNameJa, note, store);
    this.win = w.end === RAID_END_WIN;
    this.doc = raidEndDoc((isEn() ? raidEndTitleEn : raidEndTitleJa)(raidEndShown(w), w.magazineBoom), lines, note !== null, store !== null);
    this.dim();
    this.head();
    this.strip();
    const open = note !== null && raidNextOpen(note);
    const add = (i: number, title: string, gold: boolean, tap: () => void): MenuButton => {
      const b = new MenuButton(scene, { x: raidEndButtonX(i, GAME_WIDTH), y: U.BTN_Y, w: U.BTN_W, h: U.BTN_H, title, titlePx: U.BTN_PX, align: 'center', fitPx: 20, skin: gold ? TITLE_SKIN_GOLD : PAUSE_SKIN }, tap);
      this.buttons.push(b);
      return b;
    };
    add(0, pick(RAID_TO_MENU_JA, RAID_END_EN.toMenu), false, () => on.menu());
    add(1, pick(RAID_RETRY_JA, RAID_END_EN.retry), !open, () => on.retry());
    add(2, pick(RAID_NEXT_JA, RAID_END_EN.next), open, () => on.next()).setEnabled(open);
  }

  /** 戦闘の上の暗さ（左右の広げた所まで）。下の操作に指を通さない */
  private dim(): void {
    const { scene } = this;
    const b = SCREEN_BLEED.x;
    const W = GAME_WIDTH + 2 * b;
    const base = scene.add.rectangle(-b, 0, W, GAME_HEIGHT, DIM.base, DIM.a).setOrigin(0, 0).setDepth(DEPTH.hud).setInteractive();
    const g = scene.add.graphics().setDepth(DEPTH.hud);
    g.fillGradientStyle(DIM.base, DIM.base, DIM.base, DIM.base, DIM.left, 0, DIM.left, 0).fillRect(-b, 0, b + GAME_WIDTH * 0.72, GAME_HEIGHT);
    g.fillGradientStyle(DIM.base, DIM.base, DIM.base, DIM.base, 0, 0, DIM.bottom, DIM.bottom).fillRect(-b, U.STRIP_Y - 90, W, GAME_HEIGHT - U.STRIP_Y + 90);
    this.shade.push(base, g);
    for (const o of [base, g]) {
      o.setAlpha(0);
      scene.tweens.add({ targets: o, alpha: 1, duration: IN.dim * 1000 });
    }
  }

  /** 左上: 面と方針・大きい語・理由・面の進み・升に入らない数 */
  private head(): void {
    const { doc: d, win } = this;
    const g = this.group(IN.word);
    addResultText(g, U.X, U.IDENT_Y, d.ident, U.IDENT_PX, K.amber, { maxW: GAME_WIDTH - 2 * U.X });
    const word = this.word(g, d.word);
    const y = U.WORD_Y + word.px * 1.08;
    addResultShapes(g).fillGradientStyle(win ? K.rule.achieved : K.rule.unmet, win ? K.rule.achieved : K.rule.unmet, win ? K.rule.achieved : K.rule.unmet, win ? K.rule.achieved : K.rule.unmet, 0.95, 0, 0.95, 0).fillRect(U.X, y + U.RULE_DY - 6, 620, 2.5);
    let yy = y + U.REASON_DY;
    if (d.reason) {
      addResultText(g, U.X, yy, d.reason, U.REASON_PX, '#ffffff', { bold: true, maxW: U.FACT_MAX_W });
      yy += U.PROGRESS_DY - U.REASON_DY;
    }
    if (d.progress) {
      addResultText(g, U.X, yy, d.progress, U.PROGRESS_PX, win ? K.gold : K.strong, { maxW: U.FACT_MAX_W });
      yy += U.FACT_DY - U.PROGRESS_DY;
    }
    d.facts.forEach((s, i) => addResultText(g, U.X, yy + i * U.FACT_LH, s, U.FACT_PX, '#b9cade', { maxW: U.FACT_MAX_W }));
  }

  /** 縦にぼかした大きい語（任務達成・任務未達と同じ色）。長い語は幅に収まる大きさで描く */
  private word(g: ResultGroup, text: string): { px: number } {
    const ink = K.word[this.win ? 'achieved' : 'unmet'];
    const probe = new Phaser.GameObjects.Text(this.scene, 0, 0, text, { ...hudTextStyle(U.WORD_PX), fontStyle: 'bold' });
    const px = Math.floor(U.WORD_PX * Math.min(1, U.WORD_MAX_W / Math.max(1, probe.width)));
    probe.destroy();
    const t = new Phaser.GameObjects.Text(this.scene, 0, 0, text, {
      ...hudTextStyle(px, '#ffffff'), fontStyle: 'bold', padding: { x: WORD_PAD, y: WORD_PAD },
      shadow: { offsetX: 0, offsetY: 0, color: this.win ? K.wordGlow : 'rgba(0,0,0,0.95)', blur: (this.win ? 24 : 10) * RENDER_SCALE, fill: true, stroke: false },
    });
    const fill = t.context.createLinearGradient(0, px * 0.06, 0, px);
    ink.forEach((c, i) => fill.addColorStop(i / 2, c));
    t.setFill(fill).setOrigin(WORD_PAD / t.width, WORD_PAD / t.height).setPosition(U.X - 3, U.WORD_Y);
    g.add(t);
    return { px };
  }

  /** 数の帯: 升 4 つ（題・数/分母・注か帯）と、右端のストアの点 */
  private strip(): void {
    const { doc: d, win } = this;
    const back = this.group(IN.strip);
    const g = addResultShapes(back);
    const y = U.STRIP_Y;
    const right = GAME_WIDTH - U.M;
    box(g, { x: U.M, y, w: GAME_WIDTH - 2 * U.M, h: U.STRIP_H }, K.glass, K.glassA, K.stroke, K.strokeA);
    const tint = win ? 0xf2b04c : 0x8fc8ff;
    g.fillGradientStyle(tint, tint, tint, tint, 0.05, win ? 0.32 : 0.16, 0.05, win ? 0.32 : 0.16).fillRect(right - U.TOTAL_W, y + 1, U.TOTAL_W - 1, U.STRIP_H - 2);
    const cw = raidEndCellW(GAME_WIDTH);
    d.tiles.forEach((q, i) => {
      if (i > 0) g.fillStyle(0x8fc8ff, 0.2).fillRect(U.M + i * cw, y + 16, 1.5, U.STRIP_H - 32);
      this.tile(this.group(IN.strip + (i + 1) * IN.step), q, U.M + i * cw + U.PAD, cw - 2 * U.PAD + 6, i === 0 || i === 1 ? 0xffd76a : i === 3 ? 0xff8a7a : 0);
    });
    if (!d.store) return;
    const s = this.group(IN.strip + 5 * IN.step);
    addResultText(s, right - U.TOTAL_W + U.PAD, y + 14, d.store.label, U.LABEL_PX, win ? K.amber : K.soft);
    addResultText(s, right - U.PAD, y + 40, d.store.value, U.NUM_PX, win ? '#ffe2ae' : K.strong, { bold: true, right: true, maxW: U.TOTAL_W - 2 * U.PAD });
    addResultText(s, right - U.PAD, y + 96, d.store.note, U.NOTE_PX, win ? '#ffd79a' : '#cfe0f0', { right: true, maxW: U.TOTAL_W - 2 * U.PAD });
  }

  private tile(g: ResultGroup, q: RaidEndTile, x: number, w: number, bar: number): void {
    const y = U.STRIP_Y;
    const nil = q.value === '0';
    addResultText(g, x, y + 14, q.label, U.LABEL_PX, '#cfe0f0', { maxW: w });
    const n = addResultText(g, x, y + 36, q.value, U.NUM_PX, nil ? K.soft : '#ffffff', { bold: true, a: nil ? 0.7 : 1 });
    const nx = x + n.width - 2 * (x - n.x) + 4;
    const of = [q.of === '' ? '' : `/${q.of}`, q.unit].filter((s) => s !== '').join(' ');
    if (of !== '') addResultText(g, nx, y + 52, of, U.OF_PX, K.soft, { maxW: x + w - nx });
    if (q.note) addResultText(g, x, y + 82, raidEndNoteRows(q.note, w / U.NOTE_PX), U.NOTE_PX, bar === 0 ? K.soft : K.amber, { maxW: w, lineH: U.NOTE_LH });
    if (q.of === '' || bar === 0) return;
    const k = Math.min(1, Number(q.value) / Math.max(1, Number(q.of)));
    const s = addResultShapes(g);
    const by = y + U.STRIP_H - 13;
    s.fillStyle(0x1b2a3a, 0.95).fillRect(x, by, w - 6, U.BAR_H);
    if (k > 0) s.fillStyle(bar, 1).fillRect(x, by, Math.max(2, (w - 6) * k), U.BAR_H);
  }

  /** 一緒に現れる組（delay 秒の後、下から少し上がって出る） */
  private group(delay: number): ResultGroup {
    const g = addResultGroup(this.scene).setDepth(DEPTH.hud + 1).setAlpha(0).setY(10);
    this.groups.push(g);
    this.scene.tweens.add({ targets: g, alpha: 1, y: 0, duration: IN.s * 1000, delay: delay * 1000, ease: 'Cubic.easeOut' });
    return g;
  }

  /** 画面の字（道具が読む） */
  get lines(): string[] {
    const out: string[] = [];
    for (const g of this.groups) for (const o of g.list) if (o instanceof Phaser.GameObjects.Text) out.push(o.text);
    return out;
  }

  destroy(): void {
    for (const o of [...this.shade, ...this.groups]) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    for (const b of this.buttons) b.destroy();
    this.shade.length = this.groups.length = this.buttons.length = 0;
  }
}
