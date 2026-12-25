// ストアの光の小さい絵（v0.13.7）: 白いにじみ（輪と札の光・付いた瞬間の光。色は tint）と火花の筋。どちらも小さいので、使う時に 1 回だけ描く（列に積まなくてよい）。
import type Phaser from 'phaser';
import { storeKey, storePiece, storeTogether, type StoreArtPiece } from './store-art-queue';
import { glow, type PenCtx } from './store-pen';

/** にじみ（正方形。中心が 1・縁が 0）と火花（左が先・右へ細る） */
export const STORE_GLOW_PX = 128;
export const STORE_SPARK_W = 32;
export const STORE_SPARK_H = 6;

function paintSpark(ctx: PenCtx): void {
  const g = ctx.createLinearGradient(0, 0, STORE_SPARK_W, 0);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, STORE_SPARK_H / 2 - 1.4);
  ctx.lineTo(STORE_SPARK_W, STORE_SPARK_H / 2);
  ctx.lineTo(0, STORE_SPARK_H / 2 + 1.4);
  ctx.closePath();
  ctx.fill();
}

export function sparkPieces(scene: Phaser.Scene): StoreArtPiece[] {
  return storeTogether([
    storePiece(scene, 'glow', STORE_GLOW_PX, STORE_GLOW_PX, 1, (ctx) => [() => glow(ctx, STORE_GLOW_PX / 2, STORE_GLOW_PX / 2, STORE_GLOW_PX / 2, 0xffffff, 1)]),
    storePiece(scene, 'spark', STORE_SPARK_W, STORE_SPARK_H, 2, (ctx) => [() => paintSpark(ctx)]),
  ]);
}

/** 今すぐ使えるようにする（無ければその場で描く。どちらも 1 ms まで） */
export function ensureSparks(scene: Phaser.Scene): { glow: string; spark: string } {
  for (const p of sparkPieces(scene)) for (const job of p.jobs) job();
  return { glow: storeKey('glow'), spark: storeKey('spark') };
}
