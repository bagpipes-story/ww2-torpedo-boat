// Result の表の面の左の列（v0.13.6）: 任務の名と印・大きな判定の語（帰投は鐘の 2 打に合わせて半分ずつ、失った夜は 1 語が静かに降りる）・光の線・理由と「夜明け後 N 秒」の札・
// 達成の条件か金の杯・本文の頭と艦の行・艇の様子（HP・乗員・燃料・時間）。置き場は ui/result-layout、現れる秒は core/result-reveal。字と形は作る時に 1 回だけ（apply は α・位置・倍率を書くだけ）。
import Phaser from 'phaser';
import { addTrophyImage } from '../assets/trophy-art';
import { paintCanvas } from '../assets/sea-art';
import { DEPTH, RENDER_SCALE } from '../config/game-config';
import { RESULT_COL as K, RESULT_LOW, RESULT_SAFE_JA, RESULT_TIME_JA, RESULT_UI as U, type IconKind } from '../config/result-layout-config';
import { hudTextStyle } from '../config/ui-config';
import { easeOutBack, easeOutCubic, easeOutQuart, easeSine, seg, type RevealPlan } from '../core/result-reveal';
import { RESULT_SCREEN_EN } from '../i18n/en/result';
import { pick } from '../i18n/lang';
import { bare } from './result-doc';
import { addResultGroup, addResultIcon, addResultShapes, addResultText, box, showGroup, type ResultGroup } from './result-kit';
import { resultColumn, type FactKind, type ResultColumn } from './result-layout';
import type { ResultDoc } from './result-view-data';
import type { Measure } from './result-wrap';

const RULE_KEY = 'tex-result-rule';
const RULE_H = 2.5;
/** 判定の語の光が枠で切れない余白 */
const WORD_PAD = 32;
const FACT_LOOK: Readonly<Record<FactKind, { color: string; tint: number }>> = {
  cond: { color: K.cond, tint: 0xff8a7a },
  lead: { color: K.strong, tint: 0x8fa6be },
  state: { color: '#b9cade', tint: 0x8fa6be },
  near: { color: K.amber, tint: 0xffc66b },
};
const FACT_ICON: Readonly<Record<Exclude<FactKind, 'lead'>, IconKind>> = { cond: 'aim', state: 'flag', near: 'home' };

/** 右へ消える光の線（白。色は tint） */
function ensureRule(scene: Phaser.Scene): string {
  paintCanvas(scene, RULE_KEY, 320, 4, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 320, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, 4);
  });
  return RULE_KEY;
}

export class ResultFront {
  private readonly fixed: ResultGroup;
  private readonly reason: ResultGroup;
  private readonly block: ResultGroup;
  private readonly gauges: ResultGroup;
  private readonly words: Phaser.GameObjects.Text[] = [];
  private readonly wordY: number;
  private readonly rule: Phaser.GameObjects.Image;
  private cup: Phaser.GameObjects.Image | null = null;

  constructor(scene: Phaser.Scene, private readonly d: ResultDoc, private readonly p: RevealPlan, m: Measure) {
    const c = resultColumn(d, m);
    this.fixed = addResultGroup(scene);
    this.reason = addResultGroup(scene);
    this.block = addResultGroup(scene);
    this.gauges = addResultGroup(scene);
    this.addIdent(m);
    const px = d.en ? U.WORD_PX_EN : U.WORD_PX;
    this.wordY = c.word + px / 2;
    this.addWord(px, m);
    this.rule = new Phaser.GameObjects.Image(scene, U.X, c.ruleY, ensureRule(scene)).setOrigin(0, 0).setTint(d.achieved ? K.rule.achieved : K.rule.unmet);
    this.fixed.add(this.rule);
    this.addReason(c);
    this.addBlock(c, m);
    this.addGauges(m);
  }

