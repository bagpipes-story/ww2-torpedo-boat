// 見越し点の照準の輪の描き方（v0.13.20）: 海の上（systems/torpedo-marks）と、舵輪・左の丸の下に入った時の上描き（ui/dial-sea）が同じ形を描く。px は画面の 1 px の長さ（海の上は m・HUD は 1）。
// live は撃てる（魚雷がある）・k は合った度合い 0〜1（開いた目盛りが閉じて明るくなる）・a は全体の濃さ。
import { INK_DIM, INK_GOLD } from '../config/hud-ink-config';
import type { HudPen } from './hud-pen';

/** 輪の外の端まで（開いた目盛り。論理 px） */
export const RETICLE_R = 33;

export function drawReticle(p: HudPen, x: number, y: number, px: number, live: boolean, k: number, alpha = 1): void {
  const a = (live ? 0.8 + 0.2 * k : 0.35) * alpha;
  const ink = live ? INK_GOLD : INK_DIM;
  if (k > 0.02) p.arc(x, y, 14 * px, 18 * px, 0, 360, ink, 0.45 * k * alpha, undefined, true);
  p.arc(x, y, 14 * px, (1.8 + 1.2 * k) * px, 0, 360, ink, a);
  p.arc(x, y, 1.6 * px, 3.2 * px, 0, 360, ink, a);
  const r0 = (23 - 5 * k) * px;
  const r1 = (RETICLE_R - 9 * k) * px;
  for (let i = 0; i < 4; i++) {
    const s = i === 1 ? 1 : i === 3 ? -1 : 0;
    const c = i === 0 ? -1 : i === 2 ? 1 : 0;
    p.line(x + s * r0, y + c * r0, x + s * r1, y + c * r1, (2.4 + k) * px, ink, a);
  }
}
