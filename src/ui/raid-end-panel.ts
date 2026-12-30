// 殴り込みの夜の終わりの画面（v0.10.1 S1b の黒い板を v0.13.20 で任務の結果の画面・一時停止の画面と同じ姿に）: 終わった戦闘をそのまま見せ（主役は ui/raid-end-camera が右上へ寄せる）、左上に大きい語（勝利・夜明け・全滅 …）と
// 理由と面の進み、下に数の帯（旗艦への命中・撃沈した護衛・命中・沈んだ艇・ストアの点）、いちばん下に「編成へ」「もう一度」「次の面へ」。金のボタンは次にする事（次の面が開いていれば次の面へ・でなければもう一度。場所は変えない）。
// 文は ui/raid-lines（日本語）・raid-lines-en（英語）が組んだ行のまま＝ui/raid-end-doc が切って置くだけ。決着から RAID_END_PANEL_DELAY_MS 後に 1 回だけ作り、字は 1 コマに 1 組ずつ（重い 1 コマを作らない）。
// ボタンは RESULT_INPUT_DELAY_MS（0.7 秒）から効く＝戦っていた指の押しで進まない。現れた後の毎フレームの仕事は無い（印の帯は 1 回の描画）。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { RAID_END_DIM as DIM, RAID_END_ICON_W, RAID_END_IN as IN, RAID_END_LOSS as LOSS, RAID_END_UI as U, raidEndButtonX } from '../config/raid-end-config';
import { RAID_NEXT_JA, RAID_RETRY_JA, RAID_TO_MENU_JA } from '../config/raid-hud-config';
import { RESULT_COL as K } from '../config/result-layout-config';
import { SCREEN_BLEED } from '../config/screen-bleed';
import { TITLE_SKIN_GLASS, TITLE_SKIN_GOLD } from '../config/title-layout-config';
import { RESULT_INPUT_DELAY_MS, hudTextStyle } from '../config/ui-config';
import type { RaidStoreNote } from '../core/raid-allies';
import { raidNextOpen, type RaidEndNote } from '../core/raid-progress';
import { RAID_END_WIN, RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';
import { RESULT_BUTTON_FADE, seg } from '../core/result-reveal';
import { RAID_END_EN } from '../i18n/en/raid';
import { isEn, pick } from '../i18n/lang';
import { HudLayer } from '../systems/hud-layer';
import { RAID_CLASS_TARGET } from '../systems/raid-strike-feed';
import { MenuButton, addBuildLabel } from './menu-ui';
import { raidEndDoc, raidEndShown, type RaidEndDoc, type RaidEndTile } from './raid-end-doc';
import { raidEndOf, raidEndStrip, raidEndTable, type RaidEndCell, type RaidEndStrip } from './raid-end-layout';
import { RaidEndMarks, lastNumber } from './raid-end-marks';
import { raidEndPanelLines, raidEndTitleJa } from './raid-lines';
import { raidEndPanelLinesEn, raidEndTitleEn, raidStageNameEn } from './raid-lines-en';
import { addResultGroup, addResultShapes, addResultText, box, resultMeasure, type ResultGroup } from './result-kit';

/** 語の光が枠で切れない余白 */
const WORD_PAD = 28;
/** 結果の板のボタンの頼み（v0.10.1 S1b） */
export interface RaidEndActions {
  menu(): void;
  retry(): void;
  next(): void;
}

export class RaidEndPanel {
  /** 画面の中身（道具と tests が読む） */
  readonly doc: RaidEndDoc;
  readonly buttons: readonly MenuButton[];
  private readonly win: boolean;
  /** 次の面が開いた夜（面の進みの行を大きく金で） */
  private readonly opened: boolean;
  private readonly things: Phaser.GameObjects.GameObject[] = [];
  private readonly groups: ResultGroup[] = [];
  private readonly measure: ReturnType<typeof resultMeasure>;
  /** まだ作っていない組（1 コマに 1 つ） */
  private readonly jobs: (() => void)[];
  private marks: HudLayer | null = null;
  private ms = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly w: RaidWorld, stageNameJa: string, note: RaidEndNote | null, store: RaidStoreNote | null, on: RaidEndActions) {
    const lines = isEn() ? raidEndPanelLinesEn(w, raidStageNameEn(w.setup.rules, w.setup.stage.n), note, store) : raidEndPanelLines(w, stageNameJa, note, store);
    this.win = w.end === RAID_END_WIN;
    this.opened = note !== null && note.opened;
    this.doc = raidEndDoc((isEn() ? raidEndTitleEn : raidEndTitleJa)(raidEndShown(w), w.magazineBoom), lines, note !== null, store !== null);
    this.measure = resultMeasure(scene);
    this.dim();
    const open = note !== null && raidNextOpen(note);
    const add = (i: number, title: string, gold: boolean, tap: () => void): MenuButton =>
      new MenuButton(scene, { x: raidEndButtonX(i, GAME_WIDTH), y: U.BTN_Y, w: U.BTN_W, h: U.BTN_H, title, titlePx: U.BTN_PX, align: 'center', fitPx: 20, skin: gold ? TITLE_SKIN_GOLD : TITLE_SKIN_GLASS }, tap, RESULT_INPUT_DELAY_MS);
    this.buttons = [
      add(0, pick(RAID_TO_MENU_JA, RAID_END_EN.toMenu), false, () => on.menu()),
      add(1, pick(RAID_RETRY_JA, RAID_END_EN.retry), !open, () => on.retry()),
      add(2, pick(RAID_NEXT_JA, RAID_END_EN.next), open, () => on.next()),
    ];
    this.buttons[2]!.setEnabled(open);
    for (const b of this.buttons) b.setAlpha(0);
    let below = 0;
    let rest: (() => void) | null = null;
    this.jobs = [() => (below = this.head()), () => this.facts(below), () => (rest = this.strip()), () => rest!(), () => this.measure.destroy()];
  }

  /** 毎フレーム（現れ終わるまで）: 次の組を 1 つ作り、ボタンの濃さを進める */
  update(dtMs: number): void {
    if (this.jobs.length > 0) this.jobs.shift()!();
    const was = this.ms;
    if (was > RESULT_INPUT_DELAY_MS) return;
    this.ms += dtMs;
    const a = seg(this.ms, RESULT_BUTTON_FADE.t0, RESULT_BUTTON_FADE.ms);
    if (a !== seg(was, RESULT_BUTTON_FADE.t0, RESULT_BUTTON_FADE.ms)) for (const b of this.buttons) b.setAlpha(a);
  }

  /** 残りの組を今作る（画面の字を読む道具） */
  private finish(): void {
    while (this.jobs.length > 0) this.jobs.shift()!();
  }

  /** 戦闘の上の暗さ（左右の広げた所まで）: 一様に薄く・字のある左と下と上は濃く。下の操作に指を通さない */
  private dim(): void {
    const { scene } = this;
    const b = SCREEN_BLEED.x;
    const W = GAME_WIDTH + 2 * b;
    const base = scene.add.rectangle(-b, 0, W, GAME_HEIGHT, DIM.base, DIM.a).setOrigin(0, 0).setDepth(DEPTH.hud).setInteractive();
    const g = scene.add.graphics().setDepth(DEPTH.hud);
    const grad = (x: number, y: number, w: number, h: number, tl: number, tr: number, bl: number, br: number): void => void g.fillGradientStyle(DIM.base, DIM.base, DIM.base, DIM.base, tl, tr, bl, br).fillRect(x, y, w, h);
    const lw = b + GAME_WIDTH * DIM.leftTo;
    grad(-b, 0, lw * 0.42, GAME_HEIGHT, DIM.left, DIM.left * 0.8, DIM.left, DIM.left * 0.8);
    grad(-b + lw * 0.42, 0, lw * 0.58, GAME_HEIGHT, DIM.left * 0.8, 0, DIM.left * 0.8, 0);
    grad(-b, U.STRIP_Y - DIM.bottomDy, W, DIM.bottomDy, 0, 0, DIM.bottom, DIM.bottom);
    grad(-b, U.STRIP_Y, W, GAME_HEIGHT - U.STRIP_Y, DIM.bottom, DIM.bottom, DIM.bottom, DIM.bottom);
    grad(-b, 0, W, DIM.topH, DIM.top, DIM.top, 0, 0);
    const label = addBuildLabel(scene);
    this.things.push(base, g, label);
    for (const o of [base, g, label]) scene.tweens.add({ targets: o.setAlpha(0), alpha: 1, duration: IN.dim * 1000 });
  }

  /** 左上: 面と方針・大きい語・理由・面の進み。戻りはその下の y */
  private head(): number {
    const { doc: d, win } = this;
    const g = this.group(IN.head);
    addResultText(g, U.X, U.IDENT_Y, d.ident, U.IDENT_PX, K.amber, { maxW: GAME_WIDTH - 2 * U.X });
    const px = this.word(g, d.word);
    let y = U.WORD_Y + px * U.WORD_LH + U.RULE_DY;
    const rule = win ? K.rule.achieved : LOSS.rule;
    addResultShapes(g).fillGradientStyle(rule, rule, rule, rule, 0.95, 0, 0.95, 0).fillRect(U.X, y, U.RULE_W, 2.5);
    y += U.REASON_DY;
    if (d.reason) {
      addResultText(g, U.X, y, d.reason, U.REASON_PX, '#ffffff', { bold: true, maxW: U.TEXT_MAX_W });
      y += U.REASON_LH;
    }
    if (d.progress) {
      addResultText(g, U.X, y, d.progress, this.opened ? U.OPENED_PX : U.PROGRESS_PX, win ? K.gold : K.strong, { bold: this.opened, maxW: U.TEXT_MAX_W });
      y += U.PROGRESS_LH;
    }
    return y;
  }

  /** 縦にぼかした大きい語（勝ちは任務達成と同じ金・負けは静かな赤橙）。長い語は幅に収まる大きさで描く。戻りは字の大きさ */
  private word(g: ResultGroup, text: string): number {
    const { win } = this;
    const px = Math.floor(U.WORD_PX * Math.min(1, U.WORD_MAX_W / Math.max(1, this.measure.m(text, U.WORD_PX, true))));
    const t = new Phaser.GameObjects.Text(this.scene, 0, 0, text, {
      ...hudTextStyle(px, '#ffffff'), fontStyle: 'bold', padding: { x: WORD_PAD, y: WORD_PAD },
      shadow: { offsetX: 0, offsetY: 0, color: win ? K.wordGlow : 'rgba(0,0,0,0.95)', blur: (win ? 24 : 10) * RENDER_SCALE, fill: true, stroke: false },
    });
    const fill = t.context.createLinearGradient(0, px * 0.06, 0, px);
    (win ? K.word.achieved : LOSS.word).forEach((c, i) => fill.addColorStop(i / 2, c));
    t.setFill(fill).setOrigin(WORD_PAD / t.width, WORD_PAD / t.height).setPosition(U.X - 3, U.WORD_Y);
    g.add(t);
    return px;
  }

  /** 升に入らない数の表（ブラックキャット・水上機・装備。無い夜は何も作らない） */
  private facts(top: number): void {
    const { facts } = this.doc;
    if (facts.length === 0) return;
    const g = this.group(IN.facts);
    const t = raidEndTable(facts, this.measure.m);
    const lh = Math.min(U.FACT_LH, (U.FACT_BOTTOM - top) / facts.length);
    t.rows.forEach((r, i) => {
      const base = top + i * lh + 18;
      addResultText(g, U.X, base - 14, r.head, U.FACT_PX, K.soft);
      for (const q of r.runs) {
        const s = q.text.trimStart(); // 頭の空白は x に足す（字の枠の左端がずれない）
        const x = U.X + q.x + (q.text.length - s.length) * U.FACT_PX * 0.602;
        if (q.num) addResultText(g, x, base - 18.5, s, U.FACT_NUM_PX, '#f4f9ff', { bold: true });
        else addResultText(g, x, base - 14, s, U.FACT_PX, '#b9cade');
      }
    });
  }

  /** 数の帯: 升 4 つ（題・数/分母・注・目盛りの帯）と、右端のストアの点。戻りは残り半分の仕事（字は重いので 2 コマに分ける。現れる組は同じ） */
  private strip(): () => void {
    const { doc: d, win } = this;
    const g = this.group(IN.strip);
    const lay = raidEndStrip(GAME_WIDTH, d, this.measure.m);
    const s = addResultShapes(g);
    const y = U.STRIP_Y;
    box(s, { x: U.M, y, w: GAME_WIDTH - 2 * U.M, h: U.STRIP_H }, K.glass, K.glassA, K.stroke, K.strokeA);
    if (lay.total) {
      if (win) s.fillGradientStyle(0xf2b04c, 0xf2b04c, 0xf2b04c, 0xf2b04c, 0.06, 0.32, 0.06, 0.32);
      else s.fillStyle(0x8fc8ff, 0.1);
      s.fillRect(lay.total.x, y + 1, lay.total.w - 1, U.STRIP_H - 2);
    }
    for (const c of lay.cells.slice(1)) s.fillStyle(0x8fc8ff, 0.2).fillRect(c.x, y + 16, 1.5, U.STRIP_H - 32);
    const tile = (i: number): void => this.tile(g, d.tiles[i]!, lay.cells[i]!, i);
    tile(0);
    tile(1);
    this.marks = new HudLayer(this.scene, DEPTH.hud + 1.1);
    this.marks.add(new RaidEndMarks({ doc: d, lay, flag: RAID_CLASS_TARGET[this.w.ships[RAID_FLAGSHIP]!.kit.classCode] ?? 0, sunk: win, with: g }));
    return () => {
      tile(2);
      tile(3);
      if (lay.total) this.total(g, lay.total, d.store!);
    };
  }

  private tile(g: ResultGroup, q: RaidEndTile, c: RaidEndCell, i: number): void {
    const x = c.x + U.PAD;
    const w = c.w - 2 * U.PAD;
    const base = U.STRIP_Y + U.NUM_BASE;
    const px = i === 0 ? U.HERO_PX : U.NUM_PX;
    const nil = q.value === '0';
    const gold = i === 0 && this.win;
    addResultText(g, x, U.STRIP_Y + U.LABEL_DY, q.label, U.LABEL_PX, '#cfe0f0', { maxW: w - RAID_END_ICON_W[i]! + 8 });
    addResultText(g, x, base - px * 0.87, q.value, px, nil ? K.soft : gold ? '#ffe2ae' : '#ffffff', { bold: true, a: nil ? 0.75 : 1 });
    const nx = x + this.measure.m(q.value, px, true) + 5;
    const of = raidEndOf(q);
    if (of !== '') addResultText(g, nx, base - U.OF_PX * 0.87, of, U.OF_PX, K.soft, { maxW: x + w - nx });
    // 旗艦の升の注は琥珀・「敵の銃撃で爆発」は下の帯のその分と同じ赤茶
    const ink = (s: string): string => (i === 0 ? K.amber : i === 2 && s === q.extra && lastNumber(s) > 0 ? '#e3a596' : '#b9cade');
    c.notes.forEach((s, k) => addResultText(g, x, U.STRIP_Y + U.NOTE_DY + k * U.NOTE_LH, s, U.NOTE_PX, ink(s), { maxW: w }));
  }

  /** ストアの点（右へそろえる。任務の結果のスコアの升と同じ所） */
  private total(g: ResultGroup, c: RaidEndCell, q: RaidEndTile): void {
    const { win } = this;
    const right = c.x + c.w - U.PAD;
    const y = U.STRIP_Y;
    const nil = q.value === '+0'; // 0 点の夜は大きな 0 を光らせない
    addResultText(g, c.x + U.PAD, y + U.LABEL_DY, q.label, U.LABEL_PX, win ? K.amber : K.soft);
    addResultText(g, right, y + U.NUM_BASE - U.NUM_PX * 0.87, q.value, U.NUM_PX, nil ? K.soft : win ? '#ffe2ae' : K.strong, { bold: true, right: true, a: nil ? 0.75 : 1, maxW: c.w - 2 * U.PAD, ...(win ? { blur: 14, glow: 'rgba(255,160,70,0.5)' } : {}) });
    c.notes.forEach((s, k) => addResultText(g, right, y + U.NOTE_DY + k * U.NOTE_LH, s, U.NOTE_PX, win ? '#ffd79a' : '#cfe0f0', { right: true, maxW: c.w - 2 * U.PAD }));
  }

  /** 一緒に現れる組（始まりから delay 秒の後、下から少し上がって出る） */
  private group(delay: number): ResultGroup {
    const g = addResultGroup(this.scene).setDepth(DEPTH.hud + 1).setAlpha(0).setY(IN.rise);
    this.groups.push(g);
    this.scene.tweens.add({ targets: g, alpha: 1, y: 0, duration: IN.s * 1000, delay: Math.max(0, delay * 1000 - this.ms), ease: 'Cubic.easeOut' });
    return g;
  }

  /** 画面の字（道具が読む） */
  get lines(): string[] {
    this.finish();
    const out: string[] = [];
    for (const g of this.groups) for (const o of g.list) if (o instanceof Phaser.GameObjects.Text) out.push(o.text);
    return out;
  }

  destroy(): void {
    if (this.jobs.length > 0) this.measure.destroy();
    for (const o of [...this.things, ...this.groups]) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    for (const b of this.buttons) b.destroy();
    this.marks?.destroy();
    this.things.length = this.groups.length = this.jobs.length = 0;
  }
}