  /** 「任務 2 / 7 ・ 任務名」と ハード・史実・カスタム の印 */
  private addIdent(m: Measure): void {
    const g = addResultShapes(this.fixed);
    addResultText(this.fixed, U.X, U.IDENT_Y, this.d.ident, U.IDENT_PX, K.amber);
    let x = U.X + (this.d.ident ? m(this.d.ident, U.IDENT_PX) + 14 : 0);
    for (const mark of this.d.head.marks) {
      const s = bare(mark);
      const w = m(s, U.IDENT_MARK_PX) + 16;
      box(g, { x, y: U.IDENT_Y - 2, w, h: U.IDENT_MARK_H }, 0xffc66b, 0.1, 0xffc66b, 0.55, 1.5);
      addResultText(this.fixed, x + 8, U.IDENT_Y + 2.5, s, U.IDENT_MARK_PX, '#ffe2ae', { blur: 0 });
      x += w + 8;
    }
  }

  /** 判定の語を半分ずつ 2 つの字に（日本語は 2 文字目の後・英語は空白で切る）。縦のぼかしの塗りと光 */
  private addWord(px: number, m: Measure): void {
    const d = this.d;
    const word = d.head.word;
    const cut = d.en ? word.indexOf(' ') + 1 : 2;
    let x: number = U.X - (d.en ? 0 : 4);
    for (const half of [word.slice(0, cut), word.slice(cut)]) {
      const w = m(half, px, true);
      const blur = d.achieved ? 24 : 10;
      const t = new Phaser.GameObjects.Text(this.fixed.scene, x + w / 2, this.wordY, half, {
        ...hudTextStyle(px, '#ffffff'), fontStyle: 'bold', padding: { x: WORD_PAD, y: WORD_PAD },
        shadow: { offsetX: 0, offsetY: 0, color: d.achieved ? K.wordGlow : 'rgba(0,0,0,0.95)', blur: blur * RENDER_SCALE, fill: true, stroke: false },
      });
      const g = t.context.createLinearGradient(0, px * 0.06, 0, px); // 字の余白の内側から（Phaser は余白だけずらしてから描く）
      K.word[d.achieved ? 'achieved' : 'unmet'].forEach((c, i) => g.addColorStop(i / 2, c));
      t.setFill(g).setOrigin(0.5, (WORD_PAD + px / 2) / t.height);
      this.fixed.add(t);
      this.words.push(t);
      x += w;
    }
  }

  /** 終わりの理由と「夜明け後 N 秒」の札 */
  private addReason(c: ResultColumn): void {
    const g = addResultShapes(this.reason);
    for (const r of c.reason) addResultText(this.reason, U.X, r.y, r.text, c.reasonPx, '#ffffff', { bold: true, maxW: U.COL });
    if (!c.when) return;
    box(g, c.when, 0x071220, 0.55, 0x9fb3c8, 0.7, 1.5);
    addResultText(this.reason, c.when.x + 10, c.when.y + 6, bare(this.d.head.when), U.WHEN_PX, K.strong, { blur: 0, maxW: c.when.w - 16 });
  }

  /** 達成の条件か金の杯・本文の頭・艦の行と帰投・帰投地点まで */
  private addBlock(c: ResultColumn, m: Measure): void {
    const d = this.d;
    if (d.trophy) {
      const y = c.trophyY;
      const w = m(d.trophy, U.TROPHY_PX) + 76;
      const g = addResultShapes(this.block);
      g.fillGradientStyle(0x543e12, 0x3c2c0e, 0x543e12, 0x3c2c0e, 0.86, 0.55, 0.86, 0.55).fillRect(U.X, y, w, U.TROPHY_H);
      g.lineStyle(1.5, 0xf7dd86, 0.8).strokeRect(U.X, y, w, U.TROPHY_H);
      this.cup = addTrophyImage(this.block.scene, U.X + 32, y + 24, 48, DEPTH.hud).setOrigin(23 / 48, 25 / 48);
      this.block.add(this.cup);
      addResultText(this.block, U.X + 62, y + 13, d.trophy, U.TROPHY_PX, K.gold);
    }
    for (const l of c.lines) {
      const look = FACT_LOOK[l.kind];
      if (l.icon) addResultIcon(this.block, l.kind === 'lead' ? d.leadIcon : FACT_ICON[l.kind], l.x - U.ICON_W - 1, l.y + 1, 21, 21, look.tint);
      addResultText(this.block, l.x, l.y, l.text, l.px, look.color, { maxW: U.X + U.COL + 60 - l.x });
    }
  }

