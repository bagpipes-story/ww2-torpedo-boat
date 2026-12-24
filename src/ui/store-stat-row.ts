// ストアの説明の列の効きの数（v0.13.7）: 名・前の値・矢印・後の値（大きい字）・単位と、下の細い帯（灰 = 変わらない分・明るい = 増えた分・斜線 = 消えた分）。3 升まで。
// 幅に収まるまで値と単位を一緒に縮める（ui/store-info-layout）。字と帯を描き直すのは品を選んだ時だけ。
import type Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { STAGE_BLUE, STAGE_COL, STAGE_STAT as S } from '../config/store-stage-config';
import type { StoreStat } from './store-gains';
import { layoutStats, statGauge, statText } from './store-info-layout';
import { StoreLabel } from './store-label';

const MAX = 3;
const ARROW = '→';
const hex = (c: string): number => parseInt(c.slice(1), 16);

interface Cell {
  readonly label: StoreLabel;
  readonly from: StoreLabel;
  readonly arrow: StoreLabel;
  /** 後の値（大きい字は画面の幅で 2 つの大きさ） */
  readonly to: StoreLabel;
  readonly unit: StoreLabel;
}

export class StoreStatRow {
  private readonly cells: Cell[] = [];
  private readonly bars: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly x: number, private readonly y: number, private readonly w: number, toPx: number = S.toPx) {
    const base = y + S.baseDy;
    for (let i = 0; i < MAX; i++) {
      this.cells.push({
        label: new StoreLabel(scene, x, y, S.labelPx, STAGE_COL.soft),
        from: new StoreLabel(scene, x, base - S.smallUp, S.fromPx, STAGE_COL.soft, { v: 'bottom' }),
        arrow: new StoreLabel(scene, x, base - S.smallUp, S.arrowPx, STAGE_COL.gain, { v: 'bottom' }),
        to: new StoreLabel(scene, x, base, toPx, STAGE_COL.gain, { bold: true, v: 'bottom', blur: 7 }),
        unit: new StoreLabel(scene, x, base - S.smallUp, S.unitPx, STAGE_COL.soft, { v: 'bottom' }),
      });
    }
    this.bars = scene.add.graphics().setDepth(DEPTH.hud + 1);
  }

  /** 効きの数を替える。accent は良くなる値の色（まだ = 琥珀・装着中 = 青）。下端の y を返す */
  show(stats: readonly StoreStat[], accent: string): number {
    const list = stats.slice(0, MAX);
    const widths = list.map((s, i) => {
      const c = this.cells[i]!;
      const from = s.from === null ? '' : statText(s.from, s);
      return {
        label: c.label.set(s.label), from: c.from.set(from), arrow: c.arrow.set(from === '' ? '' : ARROW, Infinity, 0, s.loss ? STAGE_COL.dim : accent),
        to: c.to.set(statText(s.to, s), Infinity, 0, s.loss ? STAGE_COL.worse : accent), unit: c.unit.set(s.unit),
      };
    });
    const at = layoutStats(widths, this.x, this.w);
    this.bars.clear();
    this.cells.forEach((c, i) => {
      const s = list[i];
      for (const t of [c.label, c.from, c.arrow, c.to, c.unit]) t.show(s !== undefined);
      if (!s) return;
      const p = at.cells[i]!;
      const color = s.loss ? STAGE_COL.worse : accent;
      c.from.scale(at.k);
      c.to.scale(at.k);
      c.arrow.scale(at.ka);
      c.unit.scale(at.ku);
      c.label.move(p.x);
      c.from.move(p.x);
      c.arrow.move(p.arrowX);
      c.to.move(p.toX);
      c.unit.move(p.unitX);
      this.gauge(s, p.x, p.w, hex(color));
    });
    return this.y + S.h;
  }

  private gauge(s: StoreStat, x: number, w: number, color: number): void {
    const q = statGauge(s, w);
    if (!q) return;
    const g = this.bars;
    const y = this.y + S.barDy;
    g.fillStyle(STAGE_BLUE, 0.16).fillRect(x, y, w, S.barH);
    g.fillStyle(q.gone > 0 ? (s.loss ? 0x8c9db0 : color) : 0x6d8196, 1).fillRect(x, y, q.keep, S.barH);
    if (q.gain > 0) g.fillStyle(color, 1).fillRect(x + q.keep, y, q.gain, S.barH);
    if (q.gone <= 0) return;
    g.lineStyle(1.4, 0x9fb3c8, 0.6);
    for (let i = x + q.keep + 1; i + S.barH <= x + w; i += 5) g.lineBetween(i, y + S.barH, i + S.barH, y);
  }

  destroy(): void {
    for (const c of this.cells) for (const t of [c.label, c.from, c.arrow, c.to, c.unit]) t.destroy();
    this.cells.length = 0;
    this.bars.destroy();
  }
}
