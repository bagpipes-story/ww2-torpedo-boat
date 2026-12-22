// 艦の傷みの 3 段階の絵（v0.13.1 IP6。config/ship-damage-art-config・画素の式は assets/ship-damage-shape）: 焼け跡（段ごとの 3 枚の枠）・煙の玉・海への照り返し。
// 艦の隊のいる任務と殴り込みで初めて使う時に 1 回だけ canvas に描く（テクスチャはページの間残る・Boot は作らない）。外のファイルなし（コードで描く絵＝CLAUDE.md §2 アート）。
import type Phaser from 'phaser';
import {
  SHIP_BURN_FRAMES, SHIP_BURN_TEX_H, SHIP_BURN_TEX_KEY, SHIP_BURN_TEX_W, SHIP_GLOW_TEX_KEY, SHIP_GLOW_TEX_PX, SHIP_SMOKE_TEX_KEY, SHIP_SMOKE_TEX_PX,
} from '../config/ship-damage-art-config';
import { paintCanvas } from './sea-art';
import { shipBurnPixels, shipGlowPixels, shipSmokePixels } from './ship-damage-shape';

/** 画素をそのまま 1 枚に置く */
function put(ctx: CanvasRenderingContext2D, w: number, h: number, px: Uint8ClampedArray): void {
  const img = ctx.createImageData(w, h);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);
}

/** 3 枚の絵が無ければ 1 回だけ作る */
export function ensureShipDamageTextures(scene: Phaser.Scene): void {
  paintCanvas(scene, SHIP_BURN_TEX_KEY, SHIP_BURN_TEX_W, SHIP_BURN_TEX_H, (ctx) => put(ctx, SHIP_BURN_TEX_W, SHIP_BURN_TEX_H * SHIP_BURN_FRAMES, shipBurnPixels(SHIP_BURN_TEX_W, SHIP_BURN_TEX_H)), SHIP_BURN_FRAMES);
  paintCanvas(scene, SHIP_SMOKE_TEX_KEY, SHIP_SMOKE_TEX_PX, SHIP_SMOKE_TEX_PX, (ctx) => put(ctx, SHIP_SMOKE_TEX_PX, SHIP_SMOKE_TEX_PX, shipSmokePixels(SHIP_SMOKE_TEX_PX)));
  paintCanvas(scene, SHIP_GLOW_TEX_KEY, SHIP_GLOW_TEX_PX, SHIP_GLOW_TEX_PX, (ctx) => put(ctx, SHIP_GLOW_TEX_PX, SHIP_GLOW_TEX_PX, shipGlowPixels(SHIP_GLOW_TEX_PX)));
}
