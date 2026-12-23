// 出撃準備の字（v0.13.5）: 置き方（ui/briefing-layout）の行の箱の上端 y・字の大きさ px・行の高さから、字の基線を合わせて置く（端末の字の高さに依らず絵と印がそろう）。
// 折り返しは '\n' だけ（Phaser の wordWrap は使わない）。作るのは入りの 1 回だけで、余白・影・行の間を先に決めてから字を 1 回だけ描く（§7）。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE } from '../config/game-config';
import { hudTextStyle } from '../config/ui-config';
import type { Fit } from './briefing-wrap';

/** 影のにじみが切れない余白 */
const PAD = { left: 6, right: 6, top: 4, bottom: 8 } as const;
/** 行の箱の上端から基線まで（字の大きさの倍） */
const BASELINE = 0.94;
/** 行の箱の中の字の高さ（字の大きさの倍） */
const FACE = 1.17;

/** 端末の画素の境に合わせた論理 px */
const snap = (v: number): number => Math.round(v * RENDER_SCALE) / RENDER_SCALE;

export interface BriefTextOpts {
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  alpha?: number;
  /** 影なし（濃い地の上・ビルド番号） */
  flat?: boolean;
  /** 物の名（ヘッドレスの道具が読む） */
  name?: string;
  /** 行の高さ（2 行以上） */
  lh?: number;
}

/** 字を 1 つ置く。x は字の左端（align で中央・右端）、y は 1 行目の箱の上端。物の位置は基線（倍率を掛けても基線と x が動かない） */
export function briefText(scene: Phaser.Scene, text: string, x: number, y: number, px: number, color: string, o: BriefTextOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y + px * BASELINE, '', {
    ...hudTextStyle(px, color),
    ...(o.bold ? { fontStyle: 'bold' } : {}),
    ...(o.flat ? {} : { shadow: { offsetX: 0, offsetY: 2 * RENDER_SCALE, blur: 5 * RENDER_SCALE, color: 'rgba(0,0,0,0.85)', stroke: false, fill: true } }),
  });
  Object.assign(t.padding, PAD);
  const m = t.style.getTextMetrics();
  if (o.lh !== undefined) t.lineSpacing = o.lh - m.fontSize;
  if (o.align) t.style.align = o.align;
  t.setText(text).setDepth(DEPTH.hud).setAlpha(o.alpha ?? 1);
  const inner = t.width - PAD.left - PAD.right;
  const ax = PAD.left + (o.align === 'center' ? inner / 2 : o.align === 'right' ? inner : 0);
  const ay = PAD.top + Math.round(m.ascent);
  t.setOrigin(ax / t.width, ay / t.height).setPosition(snap(t.x - ax) + ax, snap(t.y - ay) + ay); // 左上を画素に合わせる（字がにじまない）
  if (o.name) t.setName(o.name);
  return t;
}

/** 折った行の束を 1 つの字で置く（y は束の上端） */
export function briefLines(scene: Phaser.Scene, lines: readonly string[], x: number, y: number, px: number, lh: number, color: string, o: BriefTextOpts = {}): Phaser.GameObjects.Text {
  return briefText(scene, lines.join('\n'), x, y + (lh - px * FACE) / 2, px, color, { ...o, lh });
}

/** 1 行目だけ右へずれた束（見出しが行の頭にある段）: 1 行目と残りの 2 つの字 */
export function briefFit(scene: Phaser.Scene, f: Fit, x: number, y: number, indent: number, color: string, o: BriefTextOpts = {}): void {
  if (f.lines.length === 0) return;
  if (indent === 0) {
    briefLines(scene, f.lines, x, y, f.px, f.lh, color, o);
    return;
  }
  briefLines(scene, f.lines.slice(0, 1), x + indent, y, f.px, f.lh, color, o);
  if (f.lines.length > 1) briefLines(scene, f.lines.slice(1), x, y + f.lh, f.px, f.lh, color, o);
}

/** 0xrrggbb → '#rrggbb' */
export function cssColor(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** 左揃えの字の右端の x（余白を除く） */
export function textRight(t: Phaser.GameObjects.Text): number {
  return t.x + t.width - PAD.left - PAD.right;
}
