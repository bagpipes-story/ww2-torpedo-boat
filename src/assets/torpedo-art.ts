// v0.7.0 S2a（アートと音①：コードで描く絵。spec-v0700 §4.2）: 魚雷の絵（tex-torpedo。全任務。凍結の torpedo-pool と jp_04 の敵の魚雷が使う）。黄の胴・明るい先端・
// やや暗い尾の羽。寸法は placeholder と同じ ceil(3·k) × ceil(L·k)（art-dims）。黄の面積 100%・平均の明るさ ≥ placeholder × 0.95（R8）。雷跡の点 tex-wake-dot は描き直さない（R8）。
// placeholders の generateTorpedoTextures（魚雷・雷跡の点・爆発の輪）が魚雷の 1 枚にこれを呼ぶ。
import type Phaser from 'phaser';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { TORPEDO_ART, TORPEDO_TAIL_UNITS, TORPEDO_TIP_UNITS } from '../config/boat-art-config';
import { torpedoTexSize } from './art-dims';
import { paintTexture } from './art-pen';

/** 色を明るさの倍で（1 を超える分は白へ寄せない＝黄の色相のまま） */
function lit(c: number, k: number): number {
  const q = (n: number): number => Math.min(255, Math.round(((c >> n) & 255) * k));
  return (q(16) << 16) | (q(8) << 8) | q(0);
}

/**
 * 魚雷（先端が上。原点はテクスチャ中央）: 画面では 5 × 21 px ほどなので、1 px ずつ筒の丸み（中央が明るく両舷が沈む）を付け、先は丸く、弾頭の継ぎ目に 1 本の暗い帯、尾は細って舵の羽。
 * 雷跡の上で黄の 1 本に見えることが先（黄の面積と明るさは tests と tex-ab の決め）。魚雷は向きを変えて使い回すので、光は左右対称に置く
 */
export function paintTorpedoTexture(scene: Phaser.Scene, lengthUnits: number): void {
  const size = torpedoTexSize(lengthUnits, RENDER_SCALE);
  const p = 1 / RENDER_SCALE;
  const l = size.h * p;
  const half = size.w / 2;
  paintTexture(scene, TEXTURE_KEYS.torpedo, size, RENDER_SCALE, (pen) => {
    for (let j = 0; j < size.h; j++) {
      const v = (j + 0.5) * p; // 先からの距離（単位）
      const e = l - v;
      // 半幅の割合: 先は半円・尾は細る・尾の端は羽で幅いっぱい
      const nose = Math.min(1, Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, v / TORPEDO_TIP_UNITS)) ** 2)));
      const fin = e < TORPEDO_TAIL_UNITS;
      const r = fin ? 1 : nose * Math.min(1, 0.62 + (e - TORPEDO_TAIL_UNITS) * 0.2);
      const band = Math.abs(v - l * 0.27) < p * 0.6;
      const c = fin ? TORPEDO_ART.tail : v < TORPEDO_TIP_UNITS * 1.6 ? TORPEDO_ART.tip : TORPEDO_ART.body;
      for (let i = 0; i < size.w; i++) {
        const u = Math.abs(i + 0.5 - half) / half;
        const a = Math.max(0, Math.min(1, (r - u) * half + 0.5));
        if (a <= 0) continue;
        const k = (1.1 - 0.3 * u * u) * (band ? 0.72 : 1) * (fin && u < 0.45 ? 0.8 : 1);
        pen.rect(i * p, j * p, p, p, 0, lit(c, k), a);
      }
    }
  });
}
