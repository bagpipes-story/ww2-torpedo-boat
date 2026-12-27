// 水と光の絵を GPU へ。作るのは戦闘の演出の絵の 1 本の列（assets/fx-art-queue。火の絵と同じ列）で 1 つずつ。画素は α を掛け終えた色のまま上げ、縮めた絵（mipmap）で遠くの泡がちらつかないようにする。
// Canvas のレンダラーでは作らない（使う側も WebGL の時だけ描く）。
import type Phaser from 'phaser';
import { ART_SEED_SEA, RENDERER_WEBGL } from '../config/sea-art-config';
import { ART_SEED_WATER, FLIP_TEX_H, FLIP_TEX_W, SEA_CREST_KEY, SEA_CREST_PX, SEA_LIT_KEY, STRIP_TEX_H, STRIP_TEX_W, WATER_FLIP_KEY, WATER_STRIP_KEY } from '../config/water-art-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { paintCanvas } from './sea-art';
import { SEA_RELIEF_PX, seaReliefWork } from './sea-relief-shape';
import { flipPlaces, measureTops, waterFlipJobs, type FlipPlaces } from './water-flip-shape';
import { waterNoiseJobs } from './water-noise';
import { waterStripJobs } from './water-strip-shape';

/** こまの置き場所（1 回だけ計算） */
export const FLIP_PLACES: FlipPlaces = flipPlaces();

/** 画素（α を掛け終えた色。2 の累乗）を縮めた絵つきで上げ、鍵を付ける */
function upload(game: Phaser.Game, key: string, w: number, h: number, px: Uint8Array): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const gl = r.gl;
  const tex = r.createTexture2D(0, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT, gl.REPEAT, gl.RGBA, px as unknown as object, w, h, false);
  game.textures.addGLTexture(key, tex);
}

/** 海の面（いつもの海・照らされた海・波頭だけの光）を作る仕事の列。いつもの海の鍵が最後（これがあれば全部できている） */
function* seaWork(game: Phaser.Game): Generator<void> {
  const S = SEA_RELIEF_PX;
  const px = yield* seaReliefWork(ART_SEED_SEA);
  yield;
  if (game.renderer.type === RENDERER_WEBGL) {
    upload(game, SEA_LIT_KEY, S, S, px.lit);
    upload(game, SEA_CREST_KEY, SEA_CREST_PX, SEA_CREST_PX, px.crest);
    yield;
  }
  paintCanvas(game, TEXTURE_KEYS.seaTile, S, S, (ctx) => {
    const img = ctx.createImageData(S, S);
    img.data.set(px.sea);
    ctx.putImageData(img, 0, 0);
  });
}
let seaJob: Generator<void> | null = null;

/** 海の面の仕事を 1 つ進める（もうあれば false） */
export function stepSeaRelief(game: Phaser.Game): boolean {
  if (game.textures.exists(TEXTURE_KEYS.seaTile)) return false;
  seaJob ??= seaWork(game);
  if (!seaJob.next().done) return true;
  seaJob = null;
  return false;
}

/** 海の面の残りを済ませる（海を描く画面の始め。ふつうは Title の間に済んでいる） */
export function ensureSeaRelief(game: Phaser.Game): void {
  while (stepSeaRelief(game)) { /* 残りを続けて */ }
}

/** 水と光の束がもうあるか（WebGL の無い端末では作らない＝いつも「ある」） */
export function hasWaterArt(game: Phaser.Game): boolean {
  return game.renderer?.type !== RENDERER_WEBGL || game.textures.exists(WATER_STRIP_KEY);
}

/** 水と光の束を作る仕事の列（全部で約 70 個・1 つ数 ms。assets/fx-art-queue が進める） */
export function* waterArtWork(game: Phaser.Game): Generator<void> {
  const { noise, jobs } = waterNoiseJobs(ART_SEED_WATER);
  const strip = new Uint8Array(STRIP_TEX_W * STRIP_TEX_H * 4);
  const flip = new Uint8Array(FLIP_TEX_W * FLIP_TEX_H * 4);
  for (const step of [...jobs, ...waterStripJobs(noise, strip), ...waterFlipJobs(noise, FLIP_PLACES, flip), () => measureTops(FLIP_PLACES, flip)]) {
    step();
    yield;
  }
  upload(game, WATER_FLIP_KEY, FLIP_TEX_W, FLIP_TEX_H, flip);
  yield;
  upload(game, WATER_STRIP_KEY, STRIP_TEX_W, STRIP_TEX_H, strip); // 最後（この鍵があれば全部できている）
}
