// 出撃準備の入りの動き（v0.13.5。1 回だけ・約 1 秒）: 作った物の束（段）を、決めた時に薄くから濃く・短く滑らせて置く。距離の棒と海図の輪は同じ時に同じ速さで伸びる。
// 時計はフレームの長さの足し算（tween を作らない＝ヘッドレスでも同じ）。作り終わるのが遅れた段は、できた時から始まる。update は位置と濃さを書くだけ（確保なし。§7）。
// still（装備の切り替えの作り直し）なら動かさずに置く。
import type Phaser from 'phaser';
import type { EntrySpec } from '../config/briefing-layout-config';

/** 動かせる物（字・絵・四角） */
export type EntryItem = Phaser.GameObjects.Text | Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;

interface Block {
  items: EntryItem[];
  x: number[];
  y: number[];
  a: number[];
  at: number;
  ms: number;
  dx: number;
  dy: number;
  done: boolean;
}
interface Motion {
  at: number;
  ms: number;
  step: (u: number) => void;
  done: boolean;
}
/** 1 フレームに進める上限 ms（重いフレームの後に飛ばない） */
const MAX_STEP_MS = 50;

export const easeOutCubic = (u: number): number => 1 - (1 - u) ** 3;
export const easeInOutCubic = (u: number): number => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);

export class BriefEntry {
  private t = 0;
  private readonly blocks: Block[] = [];
  private readonly motions: Motion[] = [];

  constructor(private readonly still: boolean) {}

  /** 物の束を段に入れる（今の位置と濃さが行き先） */
  add(spec: EntrySpec, items: EntryItem[]): void {
    if (this.still || items.length === 0) return;
    const [at, ms, dx, dy] = spec;
    const b: Block = { items, x: items.map((o) => o.x), y: items.map((o) => o.y), a: items.map((o) => o.alpha), at: Math.max(at, this.t), ms, dx, dy, done: false };
    this.blocks.push(b);
    this.place(b, 0);
  }

  /** 決めた時に 0 → 1 を渡す動き（緩みを掛けた値） */
  motion(at: number, ms: number, step: (u: number) => void): void {
    if (this.still) {
      step(1);
      return;
    }
    this.motions.push({ at: Math.max(at, this.t), ms, step, done: false });
    step(0);
  }

  update(dtMs: number): void {
    this.t += Math.min(dtMs, MAX_STEP_MS);
    for (const b of this.blocks) {
      if (b.done || this.t < b.at) continue;
      const u = Math.min(1, (this.t - b.at) / b.ms);
      this.place(b, easeOutCubic(u));
      b.done = u >= 1;
    }
    for (const m of this.motions) {
      if (m.done || this.t < m.at) continue;
      const u = Math.min(1, (this.t - m.at) / m.ms);
      m.step(u);
      m.done = u >= 1;
    }
  }

  /** 全部を行き先へ（選んだ時に濃さを変える前・画面写し） */
  finish(): void {
    this.t = Math.max(this.t, 1e6);
    for (const b of this.blocks) {
      if (!b.done) this.place(b, 1);
      b.done = true;
    }
    for (const m of this.motions) {
      if (!m.done) m.step(1);
      m.done = true;
    }
  }

  private place(b: Block, u: number): void {
    for (let i = 0; i < b.items.length; i++) {
      const o = b.items[i]!;
      // 動く向きだけ書く（距離の棒の端は motion が x を書く）
      if (b.dx !== 0) o.x = b.x[i]! + b.dx * (1 - u);
      if (b.dy !== 0) o.y = b.y[i]! + b.dy * (1 - u);
      o.setAlpha(b.a[i]! * u);
    }
  }
}
