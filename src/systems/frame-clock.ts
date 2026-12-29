// 今の 1 コマ（Phaser の prestep から）にもう使った ms（v0.13.17）: 画面の裏で絵を作る仕事が、余った時間だけを使うために読む。Boot で 1 回だけ付ける。
import type Phaser from 'phaser';

let began = 0;
let count = 0;
let between = 0;
export function startFrameClock(game: Phaser.Game): void {
  game.events.on('prestep', () => {
    const now = performance.now();
    between = now - began;
    began = now;
    count++;
  });
}
/** 何コマ目か（付けていなければいつも 0） */
export const frameNo = (): number => count;
/** 前のコマの始まりからこのコマの始まりまでの ms */
export const frameBetweenMs = (): number => between;
/** このコマにもう使った ms（付けていなければ大きい値＝余りなし） */
export const frameSpentMs = (): number => performance.now() - began;
/** 使ってよい ms の決め [1 コマの目標, 必ず使う下限, 上限]（config/mission-art-config） */
export type FrameRoom = readonly [number, number, number];
/** 残りから使ってよい ms: 目標までの余り（下限〜上限） */
export const frameRoomMs = (r: FrameRoom): number => Math.max(r[1], Math.min(r[2], r[0] - frameSpentMs()));
