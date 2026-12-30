// 「全景」の船と機の印と、追加パックの錠の印の絵（v0.13.18。見せ方の定数は config/view-config・control-toggle-config）。初めて使う時に 1 回だけ描く。
// 印は白い形に暗い縁: tint は掛け算なので、色を付けても縁は暗いまま＝明るい陸や照らされた海の上でも読める。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';

export const VIEW_SHIP_TEX = 'tex-view-ship';
export const VIEW_PLANE_TEX = 'tex-view-plane';
/** 印の絵の長さ（形そのもの。まわりの縁は含まない）px と、絵の枠の 1 辺 px（論理） */
export const VIEW_TEX_LEN = 32;
const BOX = 40;

/** 艦首が上の船の形（中心が原点・長さ 1） */
const HULL: readonly (readonly [number, number])[] = [[0, -0.5], [0.13, -0.26], [0.17, 0], [0.16, 0.34], [0.1, 0.5], [-0.1, 0.5], [-0.16, 0.34], [-0.17, 0], [-0.13, -0.26]];
/** 機首が上の機の形 */
const PLANE: readonly (readonly [number, number])[] = [
  [0, -0.5], [0.08, -0.3], [0.08, -0.14], [0.52, 0.02], [0.52, 0.16], [0.08, 0.1], [0.06, 0.3], [0.2, 0.4], [0.2, 0.5], [-0.2, 0.5], [-0.2, 0.4], [-0.06, 0.3], [-0.08, 0.1], [-0.52, 0.16], [-0.52, 0.02], [-0.08, -0.14], [-0.08, -0.3],
];

function shape(scene: Phaser.Scene, key: string, pts: readonly (readonly [number, number])[]): void {
  if (scene.textures.exists(key)) return;
  const k = RENDER_SCALE;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const at = pts.map(([x, y]) => ({ x: (BOX / 2 + x * VIEW_TEX_LEN) * k, y: (BOX / 2 + y * VIEW_TEX_LEN) * k }));
  g.lineStyle(5 * k, 0x04080f, 0.85).strokePoints(at, true, true);
  g.fillStyle(0xffffff, 1).fillPoints(at, true, true);
  g.generateTexture(key, Math.ceil(BOX * k), Math.ceil(BOX * k));
  g.destroy();
}
export function ensureViewTextures(scene: Phaser.Scene): void {
  shape(scene, VIEW_SHIP_TEX, HULL);
  shape(scene, VIEW_PLANE_TEX, PLANE);
}

