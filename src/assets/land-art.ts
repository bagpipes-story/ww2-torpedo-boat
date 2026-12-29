// 陸の絵のテクスチャ（v0.13.17。焼くのは assets/land-bake・割り方は land-tiles）: 切れごとに 1 枚。外のファイルなし（コードで描く絵＝CLAUDE.md §2 アート）。
// 重さ（§7）: 1 つの任務で約 4 秒の計算（このサンドボックスの Chromium）＝選択画面と出撃準備の画面の裏で、コマの余りに少しずつ焼く（assets/mission-art。prepareLand → stepLand）。急いで出撃した時は任務の中で自艇に近い切れから
// 焼き続け、できるまでは土地の平均の色の塗り（landFillKey）が出る＝どの道でも長く止まらない。やり直しは焼き直さない（砲台のある任務は、砲の場所が夜ごとに違うので新しい夜の分を焼く）。別の任務の絵と仕事は捨てる（任務でない画面は dropLand）。
import type Phaser from 'phaser';
import { DARK_SHORE_LIGHT } from '../config/land-dark-shore-config';
import { LAND_BANDS, LAND_FILL_EDGE_M, LAND_FILL_TEX, LAND_LEAN_SCALE, LAND_RES, LAND_VIEW_M } from '../config/land-art-config';
import { RENDER_SCALE } from '../config/game-config';
import { LandBaker } from './land-bake';
import { LandLooks } from './land-looks';
import { lerp, smooth, wrapDx } from './land-noise';
import { darkBand, darkPixels, darkTile } from './land-dark-shore';
import { landShores, type LandShore, type LandSource } from './land-source';
import type { LandPixels } from './land-sprite';
import { LAND_HALF, LAND_KEY_PREFIX, landScale, landTiles, tileGapX, type LandTile } from './land-tiles';
import { paintCanvas } from './sea-art';

export interface LandSet { readonly shore: LandShore; readonly tiles: readonly LandTile[] }
/** 自艇の位置（近い切れから焼く） */
export interface LandEye { readonly x: number; readonly y: number }

interface Work { readonly shore: LandShore; readonly tile: LandTile; readonly baker: LandBaker }
interface Job { readonly id: string; readonly sets: readonly LandSet[]; readonly todo: Work[]; now: Work | null; gen: Generator<void> | null; eye: LandEye }
let job: Job | null = null;
const LEAN = RENDER_SCALE < LAND_LEAN_SCALE;

/** 切れまでの遠さ m（0 は見えている所） */
function far(w: Work, eye: LandEye): number {
  const { q } = w.tile, { y, sign } = w.shore;
  const near = y + sign * q.d0, deep = y + sign * (q.d0 + q.dM);
  const [lo, hi] = [Math.min(near, deep), Math.max(near, deep)];
  return tileGapX(w.tile, w.shore, eye.x, LAND_VIEW_M[0]) + Math.max(0, lo - eye.y - LAND_VIEW_M[1], eye.y - LAND_VIEW_M[1] - hi);
}

/** 任務の陸の仕事を用意する（同じ任務なら続きから）。ほかの任務の絵と仕事は捨てる */
export function prepareLand(scene: Phaser.Scene, s: LandSource): readonly LandSet[] {
  const shores = landShores(s), id = shores.map((q) => q.key).join('|');
  const { textures } = scene;
  if (job?.id !== id) {
    const tiles = landTiles(shores, LEAN), px0 = LAND_RES[landScale(shores, LEAN)][0].px;
    const sets = shores.map((shore, k) => ({ shore, tiles: tiles[k]! }));
    const todo = sets.flatMap(({ shore, tiles: list }) => {
      const baker = new LandBaker(shore, px0);
      return list.map((tile) => ({ shore, tile, baker }));
    });
    job = { id, sets, todo, now: null, gen: null, eye: s.playerStart ?? { x: 0, y: 0 } };
    for (const key of textures.getTextureKeys()) if (key.startsWith(LAND_KEY_PREFIX)) textures.remove(key);
  }
  return job.sets;
}
/** 陸の絵と仕事を下ろす（任務でない画面） */
export function dropLand(scene: Phaser.Scene): void {
  job = null;
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith(LAND_KEY_PREFIX)) scene.textures.remove(key);
}
export const landReady = (scene: Phaser.Scene, key: string): boolean => scene.textures.exists(key);
/** 岸（north か南）の x0〜x1 の手前の段が全部焼けているか（壕と崖の絵は、後ろの林と一緒に出す） */
export function landReadyOver(scene: Phaser.Scene, north: boolean, x0: number, x1: number): boolean {
  const set = job?.sets.find((q) => q.shore.north === north);
  return set !== undefined && set.tiles.every((t) => t.band !== 0 || t.q.x0 > x1 || t.q.x0 + t.q.wM < x0 || landReady(scene, t.key));
}
/** 見えている切れがまだ残っているか（eye を省けば前の位置から） */
export function landWanting(eye?: LandEye): boolean {
  if (job === null) return false;
  const e = eye ?? job.eye;
  return (job.now !== null && far(job.now, e) <= 0) || job.todo.some((w) => far(w, e) <= 0);
}

