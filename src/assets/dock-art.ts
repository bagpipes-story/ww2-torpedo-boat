// ストアの殴り込みのタブのドック（v0.13.1 S1。ユーザーの要望「スロットの見た目はドック風にしてください」）の絵: 4 つのドライドックの岸壁を 1 枚（tex-store-dock-panel）と、
// 配備していないドックの水を張った渠（tex-store-dock-water）。Canvas の 2D に論理 px × RENDER_SCALE で 1 回だけ描く（鍵があれば描かない＝「もう一度」も描かない。§7）。
// 置き方と色は config/store-dock-config。艦の絵は任務と同じ味方の青いフレッチャー級（Boot が作る。無ければここで同じ描き方で 1 回）。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { RESCUE_TEX_ALLY_SHIP } from '../config/rescue-art-config';
import {
  DOCK_ALTAR_COLORS, DOCK_ALTAR_STEP, DOCK_BASIN_W, DOCK_BOLLARD_COLOR, DOCK_CAISSON_COLOR, DOCK_CAISSON_EDGE_COLOR, DOCK_CAISSON_W, DOCK_CHANNEL_W, DOCK_COPING_COLOR, DOCK_FLOODED_COLOR,
  DOCK_FLOOR_COLOR, DOCK_JOINT_COLOR, DOCK_JOINT_PITCH, DOCK_KEEL_COLOR, DOCK_KEEL_H, DOCK_KEEL_PITCH, DOCK_KEEL_W, DOCK_QUAY_COLOR, DOCK_RAIL_COLOR, DOCK_RIM_Y, DOCK_WATER_COLOR,
  DOCK_WAVE_ALPHA, DOCK_WAVE_COLOR, STORE_DOCK_GAP_Y, STORE_DOCK_H,
} from '../config/store-dock-config';
import { paintAllyFletcherTexture } from './destroyer-art';
import { paintCanvas } from './sea-art';

export const DOCK_PANEL_KEY = 'tex-store-dock-panel';
export const DOCK_WATER_KEY = 'tex-store-dock-water';

const css = (c: number, a = 1): string => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** 渠底の高さ（行の高さ − 上下の岸壁） */
export const DOCK_BASIN_H = STORE_DOCK_H - 2 * DOCK_RIM_Y;

/** 短い波の筋（水路と水を張った渠。並びは決まった式＝乱数なし） */
function waves(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number): void {
  ctx.strokeStyle = css(DOCK_WAVE_COLOR, DOCK_WAVE_ALPHA);
  ctx.lineWidth = 1;
  const rows = Math.max(1, Math.floor(h / 9));
  for (let r = 0; r < rows; r++) {
    const y = y0 + 5 + r * 9;
    const off = (r * 7) % 13;
    for (let x = x0 + 3 + off; x + 6 < x0 + w; x += 17) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 3, y - 2, x + 6, y);
      ctx.stroke();
    }
  }
}

