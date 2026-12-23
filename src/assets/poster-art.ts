// 任務の一枚絵のテクスチャ（v0.13.3。Title の選択画面）: 選んだ時に 1 回だけ Canvas に描く（描き方は assets/poster-paint）。大きい絵は 7 つの仕事に分けて 1 コマに 1 つ
// （選んだ瞬間に止まらない）。持つのは今の 1 枚と切り替わる前の 1 枚（と描いている 1 枚）だけで、Title を出る時に全部消す（1 枚 約 2,000 × 940 px）。
// 札の小さい絵は 1 コマに 1 枚描いて残す（戻って来た時に描き直さない）。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import type { PosterCtx } from '../config/title-poster-types';
import { paintBeamShape } from './poster-fx';
import { POSTER_H, POSTER_W, paintPosterGlow, paintPosterThumb, posterBaseSteps } from './poster-paint';
import { paintCanvas } from './sea-art';

/** 大きい絵の細かさ（論理 1 px あたり。端末の倍率まで・上限 1.3＝メモリ） */
const HERO_K = Math.max(1, Math.min(1.3, RENDER_SCALE));
const GLOW_K = 0.5;
export const POSTER_BEAM_W = 512;
export const POSTER_BEAM_H = 128;
const BEAM_KEY = 'tex-poster-beam';
const SCRIM_KEY = 'tex-poster-scrim';
const PREFIX = 'tex-poster-hero-';

export interface HeroKeys {
  base: string;
  glow: string;
}
export function heroKeys(id: string): HeroKeys {
  return { base: `${PREFIX}${id}-base`, glow: `${PREFIX}${id}-glow` };
}

/** 大きい絵を描く仕事（1 コマに 1 つずつ。描き終わるまで絵は出さない） */
export interface HeroJob {
  id: string;
  left: (() => void)[];
}

/** 任務の一枚絵の仕事 */
export function heroJob(scene: Phaser.Scene, id: string): HeroJob {
  return canvasJob(scene, id, heroKeys(id), (ctx) => posterBaseSteps(ctx, id), (ctx) => paintPosterGlow(ctx, id));
}

/** 大きい絵 1 枚（下の層と光る層）を描く仕事を作る（もう描いてあれば空の仕事。Canvas を作るのも 1 つ目の仕事＝押した瞬間には何も描かない）。Result の一枚絵も使う（v0.13.6） */
export function canvasJob(scene: Phaser.Scene, id: string, k: HeroKeys, steps: (ctx: PosterCtx) => (() => void)[], paintGlow: (ctx: PosterCtx) => void): HeroJob {
  const j: HeroJob = { id, left: [] };
  if (scene.textures.exists(k.base) && scene.textures.exists(k.glow)) return j;
  j.left.push(() => {
    const base = scene.textures.createCanvas(k.base, Math.round(POSTER_W * HERO_K), Math.round(POSTER_H * HERO_K));
    const glow = scene.textures.createCanvas(k.glow, POSTER_W * GLOW_K, POSTER_H * GLOW_K);
    if (!base || !glow) return;
    base.context.scale(HERO_K, HERO_K);
    glow.context.scale(GLOW_K, GLOW_K);
    glow.context.globalCompositeOperation = 'lighter';
    j.left.push(...steps(base.context), () => { paintGlow(glow.context); glow.refresh(); }, () => { base.refresh(); });
  });
  return j;
}

/** 仕事を 1 つ進める（終わっていれば true） */
export function runHeroJob(j: HeroJob): boolean {
  j.left.shift()?.();
  return j.left.length === 0;
}

/** 使っていない大きい絵を消す（keep の任務だけ残す。空なら全部） */
export function dropHeroTextures(scene: Phaser.Scene, keep: readonly string[]): void {
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith(PREFIX) && !keep.some((id) => key.startsWith(`${PREFIX}${id}-`))) scene.textures.remove(key);
  }
}

export function cardTextureKey(id: string, w: number): string {
  return `tex-poster-card-${id}-${Math.round(w)}`;
}

/** 札の小さい絵（w・h は論理 px。端末の倍率で描く） */
export function ensureCardTexture(scene: Phaser.Scene, id: string, w: number, h: number): string {
  const key = cardTextureKey(id, w);
  const k = Math.max(1, RENDER_SCALE);
  paintCanvas(scene, key, Math.ceil(w * k), Math.ceil(h * k), (ctx) => paintPosterThumb(ctx, id, Math.ceil(w * k), Math.ceil(h * k)));
  return key;
}

/** 探照灯の光（左の中央が根元。画面で回す） */
export function ensureBeamTexture(scene: Phaser.Scene): string {
  paintCanvas(scene, BEAM_KEY, POSTER_BEAM_W, POSTER_BEAM_H, (ctx) => {
    ctx.translate(0, POSTER_BEAM_H / 2);
    ctx.globalCompositeOperation = 'lighter';
    paintBeamShape(ctx, POSTER_BEAM_W, POSTER_BEAM_H / 2 - 2, 1);
  });
  return BEAM_KEY;
}

/** 字を読ませるための暗がり（左の列・上の段・下の段） */
export function ensureScrimTexture(scene: Phaser.Scene): string {
  const w = 396;
  const h = 180;
  paintCanvas(scene, SCRIM_KEY, w, h, (ctx) => {
    const band = (x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, number])[]): void => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      for (const [t, a] of stops) g.addColorStop(t, `rgba(3,7,14,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    band(0, 0, w * 0.56, 0, [[0, 0.86], [0.5, 0.7], [0.8, 0.32], [1, 0]]);
    band(0, 0, 0, h * 0.27, [[0, 0.66], [0.6, 0.34], [1, 0]]);
    band(0, h, 0, h * 0.58, [[0, 0.95], [0.5, 0.78], [0.8, 0.34], [1, 0]]);
  });
  return SCRIM_KEY;
}
