// v0.7.0 S3b（アートと音①：コードで描く絵。spec-v0700 §5.2・§5.3・D2）: 演出の絵を Boot で 1 回だけ Canvas の 2D に描いてテクスチャにする（CLAUDE.md §7。毎フレームは描かない。
// 鍵が既にあれば描かない＝sea-art の paintCanvas）。色は付けず白で描き、表示側の tint で色を付ける。
// - tex-muzzle-flash: 爆発の輪と同じ寸法（art-dims の discTexSize(40, k, 8)＝96×96 at k 1.09）＝砲口炎 7 か所の今の scale 定数で同じ世界の大きさ。光芒の無い柔らかい丸（火の玉と炎は assets/fire-*）。
// - tex-oil-slick（S4）: 沈没の油の輪＝暗い不揃いな油膜＋縁の鈍い光＋中の泡（色を焼く・tint しない。slick-shape）。爆発の輪と同じ寸法。
// - tex-spark・tex-shockwave（IP1b。U3「もっと派手な演出」）: 火花の筋と丸い水滴（32×12 の frame 2 枚）・水面の衝撃波の白い輪（128×128）。画素の式は assets/blast-shape。k に依らない固定の px。
// 水柱（tex-splash）・航跡（tex-wake-*）・火球（tex-fireball）・炎（tex-flame）の絵は v0.13.16 でやめた（こま送りの水柱と通った道の帯＝assets/water-*、火の束＝assets/fire-atlas）。
import type Phaser from 'phaser';
import { EXPLOSION_RING_RADIUS_UNITS, discTexSize } from './art-dims';
import { shockwavePixels, sparkPixels } from './blast-shape';
import { paintCanvas } from './sea-art';
import { slickPixels } from './slick-shape';
import { ART_SEED_FX } from '../config/fx-art-config';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { SHOCK_TEX_PX, SHOCK_TEX_RING_PX, SHOCK_TEX_WIDTH_PX, SPARK_TEX_H, SPARK_TEX_W } from '../config/blast-art-config';

function white(a: number): string {
  return `rgba(255,255,255,${a})`;
}

/** 放射のグラデーション（中心 → 半径 R の stops） */
function radial(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, stops: readonly (readonly [number, number])[]): void {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  for (const [t, a] of stops) g.addColorStop(t, white(a));
  ctx.fillStyle = g;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
}

/** 画素の式（slick-shape・blast-shape）で描いた 1 枚 */
function paintPixels(scene: Phaser.Scene, key: string, d: number, px: Uint8ClampedArray): void {
  paintCanvas(scene, key, d, d, (ctx) => {
    const img = ctx.createImageData(d, d);
    img.data.set(px);
    ctx.putImageData(img, 0, 0);
  });
}

/**
 * 砲口の芯の光（v0.13.16 から光芒の無い柔らかい丸。ユーザーの言葉「照明弾の星がストロボ的な白色すぎて少し眩しく感じます」）: 向きのある火の玉・煙・海を照らす光は systems/fire-kit が
 * 同じ瞬間に出すので、ここは砲口のすぐ近くの淡い光だけ（色は表示側の tint）
 */
function paintMuzzleFlash(scene: Phaser.Scene, d: number, R: number): void {
  paintCanvas(scene, TEXTURE_KEYS.muzzleFlash, d, d, (ctx) => radial(ctx, d / 2, d / 2, R * 0.8, [[0, 0.5], [0.25, 0.34], [0.55, 0.12], [1, 0]]));
}

/** Boot で 1 回: 砲口の光・油の輪（S4）（爆発の輪と同じ寸法）・火花と白い輪（IP1b） */
export function generateFxTextures(scene: Phaser.Scene): void {
  const k = RENDER_SCALE;
  const d = discTexSize(EXPLOSION_RING_RADIUS_UNITS, k, 8).w;
  const R = EXPLOSION_RING_RADIUS_UNITS * k;
  paintPixels(scene, TEXTURE_KEYS.oilSlick, d, slickPixels(d, R, ART_SEED_FX));
  paintMuzzleFlash(scene, d, R);
  paintCanvas(scene, TEXTURE_KEYS.spark, SPARK_TEX_W, SPARK_TEX_H, (ctx) => {
    const img = ctx.createImageData(SPARK_TEX_W, SPARK_TEX_H * 2);
    img.data.set(sparkPixels(SPARK_TEX_W, SPARK_TEX_H));
    ctx.putImageData(img, 0, 0);
  }, 2);
  paintPixels(scene, TEXTURE_KEYS.shockwave, SHOCK_TEX_PX, shockwavePixels(SHOCK_TEX_PX, SHOCK_TEX_RING_PX, SHOCK_TEX_WIDTH_PX));
}
