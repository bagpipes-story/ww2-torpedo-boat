// 艦の傷みの 3 段階の絵（v0.13.1 IP6。config/ship-damage-art-config・画素の式は assets/ship-damage-shape）: 焼け跡（段ごとの 3 枚の枠）・煙の玉・海への照り返し。
// 艦の隊のいる任務と殴り込みで初めて使う時に 1 回だけ canvas に描く（テクスチャはページの間残る・Boot は作らない）。外のファイルなし（コードで描く絵＝CLAUDE.md §2 アート）。
import type Phaser from 'phaser';
import {
  SHIP_BURN_FRAMES, SHIP_BURN_TEX_H, SHIP_BURN_TEX_KEY, SHIP_BURN_TEX_W, SHIP_GLOW_TEX_KEY, SHIP_GLOW_TEX_PX, SHIP_SMOKE_TEX_KEY, SHIP_SMOKE_TEX_PX,
} from '../config/ship-damage-art-config';
import { paintCanvas } from './sea-art';
import { shipBurnPixels, shipBurnRows, shipGlowPixels, shipSmokePixels } from './ship-damage-shape';

/** 画素をそのまま 1 枚に置く */
function put(ctx: CanvasRenderingContext2D, w: number, h: number, px: Uint8ClampedArray): void {
  const img = ctx.createImageData(w, h);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);
}

/** 焼け跡の絵がもうあるか */
export const hasShipDamageArt = (game: Phaser.Game): boolean => game.textures.exists(SHIP_BURN_TEX_KEY);

/** 焼け跡（画素の計算が一番長い）を作る仕事の列（assets/fx-art-queue。1 回の next が数 ms） */
export function* shipDamageWork(game: Phaser.Game): Generator<void> {
  const rows = SHIP_BURN_TEX_H * SHIP_BURN_FRAMES;
  const px = new Uint8ClampedArray(SHIP_BURN_TEX_W * rows * 4);
  for (let y = 0; y < rows; y += BURN_ROWS) {
    shipBurnRows(px, SHIP_BURN_TEX_W, SHIP_BURN_TEX_H, y, Math.min(rows, y + BURN_ROWS));
    yield;
  }
  paintBurn(game, px);
}
const BURN_ROWS = 96;
function paintBurn(owner: Pick<Phaser.Scene, 'textures'>, px: Uint8ClampedArray | null): void {
  paintCanvas(owner, SHIP_BURN_TEX_KEY, SHIP_BURN_TEX_W, SHIP_BURN_TEX_H, (ctx) => put(ctx, SHIP_BURN_TEX_W, SHIP_BURN_TEX_H * SHIP_BURN_FRAMES, px ?? shipBurnPixels(SHIP_BURN_TEX_W, SHIP_BURN_TEX_H)), SHIP_BURN_FRAMES);
}

/** 3 枚の絵が無ければ 1 回だけ作る */
export function ensureShipDamageTextures(scene: Phaser.Scene): void {
  paintBurn(scene, null);
  paintCanvas(scene, SHIP_SMOKE_TEX_KEY, SHIP_SMOKE_TEX_PX, SHIP_SMOKE_TEX_PX, (ctx) => put(ctx, SHIP_SMOKE_TEX_PX, SHIP_SMOKE_TEX_PX, shipSmokePixels(SHIP_SMOKE_TEX_PX)));
  paintCanvas(scene, SHIP_GLOW_TEX_KEY, SHIP_GLOW_TEX_PX, SHIP_GLOW_TEX_PX, (ctx) => put(ctx, SHIP_GLOW_TEX_PX, SHIP_GLOW_TEX_PX, shipGlowPixels(SHIP_GLOW_TEX_PX)));
}