/** 岸壁の 1 枚（幅 w・4 行）: 水路・扉船・渠（段・底・盤木）・行の間のクレーンの軌条・係船柱・継ぎ目 */
function paintPanel(ctx: CanvasRenderingContext2D, w: number, rows: number): void {
  const h = rows * STORE_DOCK_H + (rows - 1) * STORE_DOCK_GAP_Y;
  ctx.fillStyle = css(DOCK_QUAY_COLOR);
  ctx.fillRect(0, 0, w, h);
  const bx = DOCK_CHANNEL_W + DOCK_CAISSON_W;
  const bx1 = bx + DOCK_BASIN_W;
  // 岸壁の継ぎ目（渠の右の岸壁に縦の線）
  ctx.strokeStyle = css(DOCK_JOINT_COLOR);
  ctx.lineWidth = 1;
  for (let x = bx1 + DOCK_JOINT_PITCH; x < w; x += DOCK_JOINT_PITCH) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  // 水路（4 つのドックがみな開く）
  ctx.fillStyle = css(DOCK_WATER_COLOR);
  ctx.fillRect(0, 0, DOCK_CHANNEL_W, h);
  waves(ctx, 0, 0, DOCK_CHANNEL_W, h);
  for (let d = 0; d < rows; d++) {
    const y0 = d * (STORE_DOCK_H + STORE_DOCK_GAP_Y);
    const by = y0 + DOCK_RIM_Y;
    // 渠の縁（笠石）
    ctx.fillStyle = css(DOCK_COPING_COLOR);
    ctx.fillRect(bx - 1, by - 2, DOCK_BASIN_W + 3, DOCK_BASIN_H + 4);
    // 段（祭壇）と底
    const fills = [...DOCK_ALTAR_COLORS, DOCK_FLOOR_COLOR];
    fills.forEach((c, i) => {
      const k = i * DOCK_ALTAR_STEP;
      ctx.fillStyle = css(c);
      ctx.fillRect(bx + k, by + k, DOCK_BASIN_W - 2 * k, DOCK_BASIN_H - 2 * k);
    });
    // 盤木（中心線）
    ctx.fillStyle = css(DOCK_KEEL_COLOR);
    const cy = y0 + STORE_DOCK_H / 2;
    for (let x = bx + 10; x + DOCK_KEEL_W < bx1 - 8; x += DOCK_KEEL_PITCH) ctx.fillRect(x, cy - DOCK_KEEL_H / 2, DOCK_KEEL_W, DOCK_KEEL_H);
    // 扉船（水路との間。渠より少し長い）
    ctx.fillStyle = css(DOCK_CAISSON_COLOR);
    ctx.fillRect(DOCK_CHANNEL_W, by - 3, DOCK_CAISSON_W, DOCK_BASIN_H + 6);
    ctx.strokeStyle = css(DOCK_CAISSON_EDGE_COLOR);
    ctx.lineWidth = 1;
    ctx.strokeRect(DOCK_CHANNEL_W + 0.5, by - 2.5, DOCK_CAISSON_W - 1, DOCK_BASIN_H + 5);
    for (let y = by + 8; y < by + DOCK_BASIN_H - 4; y += 12) {
      ctx.beginPath();
      ctx.moveTo(DOCK_CHANNEL_W + 1, y + 0.5);
      ctx.lineTo(DOCK_CHANNEL_W + DOCK_CAISSON_W - 1, y + 0.5);
      ctx.stroke();
    }
    // 係船柱（渠の頭の両の角）
    ctx.fillStyle = css(DOCK_BOLLARD_COLOR);
    for (const yy of [by - 5, by + DOCK_BASIN_H + 5]) {
      ctx.beginPath();
      ctx.arc(bx1 + 8, yy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // 行の間のクレーンの軌条（2 本）
    if (d < rows - 1) {
      const ry = y0 + STORE_DOCK_H + STORE_DOCK_GAP_Y / 2;
      ctx.strokeStyle = css(DOCK_RAIL_COLOR);
      for (const dy of [-1.5, 1.5]) {
        ctx.beginPath();
        ctx.moveTo(bx, ry + dy);
        ctx.lineTo(w - 6, ry + dy);
        ctx.stroke();
      }
    }
  }
}

/** 水を張った渠（配備していないドック。渠の段と底を覆う） */
function paintWater(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = css(DOCK_FLOODED_COLOR);
  ctx.fillRect(0, 0, DOCK_BASIN_W, DOCK_BASIN_H);
  waves(ctx, 0, 0, DOCK_BASIN_W, DOCK_BASIN_H);
}

/** ストアの画面の create で 1 回（鍵があれば描かない）: 岸壁（幅 w・rows 行）と水を張った渠と、無ければ味方のフレッチャー級 */
export function ensureDockTextures(scene: Phaser.Scene, data: GameData, allyEnemyId: string, w: number, rows: number): void {
  const k = RENDER_SCALE;
  const h = rows * STORE_DOCK_H + (rows - 1) * STORE_DOCK_GAP_Y;
  paintCanvas(scene, DOCK_PANEL_KEY, Math.ceil(w * k), Math.ceil(h * k), (ctx) => {
    ctx.scale(k, k);
    paintPanel(ctx, w, rows);
  });
  paintCanvas(scene, DOCK_WATER_KEY, Math.ceil(DOCK_BASIN_W * k), Math.ceil(DOCK_BASIN_H * k), (ctx) => {
    ctx.scale(k, k);
    paintWater(ctx);
  });
  if (!scene.textures.exists(RESCUE_TEX_ALLY_SHIP)) {
    const s = data.hitRateModel.world.sprite_scale;
    const r = getEnemyRecord(data, allyEnemyId);
    paintAllyFletcherTexture(scene, { lengthUnits: r.length_m * s, beamUnits: r.beam_m * s }, RESCUE_TEX_ALLY_SHIP);
  }
}
