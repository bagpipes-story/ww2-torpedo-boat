// 殴り込みの夜の終わりの数の帯の絵（v0.13.20）: 升の右上の印（旗艦と護衛の赤い艦影・魚雷・味方の青い艇。沈めた旗艦には左上の札や撃沈の印と同じ金の線）と、下の帯（1 本・1 隻ごとの目盛り）。
// HUD の 1 枚の絵（assets/hud-atlas）から 1 回の描画で積む。帯は組（Container）と一緒に現れる＝濃さと高さをその組から読む。§7: 描く間に確保しない。
import { SIL_OF } from '../assets/hud-silhouettes';
import { RAID_END_INK as INK, RAID_END_TICK as T, RAID_END_UI as U } from '../config/raid-end-config';
import { INK_BLUE, INK_GOLD, INK_RED } from '../config/hud-ink-config';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { RaidEndDoc } from './raid-end-doc';
import { raidEndPitch, type RaidEndStrip } from './raid-end-layout';

export interface RaidEndMarksIn {
  readonly doc: RaidEndDoc;
  readonly lay: RaidEndStrip;
  /** 旗艦の艦種（core/hud-telemetry の TARGET_*）と、沈めたか */
  readonly flag: number;
  readonly sunk: boolean;
  /** 一緒に現れる組 */
  readonly with: { readonly alpha: number; readonly y: number };
}

export class RaidEndMarks implements HudDrawable {
  constructor(private readonly o: RaidEndMarksIn) {}

  draw(p: HudPen): void {
    const { doc, lay, with: g } = this.o;
    if (g.alpha <= 0) return;
    p.alpha = g.alpha;
    const y = U.STRIP_Y + g.y;
    const right = (i: number): number => lay.cells[i]!.x + lay.cells[i]!.w - U.PAD;
    const iy = y + U.LABEL_DY + 11;
    const flag = p.frameOf(SIL_OF[this.o.flag] ?? 'silBB');
    p.img(flag, right(0) - 31, iy, INK_RED, this.o.sunk ? 0.55 : 0.95, 0.74);
    if (this.o.sunk) p.img(p.frameOf('strike'), right(0) - 31, iy, INK_GOLD, 1, 0.74);
    p.img(p.frameOf('silDD'), right(1) - 25, iy, INK_RED, 0.8, 0.6);
    p.img(p.frameOf('torpedo'), right(2) - 14, iy, 0xffffff, 0.9, 0.34);
    p.img(p.frameOf('boat'), right(3) - 15, iy, INK_BLUE, 0.9, 0.72, 90);
    doc.tiles.forEach((q, i) => {
      const c = lay.cells[i]!;
      const n = Number(q.value);
      if (i === 2) this.share(p, c.x + U.PAD, y + U.BAR_DY, c.w - 2 * U.PAD, n, lastNumber(q.extra), lastNumber(q.note));
      else this.ticks(p, c.x + U.PAD, y + U.BAR_DY, c.w - 2 * U.PAD, n, Number(q.of), i === 3 ? INK.lost : INK.done, i === 3 ? INK.own : INK.back);
    });
  }

  /** n/of の目盛り（多すぎれば 1 本の帯） */
  private ticks(p: HudPen, x: number, y: number, w: number, n: number, of: number, done: number, rest: number): void {
    const step = raidEndPitch(w, of);
    if (step === 0) {
      p.bar(x, y, w, U.BAR_H, rest, 0.95);
      p.bar(x, y, w * Math.min(1, n / Math.max(1, of)), U.BAR_H, done);
      return;
    }
    for (let i = 0; i < of; i++) p.bar(x + i * step, y, step - T.gap, U.BAR_H, i < n ? done : rest, i < n ? 1 : 0.95);
  }

  /** 撃った魚雷の内訳: 命中（金）・銃撃で爆発（赤茶）・ほか */
  private share(p: HudPen, x: number, y: number, w: number, hits: number, shot: number, fired: number): void {
    p.bar(x, y, w, U.BAR_H, INK.back, 0.95);
    if (fired <= 0) return;
    const a = (w * Math.min(hits, fired)) / fired;
    p.bar(x, y, a, U.BAR_H, INK.done);
    p.bar(x + a, y, Math.min(w - a, (w * shot) / fired), U.BAR_H, INK.shot);
  }
}
/** 行の終わりの数（「撃った魚雷 86 本」→ 86。無ければ 0） */
export const lastNumber = (s: string): number => Number(/(\d+)\D*$/.exec(s)?.[1] ?? 0);
