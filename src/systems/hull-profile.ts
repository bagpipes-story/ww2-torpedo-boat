// 船体の絵から水線の形（艇首 → 艇尾の輪切りごとの半幅。絵の半幅を 1 とした割合）を 1 回だけ読む: 水線の泡・艇首の波・水に落ちる影が、どの艦の絵（描き直した絵も）の形にも沿う。
// 絵の鍵ごとに覚える。読めない時（試験の偽の絵など）は紡錘形。
import type Phaser from 'phaser';
import { HULL_STATIONS } from '../config/hull-water-config';

const cache = new Map<string, Float32Array>();

function fallback(): Float32Array {
  const out = new Float32Array(HULL_STATIONS);
  for (let i = 0; i < HULL_STATIONS; i++) {
    const t = i / (HULL_STATIONS - 1);
    out[i] = Math.min(1, Math.sin(Math.min(1, t * 1.6) * (Math.PI / 2)));
  }
  return out;
}

/** 絵の鍵の水線の形（i 番＝艇首から i/(HULL_STATIONS−1)。艇首と艇尾は端から 1.5% 内側で読む） */
export function hullProfile(scene: Phaser.Scene, key: string | undefined): Float32Array {
  if (!key) return fallback();
  const had = cache.get(key);
  if (had) return had;
  let out = fallback();
  try {
    const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
    const w = src.width;
    const h = src.height;
    const ctx = src.getContext('2d', { willReadFrequently: true });
    if (ctx && w > 2 && h > 8) {
      const px = ctx.getImageData(0, 0, w, h).data;
      const p = new Float32Array(HULL_STATIONS);
      for (let i = 0; i < HULL_STATIONS; i++) {
        const y = Math.min(h - 1, Math.floor(h * (0.015 + (0.97 * i) / (HULL_STATIONS - 1))));
        let half = 0;
        for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]! > 150) half = Math.max(half, Math.abs(x + 0.5 - w / 2));
        p[i] = half / (w / 2);
      }
      out = p;
    }
  } catch {
    // 読めない絵は紡錘形のまま
  }
  cache.set(key, out);
  return out;
}
