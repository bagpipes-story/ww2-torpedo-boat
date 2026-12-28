// 火の絵の束（v0.13.16）: 爆発・煙・砲口・炎のコマ送りを起動の後に少しずつ計算して、2 枚のテクスチャに詰める（絵のファイルなし＝CLAUDE.md §2 アート）。
// 重さ（§7）: 全部で約 0.6 秒かかる＝1 コマで作ると止まって見える。水と光の絵と同じ 1 本の列（assets/fx-art-queue）が画面の裏で 1 コマ分ずつ進める（ここは仕事の列 fireArtWork だけ）。テクスチャはページの間残る。
// 束 A: 爆発 2 形 × 18 コマ（4 段目の右の空きと炎の段の右の空きに、海の上で燃える油の面 10 コマ）・炎 3 形 × 12 コマ。束 B: 大砲の砲口 4 形 × 12 コマ・煙の玉 4 形 × 8 コマ・油の膜と光と焦げと機銃と破片。
// 空き: 束 A の炎の段の右端 32 × 128 px、束 B の砲口の 5 段目の右 400 × 120 px と一番下の段の右 750 × 128 px（新しい枠はそこへ）。
// 画素は「掛け済みの α」（煙は下を隠し、炎と光は足される）＝1 つの重ね方（NORMAL）で両方が出る＝重ね方の切り替えで描画の束が割れない。GPU へはそのまま渡す（pma false）。
// Canvas の描画（WebGL の無い端末）はこの形を持てないので、光を α に直して渡す（toStraight）。
import type Phaser from 'phaser';
import {
  BLAST_N, BLAST_PX, CHUNK_N, CHUNK_PX, FIRE_A_H, FIRE_A_W, FIRE_B_H, FIRE_B_W, FIRE_SEEDS, FIRE_TEX_A, FIRE_TEX_B, FLAME_H, FLAME_N, FLAME_W, GLOW_PX, MG_H, MG_N, MG_W, MUZZLE_H, MUZZLE_N,
  MUZZLE_W, OIL_N, OIL_PX, PATCH_H, PATCH_N, PATCH_W, SMOKE_N, SMOKE_PX, SOOT_N, SOOT_PX,
} from '../config/fire-art-config';
import { simulateBlast } from './fire-blast-sim';
import { chunkPixels, glowPixels, oilPixels, sootPixels } from './fire-bits-shape';
import { simulateFlame } from './fire-flame-sim';
import { simulateMg, simulateMuzzle } from './fire-muzzle-sim';
import { simulatePatch } from './fire-patch-sim';
import { simulateSmoke } from './fire-smoke-sim';

const names = (p: string, vs: number, n: number): string[][] => Array.from({ length: vs }, (_, v) => Array.from({ length: n }, (_u, f) => `${p}${v}-${f}`));
/** 枠の名（[形][コマ]。毎フレーム字を作らない） */
export const BLAST_FRAMES = names('b', FIRE_SEEDS.blast.length, BLAST_N);
export const SMOKE_FRAMES = names('s', FIRE_SEEDS.smoke.length, SMOKE_N);
export const MUZZLE_FRAMES = names('m', FIRE_SEEDS.muzzle.length, MUZZLE_N);
export const MG_FRAMES = names('g', FIRE_SEEDS.mg.length, MG_N);
export const FLAME_FRAMES = names('f', FIRE_SEEDS.flame.length, FLAME_N);
export const CHUNK_FRAMES = names('c', 1, CHUNK_N)[0]!;
export const OIL_FRAMES = names('o', 1, OIL_N)[0]!;
/** 海の上で燃える油の面（輪）・船体の命中の焦げ */
export const PATCH_FRAMES = names('p', 1, PATCH_N)[0]!;
export const SOOT_FRAMES = names('k', 1, SOOT_N)[0]!;
export const FRAME_GLOW = 'glow';

/** 詰める先の 1 枚 */
interface Sheet {
  readonly key: string;
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  readonly frames: [string, number, number, number, number][];
  /** 棚詰めの今の点と、棚の高さ */
  x: number;
  y: number;
  row: number;
}
const sheet = (key: string, w: number, h: number): Sheet => ({ key, w, h, px: new Uint8Array(w * h * 4), frames: [], x: 0, y: 0, row: 0 });

/** 次の棚へ */
function shelf(s: Sheet): void {
  if (s.x === 0) return;
  s.y += s.row;
  s.row = 0;
  s.x = 0;
}

/** 1 枚を決まった点に写す */
function place(s: Sheet, name: string, x: number, y: number, w: number, h: number, px: Uint8ClampedArray): void {
  s.frames.push([name, x, y, w, h]);
  for (let r = 0; r < h; r++) s.px.set(px.subarray(r * w * 4, (r + 1) * w * 4), ((y + r) * s.w + x) * 4);
}

/** 1 枚置く（左から右へ・足りなければ次の棚へ） */
function put(s: Sheet, name: string, w: number, h: number, px: Uint8ClampedArray): void {
  if (s.x + w > s.w) shelf(s);
  if (s.y + h > s.h) throw new Error(`fire atlas ${s.key}: no room for ${name}`);
  place(s, name, s.x, s.y, w, h, px);
  s.x += w;
  s.row = Math.max(s.row, h);
}

