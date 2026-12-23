// Result の得点の帯とご褒美の帯（v0.13.6）: 項の升が 1 つずつ出て、合計がその升の分だけ増える（数え上げは作り物でなく、升の和＝合計。tests/result-doc）。
// 右端の合計は「もう一度」の真上。ストアの点は合計の下。合計の setText は 0 でない升の数だけ（多くて 6 回）。
import Phaser from 'phaser';
import { addTrophyImage } from '../assets/trophy-art';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { RESULT_COL as K, RESULT_UI as U } from '../config/result-layout-config';
import { easeOutQuart, revealSum, seg, type RevealPlan } from '../core/result-reveal';
import { bare } from './result-doc';
import { addResultGroup, addResultShapes, addResultText, box, showGroup, type ResultGroup } from './result-kit';
import { resultStoreLines, resultStrip } from './result-layout';
import type { ResultDoc } from './result-view-data';
import type { Measure } from './result-wrap';

interface Cell { value: Phaser.GameObjects.Text; note: Phaser.GameObjects.Text | null; valueA: number; zero: boolean }

export class ResultStrip {
  private readonly group: ResultGroup;
  private readonly reward: ResultGroup | null = null;
  private readonly cells: Cell[] = [];
  private readonly values: readonly number[];
  private readonly total: Phaser.GameObjects.Text;
  private readonly storeTexts: Phaser.GameObjects.Text[];
  private readonly totalA: number;
  /** 合計の字の影の余白（右端をそろえる） */
  private readonly totalPad: number;
  /** 今出ている合計（変わった時だけ setText） */
  private shown = 0;

  constructor(scene: Phaser.Scene, private readonly d: ResultDoc, private readonly p: RevealPlan, m: Measure) {
    this.values = d.points.map((q) => q.value);
    this.group = addResultGroup(scene);
    const lay = resultStrip(GAME_WIDTH, d.points, m);
    const y = U.STRIP_Y;
    const g = addResultShapes(this.group);
    box(g, { x: U.M, y, w: GAME_WIDTH - 2 * U.M, h: U.STRIP_H }, K.glass, K.glassA, K.stroke, K.strokeA);
    const tint = d.achieved ? 0xf2b04c : 0x8fc8ff;
    const [a0, a1] = d.achieved ? [0.1, 0.36] : [0.05, 0.16];
    g.fillGradientStyle(tint, tint, tint, tint, a0, a1, a0, a1).fillRect(lay.total.x, y + 1, lay.total.w - 1, U.STRIP_H - 2);
    d.points.forEach((q, i) => {
      const c = lay.cells[i]!;
      const x = c.x + 16;
      const maxW = c.w - 22;
      const zero = q.value === 0;
      if (i > 0) g.fillStyle(0x8fc8ff, 0.2).fillRect(c.x, y + 16, 1.5, U.STRIP_H - 32);
      addResultText(this.group, x, y + 13, q.label, 18, zero ? K.soft : '#cfe0f0', { a: zero ? 0.7 : 1, maxW });
      const value = addResultText(this.group, x, y + 38, String(q.value), 36, zero ? K.soft : '#ffffff', { bold: !zero });
      const note = q.note ? addResultText(this.group, x, y + 82, bare(q.note), 16, K.amber, { maxW }) : null;
      // 字の左の中ほどを軸に大きさを変える
      const pad = y + 38 - value.y;
      value.setOrigin(pad / value.width, (pad + 18) / value.height).setPosition(x, y + 56);
      this.cells.push({ value, note, valueA: zero ? 0.45 : 1, zero });
    });
    const store = resultStoreLines(d.store, m);
    const dy = store.lines.length > 0 ? 0 : 13;
    const right = lay.total.x + lay.total.w;
    const numX = right - Math.min(18, store.inset + 2); // ストアの行が幅いっぱいの夜は合計も同じだけ右へ（右端をそろえる）
    const nil = d.total === 0; // 0 点の夜は大きな 0 を出さない
    addResultText(this.group, lay.total.x + 18, y + 13 + dy * 1.6, d.scoreLabel, 18, d.achieved ? K.amber : K.soft);
    this.total = addResultText(this.group, numX, y + 8 + dy + (nil && store.lines.length < 2 ? 14 : 0), '0', nil ? Math.min(46, store.totalPx) : store.totalPx, nil ? K.soft : d.achieved ? '#ffe2ae' : K.strong, {
      bold: true, right: true, blur: d.achieved ? 16 : 6, ...(d.achieved ? { glow: 'rgba(255,160,70,0.5)' } : {}),
    });
    const pad = this.total.x - numX;
    this.total.setOrigin(1 - pad / this.total.width, pad / this.total.height).setPosition(numX, this.total.y + pad);
    this.totalPad = pad;
    this.totalA = nil ? 0.7 : 1;
    this.storeTexts = store.lines.map((l, i) => addResultText(this.group, right - store.inset, y + store.y + i * 19.5, l, store.px, d.achieved ? '#ffd79a' : '#cfe0f0', { right: true, maxW: lay.total.w - 8 }));
    if (d.reward) this.reward = this.addReward(scene, m);
  }

  /** ご褒美（渡した出撃だけ）: 右上の金の帯 */
  private addReward(scene: Phaser.Scene, m: Measure): ResultGroup {
    const group = addResultGroup(scene);
    const w = m(this.d.reward, U.REWARD_PX) + 88;
    const x = GAME_WIDTH - U.M - w;
    const g = addResultShapes(group);
    g.fillGradientStyle(0x402e0e, 0x705016, 0x402e0e, 0x705016, 0.94).fillRect(x, U.REWARD_Y, w, U.REWARD_H);
    g.lineStyle(2, 0xf7dd86, 0.95).strokeRect(x, U.REWARD_Y, w, U.REWARD_H);
    group.add(addTrophyImage(scene, x + 14, U.REWARD_Y + 3, U.TROPHY_CUP, DEPTH.hud));
    addResultText(group, x + 70, U.REWARD_Y + 13, this.d.reward, U.REWARD_PX, '#ffe9a8');
    return group;
  }

  /** t（ms。∞ = 終わり）の姿にする */
  apply(t: number): void {
    const p = this.p;
    showGroup(this.group, seg(t, p.strip, 240));
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i]!;
      const k = seg(t, p.cells[i]!, 200);
      c.value.setVisible(k > 0).setAlpha(Math.min(1, k * 1.6) * c.valueA);
      if (!c.zero) c.value.setScale(1 + 0.35 * (1 - easeOutQuart(k)));
      c.note?.setVisible(k > 0).setAlpha(k);
    }
    const sum = t >= p.total ? this.d.total : revealSum(p, this.values, t);
    if (sum !== this.shown) {
      this.shown = sum;
      this.total.setText(String(sum));
      this.total.setOrigin(1 - this.totalPad / this.total.width, this.total.originY); // 右端をそろえたまま
    }
    const bump = seg(t, p.total, 240);
    this.total.setVisible(t >= p.cells[0]!).setAlpha(this.totalA).setScale(1 + 0.1 * (bump > 0 && bump < 1 ? Math.sin(Math.PI * bump) : 0));
    const store = seg(t, p.store, 220);
    for (const s of this.storeTexts) s.setAlpha(store);
    if (this.reward) showGroup(this.reward, seg(t, p.reward, 320), 40);
  }

  hide(): void {
    this.group.setVisible(false);
    this.reward?.setVisible(false);
  }
}