  /** 艇の HP・乗員（1 人 1 つの影）・燃料・時間 */
  private addGauges(m: Measure): void {
    const q = this.d.gauge;
    const group = this.gauges;
    const g = addResultShapes(group);
    const y = U.GAUGE_Y;
    const [x0, x1, x2, x3] = (this.d.en ? U.GAUGE_DX_EN : U.GAUGE_DX).map((dx) => U.X + dx) as [number, number, number, number];
    const caption = (s: string, x: number): void => void addResultText(group, x, y, s, 16, K.soft);
    const value = (s: string, x: number, low: boolean): void => void addResultText(group, x, y + 18, s, 22, low ? K.warn : K.strong);
    const bar = (x: number, w: number, ratio: number, low: boolean): void => {
      g.fillStyle(0x9fb3c8, 0.24).fillRect(x, y + 45, w, 6);
      if (ratio > 0) g.fillStyle(low ? 0xff8a7a : 0x8fc8ff, 1).fillRect(x, y + 45, Math.max(2, w * Math.min(1, ratio)), 6);
    };
    const lowHp = q.hp <= RESULT_LOW.hp;
    const lowFuel = q.fuelPct <= RESULT_LOW.fuelPct;
    caption(q.hpLabel, x0);
    value(q.hpText, x0, lowHp);
    bar(x0, U.GAUGE_BAR[0], q.hp, lowHp);
    caption(q.crewLabel, x1);
    const cx = x1 + m(q.crewLabel, 16) + 8;
    addResultText(group, cx, y - 3, q.crewText, 20, q.crew <= q.crewTotal * RESULT_LOW.crew ? K.warn : K.strong);
    if (q.safe) addResultText(group, cx + m(q.crewText, 20) + 10, y, pick(RESULT_SAFE_JA, RESULT_SCREEN_EN.safe), 16, K.amber);
    const pitch = Math.min(17, U.GAUGE_BAR[1] / q.crewTotal);
    for (let i = 0; i < q.crewTotal; i++) {
      const fit = i < q.crew;
      addResultIcon(group, fit ? 'man' : 'manDown', x1 - 1 + i * pitch, y + 23, 16, 30, fit ? 0xdbe8f5 : 0xff8a7a, fit ? 1 : 0.8);
    }
    caption(q.fuelLabel, x2);
    value(q.fuelText, x2, lowFuel);
    bar(x2, U.GAUGE_BAR[2], q.fuelPct / 100, lowFuel);
    caption(pick(RESULT_TIME_JA, RESULT_SCREEN_EN.time), x3);
    value(q.secs, x3, false);
  }

  /** t（ms。∞ = 終わり）の姿にする */
  apply(t: number): void {
    const p = this.p;
    for (let i = 0; i < this.words.length; i++) {
      const w = this.words[i]!;
      const q = seg(t, p.word[i as 0 | 1], p.wordMs);
      w.setVisible(q > 0).setAlpha(easeOutCubic(q * 1.4));
      if (this.d.returned) w.setScale(1 + 0.28 * (1 - easeOutQuart(q)));
      else w.setY(this.wordY - 12 * (1 - easeSine(q)));
    }
    const line = easeOutCubic(seg(t, p.rule, 500));
    this.rule.setVisible(line > 0).setDisplaySize(Math.max(1, U.COL * line), RULE_H);
    showGroup(this.reason, seg(t, p.reason, 240), 18);
    showGroup(this.block, seg(t, p.block, 260), 18);
    if (this.cup) {
      const s = 48 * (0.4 + 0.6 * easeOutBack(seg(t, p.block + 80, 420)));
      this.cup.setDisplaySize(s, s);
    }
    showGroup(this.gauges, seg(t, p.gauges, 260));
  }

  /** 戦闘記録を開いている間は隠す（戻す時は apply(∞)） */
  hide(): void {
    for (const g of [this.fixed, this.reason, this.block, this.gauges]) g.setVisible(false);
  }

  /** 戻す: 判定の語の組は apply が触らないのでここで */
  show(): void {
    this.fixed.setVisible(true);
    this.apply(Infinity);
  }
}
