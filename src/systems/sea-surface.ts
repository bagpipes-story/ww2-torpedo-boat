// いつもの海の面の描き方: systems/sea-fx の TileSprite（位置・色・濃さの持ち主のまま）の代わりに、画面の内を世界に固定した升の格子で 1 回だけ塗る（systems/sea-pipeline）。空の光の照り返し（月の道・朝の光）と、陸の無い海では光の溜まり（systems/sea-pool-sheet）も、同じ 1 回の塗りの中。
// Canvas のレンダラーと、自前の描画を作れない端末では使わない（TileSprite のまま）。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { poolsWithSea } from './sea-light';
import { dressSeaImage, seaTextures } from './sea-pen';
import { SeaPlane } from './sea-plane';

/** TileSprite が自分で持つ模様の写し（1,024 px 角の canvas と GPU の絵 約 4 MB）を手放す: 絵は格子が描くので使わない */
function dropFill(tile: Phaser.GameObjects.TileSprite): void {
  const own = tile as unknown as { renderer: { deleteTexture(t: unknown): void }; fillPattern: unknown; fillCanvas: { width: number; height: number } | null };
  if (own.fillPattern) own.renderer.deleteTexture(own.fillPattern);
  own.fillPattern = null;
  if (own.fillCanvas) own.fillCanvas.width = own.fillCanvas.height = 1;
}

/** 海の TileSprite の絵を格子の描き方に差し替える（灯りは世界の縁の外では光だけ＝systems/sea-pool-sheet）。差し替えたら真 */
export function dressSea(scene: Phaser.Scene, tile: Phaser.GameObjects.TileSprite, bounds: { readonly width: number; readonly height: number }): boolean {
  const tex = seaTextures(scene);
  if (tex === null) return false;
  const plane = new SeaPlane(bounds.width, bounds.height);
  dropFill(tile);
  dressSeaImage(tile, tex, 'sea', (pen, src) => {
    const pools = poolsWithSea(scene, pen);
    plane.draw(pen, pools, src.tintTopLeft, src.alpha);
    if (pools === null) return;
    pen.lit(src.tintTopLeft, src.alpha);
    pools.draw(pen, true);
  });
  return true;
}
