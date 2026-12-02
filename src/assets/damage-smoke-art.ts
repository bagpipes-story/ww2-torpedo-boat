// 中破の煙の玉の絵（v0.9.1 IP2。config/damage-smoke-art-config）: 中破する艦のいる任務で初めて使う時に 1 回だけ canvas に描く（テクスチャはページの間残る）。
// 決まった並びの濃い塊（放射の濃淡）を重ねた灰黒の煤煙の玉。乱数なし・外のファイルなし（コードで描く絵＝CLAUDE.md §2 アート）。毎フレームは systems/damage-smoke-fx の Image の位置・拡縮・α だけ。
import type Phaser from 'phaser';
import { DMG_SMOKE_BLOBS, DMG_SMOKE_RGB, DMG_SMOKE_TEX_KEY, DMG_SMOKE_TEX_PX } from '../config/damage-smoke-art-config';
import { paintCanvas } from './sea-art';

/** 玉の絵が無ければ 1 回だけ作る */
export function ensureDamageSmokeTexture(scene: Phaser.Scene): void {
  const S = DMG_SMOKE_TEX_PX;
  const [r, g, b] = DMG_SMOKE_RGB;
  paintCanvas(scene, DMG_SMOKE_TEX_KEY, S, S, (ctx) => {
    for (const [dx, dy, rr, a] of DMG_SMOKE_BLOBS) {
      const cx = S / 2 + dx * S;
      const cy = S / 2 + dy * S;
      const R = rr * S;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      grad.addColorStop(0, `rgba(${r},${g},${b},${0.55 * a})`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},${0.32 * a})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
