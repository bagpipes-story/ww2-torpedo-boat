// いつもの海の面の描き方: systems/sea-fx の TileSprite（位置・色・濃さの持ち主のまま）の代わりに、画面の内を世界に固定した升の格子で貼る。升の角ごとに模様を少し曲げ、濃さを変える（systems/sea-phase）
// ＝1,024 m の模様の繰り返しが、引いた画面で並んで見えない。Canvas のレンダラーでは使わない（TileSprite のまま）。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { SEA_MOOD, SEA_SURFACE_STEP_M } from '../config/sea-art-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { dressImage, glTextureOf, packTint } from './quad-pen';
import { seaMood, seaU, seaV } from './sea-phase';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** TileSprite が自分で持つ模様の写し（1,024 px 角の canvas と GPU の絵 約 4 MB）を手放す: 絵は格子が描くので使わない */
function dropFill(tile: Phaser.GameObjects.TileSprite): void {
  const own = tile as unknown as { renderer: { deleteTexture(t: unknown): void }; fillPattern: unknown; fillCanvas: { width: number; height: number } | null };
  if (own.fillPattern) own.renderer.deleteTexture(own.fillPattern);
  own.fillPattern = null;
  if (own.fillCanvas) own.fillCanvas.width = own.fillCanvas.height = 1;
}

/** 海の TileSprite の絵を格子の描き方に差し替える（世界の外の海は今までどおり無地） */
export function dressSea(scene: Phaser.Scene, tile: Phaser.GameObjects.TileSprite, bounds: { readonly width: number; readonly height: number }): Phaser.GameObjects.TileSprite {
  const tex = glTextureOf(scene, TEXTURE_KEYS.seaTile);
  if (tex === null) return tile;
  const cam = scene.cameras.main;
  const G = SEA_SURFACE_STEP_M;
  dropFill(tile);
  dressImage(scene, tile as unknown as Phaser.GameObjects.Image, (pen, src) => {
    const v = cam.worldView;
    const x0 = Math.floor(clamp(v.x, 0, bounds.width) / G);
    const x1 = Math.ceil(clamp(v.right, 0, bounds.width) / G);
    const y0 = Math.floor(clamp(v.y, 0, bounds.height) / G);
    const y1 = Math.ceil(clamp(v.bottom, 0, bounds.height) / G);
    const rgb = src.tintTopLeft;
    const a = src.alpha;
    pen.use(tex);
    for (let i = x0; i < x1; i++) {
      const xa = i * G;
      const xb = Math.min(bounds.width, xa + G);
      pen.cut();
      for (let j = y0; j <= y1; j++) {
        const y = Math.min(bounds.height, j * G);
        pen.row(xa, y, seaU(xa, y), seaV(xa, y), packTint(rgb, a * (1 + SEA_MOOD * seaMood(xa, y))), xb, y, seaU(xb, y), seaV(xb, y), packTint(rgb, a * (1 + SEA_MOOD * seaMood(xb, y))));
      }
    }
  });
  return tile;
}
