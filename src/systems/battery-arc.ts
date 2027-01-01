// 沿岸砲の射界の輪（見た目だけ。規則の半円＝砲の有効射程と同じ半径）: 網の目（assets/battery-shape の batteryArcMesh）は起動時に 1 回だけ求め、毎フレームは四角を積むだけ（systems/quad-pen）。画面に掛からない輪は何も積まない。
// Graphics の三角では、Phaser が毎フレーム全部の命令を読み直していた（1 つで約 1.6 万個の数・72 KB の確保）。Canvas のレンダラーでは Graphics のまま（三角ごとに平らな濃さ）。§7: 描く間に確保しない。
// 前の「平らな扇の塗り＋線」は、陸の上に真っ直ぐな塗りの縁を残していた（us_07 では岸から 600 m の横線）。届く所は縁の線・内へ向く目盛り・縁のすぐ内の短い光で示し、中はほとんど塗らない（v0.13.17 IP1。中の敵が赤に沈まない）。塗る面は前の扇より広くない。
import type Phaser from 'phaser';
import { batteryArcMesh, type ArcVertex } from '../assets/battery-shape';
import { ensureFxArt } from '../assets/fx-art-queue';
import { BATTERY_ARC_ART } from '../config/battery-art-config';
import { DEPTH } from '../config/game-config';
import { BATTERY_ARC_COLOR } from '../config/hunt-config';
import { STRIP_PAD, WATER_STRIP_KEY, stripU } from '../config/water-art-config';
import { addQuadLayer, glTextureOf } from './quad-layer';
import { packTint, type QuadPen } from './quad-pen';

/** 網の目の四角 1 つ: 三角 2 つ＝頂点 6 つの、0・1・2・4 番目が角 */
const CORNERS = [0, 1, 2, 4] as const;

/** 砲 (x, y) の射界の輪（半径 r・岸の線 shoreY） */
export function drawBatteryArc(scene: Phaser.Scene, x: number, y: number, r: number, shoreY: number): Phaser.GameObjects.GameObject {
  const v = batteryArcMesh(r, y - shoreY);
  ensureFxArt(scene);
  const tex = glTextureOf(scene, WATER_STRIP_KEY);
  if (tex === null) return plain(scene, v, x, y);
  const n = v.length / 6, at = new Float32Array(n * 8), tint = new Uint32Array(n * 4);
  for (let i = 0; i < n; i++) CORNERS.forEach((c, k) => {
    const [px, py, a] = v[i * 6 + c]!;
    at[i * 8 + k * 2] = x + px;
    at[i * 8 + k * 2 + 1] = y + py;
    tint[i * 4 + k] = packTint(BATTERY_ARC_COLOR, a);
  });
  const [u0, u1] = stripU('flat', STRIP_PAD + 4), reach = r + BATTERY_ARC_ART.glow[0] + BATTERY_ARC_ART.line;
  return addQuadLayer(scene, DEPTH.destroyer, (pen: QuadPen) => {
    if (!pen.near(x, y, reach)) return;
    pen.use(tex);
    for (let i = 0, o = 0, t = 0; i < n; i++, o += 8, t += 4) {
      pen.cut();
      pen.row(at[o]!, at[o + 1]!, u0, 0.4, tint[t]!, at[o + 2]!, at[o + 3]!, u1, 0.4, tint[t + 1]!);
      pen.row(at[o + 4]!, at[o + 5]!, u0, 0.6, tint[t + 2]!, at[o + 6]!, at[o + 7]!, u1, 0.6, tint[t + 3]!);
    }
  });
}

/** Canvas の描画: 頂点ごとの濃さが無い＝四角を PLAIN_STEPS の細い帯に分けて、帯ごとに平らな濃さ（三角ごとに塗ると、内の縁がのこぎりの歯に見えた） */
const PLAIN_STEPS = 6;
function plain(scene: Phaser.Scene, v: readonly ArcVertex[], x: number, y: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(DEPTH.destroyer);
  for (let i = 0; i < v.length; i += 6) {
    const [a, b, c, d] = CORNERS.map((k) => v[i + k]!) as [ArcVertex, ArcVertex, ArcVertex, ArcVertex];
    const n = Math.abs(c[2] + d[2] - a[2] - b[2]) > 0.06 ? PLAIN_STEPS : 1;
    const at = (p: ArcVertex, q: ArcVertex, t: number): { x: number; y: number } => ({ x: x + p[0] + (q[0] - p[0]) * t, y: y + p[1] + (q[1] - p[1]) * t });
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      g.fillStyle(BATTERY_ARC_COLOR, ((a[2] + b[2]) * (1 - t) + (c[2] + d[2]) * t) / 2).fillPoints([at(a, c, k / n), at(b, d, k / n), at(b, d, (k + 1) / n), at(a, c, (k + 1) / n)], true);
    }
  }
  return g;
}
