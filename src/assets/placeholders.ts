// プレースホルダー図形を起動時に 1 回だけテクスチャ化する（CLAUDE.md §7: 毎フレーム Graphics を描き直さない）。
// 世界座標のテクスチャは RENDER_SCALE 倍の解像度で作り、表示側で 1/RENDER_SCALE に縮めて高 DPI でも滲まないようにする。
// v0.7.0 S3c: 探照灯・星弾・煙幕の絵は assets/light-art（名前と UI の部分はここのまま＝R14）。S1: 自艇・僚艇・隼艇の絵（generatePlayerBoatTexture）は assets/boat-art へ移した（鍵・寸法・原点は同じ）。S2a: 駆逐艦・輸送船は assets/destroyer-art・transport-art、魚雷は torpedo-art へ。
import Phaser from 'phaser';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import {
  DEBUG_RING_LINE_WIDTH,
  DEBUG_RING_RADIUS_UNITS,
  RETURN_RING_FILL_ALPHA,
  RETURN_RING_LINE_WIDTH,
  RETURN_RING_TEX_RADIUS_UNITS,
} from '../config/ui-config';
import { paintEnemyShellTextures } from './fire-tracer-art';
import { paintSearchlightTexture, paintSmokePuffTexture, paintStarshellTexture } from './light-art';
import { paintTorpedoTexture } from './torpedo-art';

const COLOR_WAKE = 0xdfe8f2;
/** 雷跡の点の半径（世界単位） */
const WAKE_DOT_RADIUS_UNITS = 2.5;
/** 爆発リングの半径（世界単位）。tween で拡大する */
const EXPLOSION_RING_RADIUS_UNITS = 40;

/** 魚雷（v0.7.0 S2a から assets/torpedo-art。黄の胴・明るい先端・暗い尾。寸法は同じ）と雷跡の点（変えない＝R8）、爆発リング（変えない＝D2） */
export function generateTorpedoTextures(scene: Phaser.Scene, torpedoLengthUnits: number): void {
  const k = RENDER_SCALE;
  paintTorpedoTexture(scene, torpedoLengthUnits);

  const d = Math.ceil(WAKE_DOT_RADIUS_UNITS * 2 * k) + 2;
  let g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(COLOR_WAKE, 1);
  g.fillCircle(d / 2, d / 2, WAKE_DOT_RADIUS_UNITS * k);
  g.generateTexture(TEXTURE_KEYS.wakeDot, d, d);
  g.destroy();

  // 爆発リングは白で作り、表示時に tint で色を付ける（命中=橙、不発=灰）
  const rd = Math.ceil(EXPLOSION_RING_RADIUS_UNITS * 2 * k) + 8;
  g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.lineStyle(Math.max(2, 4 * k), 0xffffff, 1);
  g.strokeCircle(rd / 2, rd / 2, EXPLOSION_RING_RADIUS_UNITS * k);
  g.fillStyle(0xffffff, 0.35);
  g.fillCircle(rd / 2, rd / 2, EXPLOSION_RING_RADIUS_UNITS * k * 0.6);
  g.generateTexture(TEXTURE_KEYS.explosionRing, rd, rd);
  g.destroy();
}

/** 反撃（v0.2.1）: 砲弾の点、曳光弾、探照灯の扇（光源を下端に・光は上へ。原点は光源）、星弾の照明円 */
export function generateGunneryTextures(scene: Phaser.Scene, searchlightConeDeg: number): void {
  paintEnemyShellTextures(scene); // 砲弾と曳光弾の光の尾（v0.13.16。assets/fire-tracer-art。鍵は同じ）

  // 探照灯の扇・星弾の照明円（v0.7.0 S3c から assets/light-art の画素の式。鍵・寸法・原点は同じ）
  paintSearchlightTexture(scene, searchlightConeDeg);
  paintStarshellTexture(scene);
}

/** 煙幕の煙（世界単位 × RENDER_SCALE。表示時に半径へ拡縮） */
export function generateSmokeTextures(scene: Phaser.Scene): void {
  // 煙幕の煙（v0.7.0 S3c から assets/light-art の柔らかい塊。鍵・寸法は同じ。表示時の alpha で全体の濃さを決める）
  paintSmokePuffTexture(scene);
}

/** デバッグ用の距離の円（世界単位 × RENDER_SCALE）。?debug のときだけ作る。白で作って tint で色を付ける */
export function generateDebugRingTexture(scene: Phaser.Scene): void {
  const k = RENDER_SCALE;
  const d = Math.ceil(DEBUG_RING_RADIUS_UNITS * 2 * k) + 8;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.lineStyle(Math.max(1, DEBUG_RING_LINE_WIDTH * k), 0xffffff, 1);
  g.strokeCircle(d / 2, d / 2, DEBUG_RING_RADIUS_UNITS * k);
  g.generateTexture(TEXTURE_KEYS.debugRing, d, d);
  g.destroy();
}

/** 画面外の敵を指す三角（HUD 座標 × RENDER_SCALE、先端を上） */
export function generateTargetMarkerTexture(scene: Phaser.Scene, key: string, sizePx: number, color: number): void {
  const k = RENDER_SCALE;
  const w = Math.ceil(sizePx * k) + 2;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(color, 1);
  g.beginPath();
  g.moveTo(w / 2, 1);
  g.lineTo(w - 1, w - 1);
  g.lineTo(1, w - 1);
  g.closePath();
  g.fillPath();
  g.generateTexture(key, w, w);
  g.destroy();
}

/** 帰投地点の輪（白。表示時に tint）。v0.3.0 */
export function generateReturnTextures(scene: Phaser.Scene): void {
  const k = RENDER_SCALE;
  const r = RETURN_RING_TEX_RADIUS_UNITS * k;
  const lw = RETURN_RING_LINE_WIDTH * k;
  const size = Math.ceil((r + lw) * 2);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, RETURN_RING_FILL_ALPHA);
  g.fillCircle(size / 2, size / 2, r);
  g.lineStyle(lw, 0xffffff, 1);
  g.strokeCircle(size / 2, size / 2, r);
  g.generateTexture(TEXTURE_KEYS.returnRing, size, size);
  g.destroy();
}

