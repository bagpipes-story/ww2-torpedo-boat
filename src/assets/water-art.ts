// 水と光の絵を GPU へ。作るのは戦闘の演出の絵の 1 本の列（assets/fx-art-queue。火の絵と同じ列）で 1 つずつ。画素は α を掛け終えた色のまま上げ、縮めた絵（mipmap）で遠くの泡がちらつかないようにする。
// Canvas のレンダラーでは作らない（使う側も WebGL の時だけ描く）。
import type Phaser from 'phaser';
import { ART_SEED_SEA, RENDERER_WEBGL } from '../config/sea-art-config';
import { ART_SEED_WATER, FLIP_TEX_H, FLIP_TEX_W, SEA_RELIEF_KEYS, STRIP_TEX_H, STRIP_TEX_W, WATER_FLIP_KEY, WATER_STRIP_KEY } from '../config/water-art-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { seaPipesReady } from '../systems/sea-pen';
import { paintCanvas } from './sea-art';
import { SEA_RELIEF_PX, seaReliefWork } from './sea-relief-shape';
import { flipPlaces, measureTops, waterFlipJobs, type FlipPlaces } from './water-flip-shape';
import { waterNoiseJobs } from './water-noise';
import { waterStripJobs } from './water-strip-shape';

/** こまの置き場所（1 回だけ計算） */
export const FLIP_PLACES: FlipPlaces = flipPlaces();

/** 画素（α を掛け終えた色。2 の累乗）を縮めた絵つきで上げ、鍵を付ける。small が偽なら縮めた絵を読まない（画面いっぱいに塗る海は、使う側がズームで絵を選ぶ＝読む仕事が半分） */
function upload(game: Phaser.Game, key: string, w: number, h: number, px: Uint8Array, small = true): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const gl = r.gl;
  const tex = r.createTexture2D(0, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR, gl.REPEAT, gl.REPEAT, gl.RGBA, px as unknown as object, w, h, false);
  game.textures.addGLTexture(key, tex);
}

/** 1 辺 n px の絵を半分に（2 × 2 px の平均） */
function halve(px: Uint8Array, n: number): Uint8Array {
  const m = n >> 1;
  const out = new Uint8Array(m * m * 4);
  for (let y = 0; y < m; y++) {
    for (let x = 0; x < m * 4; x++) {
      const i = (y * 2 * n + (x >> 2) * 2) * 4 + (x & 3);
      out[y * m * 4 + x] = (px[i]! + px[i + 4]! + px[i + n * 4]! + px[i + n * 4 + 4]! + 2) >> 2;
    }
  }
  return out;
}

/** 海の面（起伏の絵と、編成の画面の海図・Canvas のためのいつもの海）を作る仕事の列。いつもの海の鍵が最後（これがあれば全部できている） */
function* seaWork(game: Phaser.Game): Generator<void> {
  const S = SEA_RELIEF_PX;
  const px = yield* seaReliefWork(ART_SEED_SEA);
  yield;
  if (game.renderer.type === RENDERER_WEBGL) {
    let relief = px.relief;
    for (let k = 0; k < SEA_RELIEF_KEYS.length; k++) {
      if (k > 0) relief = halve(relief, S >> (k - 1));
      upload(game, SEA_RELIEF_KEYS[k]!, S >> k, S >> k, relief, false);
      yield;
    }
    yield;
  }
  const full = document.createElement('canvas');
  full.width = full.height = S;
  const ctx = full.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  img.data.set(px.sea);
  ctx.putImageData(img, 0, 0);
  yield;
  const T = seaPipesReady() ? S / 2 : S; // 戦闘の海は起伏の絵で描く＝こちらは編成の画面の海図だけ（半分の細かさで足りる。GPU と canvas の 8 MB を節約）
  paintCanvas(game, TEXTURE_KEYS.seaTile, T, T, (c) => c.drawImage(full, 0, 0, T, T));
  full.width = full.height = 1;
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

/** 海の面を待つ口（編成の画面。1 回に budgetMs まで進めて、できれば真） */
export function seaReliefWait(game: Phaser.Game, budgetMs: number): () => boolean {
  return () => {
    const t0 = performance.now();
    while (stepSeaRelief(game)) if (performance.now() - t0 >= budgetMs) return false;
    return true;
  };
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
