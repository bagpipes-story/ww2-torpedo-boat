// 掃海済みの水路（us_07）の淡い帯と、両縁のやわらかい光の筋の絵: 形（assets/lane-shape の行）は作る時に 1 回だけ。毎フレームは行をなぞって四角を積むだけ（1 回の塗り・縁は頂点の濃さで消える）。
// 前は Graphics の多角形 8 枚の重ね塗り＝昼の任務の塗りの 2 割で、Phaser が毎フレーム三角形に割り直していた。Canvas のレンダラーでは Graphics の多角形 1 枚。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { LANE_LINE, LANE_ROW, laneLines, laneRows, type LaneSeg } from '../assets/lane-shape';
import { LANE_FILL_ALPHA, LANE_FILL_COLOR, LANE_LINE_ALPHA, LANE_LINE_COLOR, LANE_LINE_M, LANE_LINE_PX, LANE_SOFT_M } from '../config/rescue-art-config';
import { STRIP_PAD, WATER_STRIP_KEY, stripU } from '../config/water-art-config';
import { addQuadLayer, glTextureOf } from './quad-layer';
import { packTint, type QuadPen } from './quad-pen';

/** 水路の帯の層を作る（幅は水路の本当の広さ） */
export function addLane(scene: Phaser.Scene, lanes: readonly (LaneSeg & { readonly widthM: number })[], depth: number): Phaser.GameObjects.GameObject {
  const half = (lanes[0]?.widthM ?? 0) / 2;
  const bands = laneRows(lanes, half, LANE_SOFT_M);
  ensureFxArt(scene);
  const tex = glTextureOf(scene, WATER_STRIP_KEY);
  if (tex === null) return plain(scene, bands, depth);
  const [u0, u1] = stripU('flat', STRIP_PAD + 4);
  const core = packTint(LANE_FILL_COLOR, LANE_FILL_ALPHA);
  const edge = packTint(LANE_FILL_COLOR, 0);
  const lines = laneLines(lanes, half, LANE_LINE_M);
  const none = packTint(LANE_LINE_COLOR, 0);
  return addQuadLayer(scene, depth, (pen: QuadPen) => {
    pen.use(tex);
    for (const r of bands) {
      for (let k = 0; k < 3; k++) { // 左の縁・芯・右の縁
        pen.cut();
        for (let o = 0; o < r.length; o += LANE_ROW) {
          const c = r[o + 8] === 0 ? edge : core;
          pen.row(r[o + k * 2]!, r[o + k * 2 + 1]!, u0, 0.4, k === 0 ? edge : c, r[o + k * 2 + 2]!, r[o + k * 2 + 3]!, u1, 0.6, k === 2 ? edge : c);
        }
      }
    }
    // 両縁の光の筋（外 → 山 → 内。引いた画面では太く＝細い線が消えない）
    const wide = Math.max(1, LANE_LINE_PX / (LANE_LINE_M * pen.scale));
    for (const r of lines) {
      for (let k = 0; k < 2; k++) {
        pen.cut();
        for (let o = 0; o < r.length; o += LANE_LINE) {
          const t = packTint(LANE_LINE_COLOR, LANE_LINE_ALPHA * r[o + 6]!);
          const px = r[o]! + (r[o + 2]! - r[o]!) * wide;
          const py = r[o + 1]! + (r[o + 3]! - r[o + 1]!) * wide;
          if (k === 0) pen.row(r[o]!, r[o + 1]!, u0, 0.4, none, px, py, u1, 0.6, t);
          else pen.row(px, py, u0, 0.4, t, r[o]! + (r[o + 4]! - r[o]!) * wide, r[o + 1]! + (r[o + 5]! - r[o + 1]!) * wide, u1, 0.6, none);
        }
      }
    }
  });
}

/** Canvas の描画: 芯の広さの多角形を 1 枚 */
function plain(scene: Phaser.Scene, bands: readonly Float32Array[], depth: number): Phaser.GameObjects.GameObject {
  const g = scene.add.graphics().setDepth(depth).fillStyle(LANE_FILL_COLOR, LANE_FILL_ALPHA);
  for (const r of bands) {
    const p: { x: number; y: number }[] = [];
    for (let o = 0; o < r.length; o += LANE_ROW) p.push({ x: r[o + 2]!, y: r[o + 3]! });
    for (let o = r.length - LANE_ROW; o >= 0; o -= LANE_ROW) p.push({ x: r[o + 4]!, y: r[o + 5]! });
    g.fillPoints(p, true);
  }
  return g;
}