/** 仕事の列（1 回の next が 1 コマ分） */
function* paintA(s: Sheet): Generator<void> {
  for (let v = 0; v < BLAST_FRAMES.length; v++) yield* simulateBlast(FIRE_SEEDS.blast[v]!, (f, px) => put(s, BLAST_FRAMES[v]![f]!, BLAST_PX, BLAST_PX, px));
  const [ax, ay] = [s.x, s.y]; // 爆発の最後の段の空き（2 段に分けて使う）
  shelf(s);
  for (let v = 0; v < FLAME_FRAMES.length; v++) yield* simulateFlame(FIRE_SEEDS.flame[v]!, FLAME_W, FLAME_H, FLAME_N, (f, px) => put(s, FLAME_FRAMES[v]![f]!, FLAME_W, FLAME_H, px));
  const cols = Math.floor((s.w - ax) / PATCH_W);
  yield* simulatePatch(FIRE_SEEDS.patch[0], (f, px) => {
    if (f < cols * 2) place(s, PATCH_FRAMES[f]!, ax + (f % cols) * PATCH_W, ay + Math.floor(f / cols) * PATCH_H, PATCH_W, PATCH_H, px);
    else put(s, PATCH_FRAMES[f]!, PATCH_W, PATCH_H, px);
  });
}

function* paintB(s: Sheet): Generator<void> {
  for (let v = 0; v < MUZZLE_FRAMES.length; v++) yield* simulateMuzzle(FIRE_SEEDS.muzzle[v]!, (f, px) => put(s, MUZZLE_FRAMES[v]![f]!, MUZZLE_W, MUZZLE_H, px));
  shelf(s);
  for (let v = 0; v < SMOKE_FRAMES.length; v++) yield* simulateSmoke(FIRE_SEEDS.smoke[v]!, SMOKE_PX, SMOKE_N, (f, px) => put(s, SMOKE_FRAMES[v]![f]!, SMOKE_PX, SMOKE_PX, px));
  shelf(s);
  for (let f = 0; f < OIL_N; f++) {
    put(s, OIL_FRAMES[f]!, OIL_PX, OIL_PX, oilPixels(OIL_PX, 70 + f));
    yield;
  }
  put(s, FRAME_GLOW, GLOW_PX, GLOW_PX, glowPixels(GLOW_PX));
  // 小さい絵は 2 段に積む（機銃 56 px × 2・焦げと破片）
  const x0 = s.x;
  for (let v = 0; v < MG_FRAMES.length; v++) yield* simulateMg(FIRE_SEEDS.mg[v]!, (f, px) => place(s, MG_FRAMES[v]![f]!, x0 + (v * (MG_N / 2) + (f >> 1)) * MG_W, s.y + (f & 1) * MG_H, MG_W, MG_H, px));
  const x1 = x0 + MG_FRAMES.length * (MG_N / 2) * MG_W;
  for (let f = 0; f < SOOT_N; f++) place(s, SOOT_FRAMES[f]!, x1 + f * SOOT_PX, s.y, SOOT_PX, SOOT_PX, sootPixels(SOOT_PX, 80 + f));
  for (let f = 0; f < CHUNK_N; f++) place(s, CHUNK_FRAMES[f]!, x1 + f * CHUNK_PX, s.y + SOOT_PX, CHUNK_PX, CHUNK_PX, chunkPixels(CHUNK_PX, 60 + f));
  yield;
}

/** Canvas 用: 掛け済みの α → 真っ直ぐな α（光だけの所は明るさを α に） */
function toStraight(src: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const a = Math.max(src[i]!, src[i + 1]!, src[i + 2]!, src[i + 3]!);
    if (a === 0) continue;
    const k = 255 / a;
    out[i] = src[i]! * k;
    out[i + 1] = src[i + 1]! * k;
    out[i + 2] = src[i + 2]! * k;
    out[i + 3] = a;
  }
  return out;
}

/** GPU へ 1 回だけ渡す（掛け済みの α のまま・縮んだ絵つき） */
function upload(game: Phaser.Game, s: Sheet): void {
  const tm = game.textures;
  const gl = (game.renderer as Partial<Phaser.Renderer.WebGL.WebGLRenderer>).gl;
  let tex: Phaser.Textures.Texture | null;
  if (gl) {
    tex = tm.addUint8Array(s.key, s.px, s.w, s.h);
    const g = tex?.source[0]?.glTexture as Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null | undefined;
    if (g) {
      g.pma = false;
      g.update(s.px as unknown as HTMLImageElement, s.w, s.h, false, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, g.format);
    }
  } else {
    const cv = tm.createCanvas(s.key, s.w, s.h);
    if (cv) {
      const img = cv.context.createImageData(s.w, s.h);
      img.data.set(toStraight(s.px));
      cv.context.putImageData(img, 0, 0);
      cv.refresh();
    }
    tex = cv;
  }
  if (tex) for (const [n, x, y, w, h] of s.frames) tex.add(n, 0, x, y, w, h);
}

/** 火の束がもうあるか */
export function hasFireArt(game: Phaser.Game): boolean {
  return game.textures.exists(FIRE_TEX_A) && game.textures.exists(FIRE_TEX_B);
}

/** 火の束を作る仕事の列（1 回の next が 1 コマ分。assets/fx-art-queue が進める） */
export function* fireArtWork(game: Phaser.Game): Generator<void> {
  for (const [s, paint] of [[sheet(FIRE_TEX_A, FIRE_A_W, FIRE_A_H), paintA], [sheet(FIRE_TEX_B, FIRE_B_W, FIRE_B_H), paintB]] as const) {
    yield* paint(s);
    yield;
    upload(game, s);
    yield;
  }
}
