// 岸の陰の絵（v0.8.1 IP1。us_06。実機 1 回目のユーザー「暗い岸という視覚的表現がマップになく…」）: 岸の陰の海（止まった艦ごと。core/backdrop-zone の升を 1 画素で塗る＝升の中心で本当の判定）。
// 一様な α・陰の外から 3 升の内は濃い縁・境の升は割合を掛ける。背に岸のある任務（setup.backdrop）だけ systems/backdrop-fx が任務ごとに作り、世界の破棄で消す（removeBackdropZoneTexture）。
// 陸の側の合図（林に覆われた黒い尾根）は v0.13.17 から陸の絵の中（assets/land-dark-shore）。毎フレームは何も描かない。
import type Phaser from 'phaser';
import { BACKDROP_ZONE_ALPHA, BACKDROP_ZONE_COLOR, BACKDROP_ZONE_EDGE_ALPHA, BACKDROP_ZONE_EDGE_CELLS, BACKDROP_ZONE_EDGE_SUB } from '../config/backdrop-art-config';
import type { BackdropZone } from '../core/backdrop-zone';
import { paintCanvas } from './sea-art';

/** 升 (r, c) の中の SUB × SUB 点のうち岸の陰の割合（境の升の縁を滑らかに。inside は本当の判定＝landBehind） */
function coverage(z: BackdropZone, r: number, c: number, inside: (x: number, y: number) => boolean): number {
  const n = BACKDROP_ZONE_EDGE_SUB;
  let k = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (inside(z.x0 + (c + (j + 0.5) / n) * z.stepM, z.y0 + (r + (i + 0.5) / n) * z.stepM)) k++;
  return k / (n * n);
}

/**
 * 艦の岸の陰の海を 1 枚に塗る（任務の開始に 1 回。升 1 つが 1 画素。inside は本当の判定）。升が無ければ作らない（false）。
 * α は一様で、陰の外の升からの距離（升の数。2 回の chamfer）が BACKDROP_ZONE_EDGE_CELLS の内なら縁の α へ寄せ、境の升は割合を掛ける。
 * 格子の外（海域の端・岸の線の向こう）は縁にしない
 */
export function paintBackdropZoneTexture(scene: Phaser.Scene, key: string, z: BackdropZone, inside: (x: number, y: number) => boolean): boolean {
  if (z.count === 0) return false;
  const { cols, rows, cells } = z;
  const dist = new Float32Array(rows * cols);
  for (let i = 0; i < dist.length; i++) dist[i] = cells[i] === 1 ? Infinity : 0;
  const at = (r: number, c: number): number => (r < 0 || c < 0 || r >= rows || c >= cols ? Infinity : dist[r * cols + c]!);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const o = r * cols + c;
    dist[o] = Math.min(dist[o]!, at(r, c - 1) + 1, at(r - 1, c) + 1, at(r - 1, c - 1) + Math.SQRT2, at(r - 1, c + 1) + Math.SQRT2);
  }
  for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
    const o = r * cols + c;
    dist[o] = Math.min(dist[o]!, at(r, c + 1) + 1, at(r + 1, c) + 1, at(r + 1, c + 1) + Math.SQRT2, at(r + 1, c - 1) + Math.SQRT2);
  }
  const cr = (BACKDROP_ZONE_COLOR >> 16) & 0xff;
  const cg = (BACKDROP_ZONE_COLOR >> 8) & 0xff;
  const cb = BACKDROP_ZONE_COLOR & 0xff;
  const differs = (r: number, c: number, v: number): boolean => r >= 0 && c >= 0 && r < rows && c < cols && cells[r * cols + c] !== v;
  paintCanvas(scene, key, cols, rows, (ctx) => {
    const img = ctx.createImageData(cols, rows);
    const d = img.data;
    const base = BACKDROP_ZONE_ALPHA;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const o = r * cols + c;
        const v = cells[o]!;
        let edge = false;
        for (let i = -1; i <= 1 && !edge; i++) for (let j = -1; j <= 1 && !edge; j++) edge = differs(r + i, c + j, v);
        if (v !== 1 && !edge) continue;
        const near = v === 1 ? Math.max(0, 1 - (dist[o]! - 1) / BACKDROP_ZONE_EDGE_CELLS) : 1;
        const a = (base + (Math.max(base, BACKDROP_ZONE_EDGE_ALPHA) - base) * near) * (edge ? coverage(z, r, c, inside) : 1);
        if (a <= 0) continue;
        d[o * 4] = cr;
        d[o * 4 + 1] = cg;
        d[o * 4 + 2] = cb;
        d[o * 4 + 3] = Math.round(255 * a);
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  return true;
}

/** 世界の破棄で岸の陰の海の絵を消す（艦の位置は夜ごとに揺れる＝次の夜は描き直す） */
export function removeBackdropZoneTexture(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
}