/** 黒い尾根の影の絵の鍵（背に岸の規則のある岸だけ。systems/land-dark） */
export const landDarkKey = (sh: LandShore): string => darkTile(sh).key;
function canvasOf(o: LandPixels): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = o.w;
  canvas.height = o.h;
  canvas.getContext('2d')!.putImageData(new ImageData(o.px as Uint8ClampedArray<ArrayBuffer>, o.w, o.h), 0, 0);
  return canvas;
}
/** 1 枚を焼いて送る（送るのも 1 仕事） */
function* make(scene: Phaser.Scene, w: Work): Generator<void> {
  yield* w.baker.prepare();
  const { dark } = w.baker.plan, dk = dark ? landDarkKey(w.shore) : '';
  if (dark && !scene.textures.exists(dk)) {
    const canvas = canvasOf(yield* darkPixels(w.shore, dark));
    yield;
    if (!scene.textures.exists(dk)) scene.textures.addCanvas(dk, canvas);
    yield;
  }
  const o: LandPixels = yield* w.baker.tile(w.tile);
  const canvas = canvasOf(o);
  yield;
  if (w.tile.half && !scene.textures.exists(w.tile.key + LAND_HALF)) { // 2 × 2 画素の平均
    const half = document.createElement('canvas');
    half.width = Math.ceil(o.w / 2);
    half.height = Math.ceil(o.h / 2);
    half.getContext('2d')!.drawImage(canvas, 0, 0, o.w / 2, o.h / 2);
    scene.textures.addCanvas(w.tile.key + LAND_HALF, half);
    yield;
  }
  if (!scene.textures.exists(w.tile.key)) scene.textures.addCanvas(w.tile.key, canvas);
  yield;
}
/** 次に焼く切れを選ぶ（自艇に近い順） */
function pick(scene: Phaser.Scene, j: Job): void {
  let at = 0, best = Infinity;
  for (let i = 0; i < j.todo.length; i++) {
    const { tile, shore } = j.todo[i]!;
    const d = far(j.todo[i]!, j.eye) + 0.25 * tileGapX(tile, shore, j.eye.x, 0) + 400 * tile.band; // 見えている中では、自艇の正面の手前の段から
    if (d < best) { best = d; at = i; }
  }
  j.now = j.todo.splice(at, 1)[0] ?? null;
  j.gen = j.now ? make(scene, j.now) : null;
}

/** 約 ms ミリ秒ぶん焼く（0 なら 1 切れだけ）。eye があればその近くから。仕事が無ければ何もせず false */
export function stepLand(scene: Phaser.Scene, ms: number, eye?: LandEye): boolean {
  if (job === null) return false;
  if (eye) job.eye = eye;
  const t0 = performance.now();
  do {
    if (job.gen === null) {
      if (job.todo.length === 0) return false;
      pick(scene, job);
    }
    if (job.gen!.next().done) job.gen = job.now = null;
  } while (performance.now() - t0 < ms);
  return true;
}
/** 任務の開始に続けて: 見えている切れがそろうか、ms に達するまで */
export function startLand(scene: Phaser.Scene, ms: number, eye: LandEye): void {
  const t0 = performance.now();
  while (landWanting(eye) && performance.now() - t0 < ms) stepLand(scene, 4, eye);
}

/** 焼けるまでの塗り: 横は岸の 1 周・縦は手前の段の奥行き（波打ち際はぼけて溶ける。奥の段は一番奥の行） */
export function landFillKey(scene: Phaser.Scene, sh: LandShore): string {
  const key = `${LAND_KEY_PREFIX}${sh.key}-fill`;
  if (scene.textures.exists(key)) return key;
  const [w, h] = LAND_FILL_TEX, [d0, d1] = LAND_BANDS[0];
  const looks = new LandLooks(sh.place, sh.period);
  paintCanvas(scene, key, w, h, (ctx) => {
    const img = ctx.createImageData(w, h);
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w) * sh.period, [k, t] = looks.mixAt(x);
      let open = 1;
      for (const g of sh.gaps) open = Math.min(open, smooth(40, 230, Math.abs(wrapDx(x - (g.x0 + g.x1) / 2, sh.period)) - (g.x1 - g.x0) / 2));
      const [a, b] = [looks.looks[0]!.avg, looks.looks[k]!.avg];
      for (let j = 0; j < h; j++) {
        const d = d0 + (((sh.sign > 0 ? j : h - 1 - j) + 0.5) / h) * (d1 - d0), o = (j * w + i) * 4;
        const k = sh.dark ? 1 - (1 - DARK_SHORE_LIGHT) * darkBand(d - 12) : 1;
        for (let c = 0; c < 3; c++) img.data[o + c] = lerp(a[c]!, b[c]!, t) * k;
        img.data[o + 3] = 255 * open * smooth(LAND_FILL_EDGE_M[0], LAND_FILL_EDGE_M[1], d);
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  return key;
}
