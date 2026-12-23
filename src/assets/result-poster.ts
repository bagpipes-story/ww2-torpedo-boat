// Result の一枚絵のテクスチャ（v0.13.6）: 鍵は Title の大きい絵と同じ頭（tex-poster-hero-）＝ Title の絵を触らず、dropHeroTextures(scene, []) で一緒に消える。
import type Phaser from 'phaser';
import type { ResultSceneKind } from '../core/result-scene-kind';
import { canvasJob, type HeroJob } from './poster-art';
import { paintCanvas } from './sea-art';
import { paintResultGlow, resultBaseSteps, type ResultSceneOpts } from './result-art';

export const RESULT_HERO_BASE = 'tex-poster-hero-result-base';
export const RESULT_HERO_GLOW = 'tex-poster-hero-result-glow';

export function resultHeroJob(scene: Phaser.Scene, id: string, kind: ResultSceneKind, o: ResultSceneOpts): HeroJob {
  return canvasJob(scene, 'result', { base: RESULT_HERO_BASE, glow: RESULT_HERO_GLOW }, (ctx) => resultBaseSteps(ctx, id, kind, o), (ctx) => paintResultGlow(ctx, id, kind, o));
}

/** 字を読ませるための暗がり（396 × 180 を画面いっぱいに伸ばす）。未達は中ほどを少し濃く */
export function ensureResultScrim(scene: Phaser.Scene, achieved: boolean): string {
  const key = achieved ? 'tex-result-scrim-a' : 'tex-result-scrim-u';
  const w = 396;
  const h = 180;
  paintCanvas(scene, key, w, h, (ctx) => {
    const band = (x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, number])[]): void => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      for (const [t, a] of stops) g.addColorStop(t, `rgba(3,7,14,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    band(0, 0, w * 0.64, 0, achieved ? [[0, 0.8], [0.45, 0.62], [0.78, 0.24], [1, 0]] : [[0, 0.8], [0.45, 0.6], [0.78, 0.22], [1, 0]]);
    band(0, 0, 0, (h * 150) / 720, [[0, 0.5], [1, 0]]);
    band(0, h, 0, (h * 430) / 720, [[0, 0.94], [0.5, 0.74], [0.85, 0.24], [1, 0]]);
  });
  return key;
}
