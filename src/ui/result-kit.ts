// Result の部品（v0.13.6）: 影つきの字・字の幅の測り・小さい絵・四角・現れ方の書き込み。どれも作る時に 1 回で、現れる間に毎フレーム書くのは α・位置・倍率だけ（§7）。
import Phaser from 'phaser';
import { ensureResultIcons } from '../assets/result-icons';
import type { FigureKind, IconKind } from '../config/result-layout-config';
import { DEPTH, RENDER_SCALE } from '../config/game-config';
import { HUD_FONT, hudTextStyle } from '../config/ui-config';
import { easeOutCubic } from '../core/result-reveal';
import type { Measure } from './result-wrap';

export type ResultGroup = Phaser.GameObjects.Container;

/** 一緒に現れて一緒に隠れる物の組 */
export function addResultGroup(scene: Phaser.Scene): ResultGroup {
  return scene.add.container(0, 0).setDepth(DEPTH.hud);
}

export interface ResultTextLook {
  bold?: boolean;
  a?: number;
  /** x を右端にする */
  right?: boolean;
  /** 影のにじみ px（0 = 影なし。既定 5）と色 */
  blur?: number;
  glow?: string;
  /** これより広ければ作る時に 1 回だけ縮める */
  maxW?: number;
  /** 行の送り px（2 行以上の字） */
  lineH?: number;
}

/** 影つきの字（x, y は字の左上か右上。影が枠で切れないよう余白を取ってずらす）。影は context の倍率が効かないので RENDER_SCALE を掛ける */
export function addResultText(group: ResultGroup, x: number, y: number, text: string, px: number, color: string, o: ResultTextLook = {}): Phaser.GameObjects.Text {
  const blur = o.blur ?? 5;
  const pad = blur > 0 ? Math.ceil(blur * 1.2) + 1 : 0;
  const style: Phaser.Types.GameObjects.Text.TextStyle = { ...hudTextStyle(px, color) };
  if (o.bold) style.fontStyle = 'bold';
  if (pad > 0) {
    style.padding = { x: pad, y: pad };
    style.shadow = { offsetX: 0, offsetY: o.glow === undefined ? 2 * RENDER_SCALE : 0, color: o.glow ?? 'rgba(0,0,0,0.85)', blur: blur * RENDER_SCALE, fill: true, stroke: false };
  }
  const t = new Phaser.GameObjects.Text(group.scene, 0, 0, '', style); // 余白と行の送りを決めてから字を入れる（字を描くのは 1 回だけ）
  if (o.lineH !== undefined) t.setLineSpacing(o.lineH - t.style.getTextMetrics().fontSize);
  t.setText(text);
  const w = t.width - 2 * pad;
  const k = o.maxW !== undefined && w > o.maxW ? o.maxW / w : 1;
  t.setOrigin(o.right ? 1 : 0, 0).setPosition(x + (o.right ? pad : -pad) * k, y - pad * k).setAlpha(o.a ?? 1);
  if (k !== 1) t.setScale(k);
  group.add(t);
  return t;
}

/** 字の幅（画面の字と同じ字体で測る。画面に出さない Text の context を使い回す） */
export function resultMeasure(scene: Phaser.Scene): { m: Measure; destroy: () => void } {
  const t = new Phaser.GameObjects.Text(scene, 0, 0, '', hudTextStyle(16));
  const ctx = t.context;
  return {
    m: (text, px, bold = false) => {
      ctx.font = `${bold ? 'bold ' : ''}${px}px ${HUD_FONT}`;
      return ctx.measureText(text).width;
    },
    destroy: () => t.destroy(),
  };
}

/** 小さい絵（左上 x, y・w × h。色と濃さは tint と α） */
export function addResultIcon(group: ResultGroup, kind: IconKind | FigureKind, x: number, y: number, w: number, h: number, tint: number, a = 1): Phaser.GameObjects.Image {
  const im = new Phaser.GameObjects.Image(group.scene, x, y, ensureResultIcons(group.scene), kind).setOrigin(0, 0).setTint(tint).setAlpha(a);
  im.setDisplaySize(w, h);
  group.add(im);
  return im;
}

/** 動かない四角と線（組ごとに 1 つの Graphics） */
export function addResultShapes(group: ResultGroup): Phaser.GameObjects.Graphics {
  const g = new Phaser.GameObjects.Graphics(group.scene);
  group.add(g);
  return g;
}

/** 塗りと枠の四角 */
export function box(g: Phaser.GameObjects.Graphics, b: { x: number; y: number; w: number; h: number }, fill: number, fillA: number, stroke: number, strokeA: number, lw = 2): void {
  g.fillStyle(fill, fillA).fillRect(b.x, b.y, b.w, b.h);
  g.lineStyle(lw, stroke, strokeA).strokeRect(b.x, b.y, b.w, b.h);
}

/** 組を q（0〜1）だけ現す: 濃さと、右 dx px から滑り込む位置 */
export function showGroup(group: ResultGroup, q: number, dx = 0): void {
  group.setVisible(q > 0).setAlpha(q);
  if (dx !== 0) group.setX(dx * (1 - easeOutCubic(q)));
}

