// 空襲下の退避（v0.6.11 IP2 の U11。jp_03）の岩の絵のテクスチャ: 陰「屋我地の陰（東）」・壕の口・海の中の斜路の 3 枚（v0.13.17 で陸の絵と同じ光の立体に描き直した。画素は assets/evac-cover-paint・evac-cave-paint）。
// 重さ（§7）: 3 枚で 0.5 秒ほどの計算＝出撃準備の画面の裏で少しずつ作り（assets/mission-art。prepareEvacArt → stepEvacArtPrep）、急いで出撃した時は任務の中で続きを作る（systems/evac-terrain の grow）。ページの間残る（やり直しは描かない）。
// systems/evac-terrain が Image で置く（毎フレームは画像の描画だけ）。乱れは絵だけの SeededRng（EVAC_ART_SEED。ゲームの乱数とは別）。
import type Phaser from 'phaser';
import { CAVE_ART_HALF_W_M, CAVE_ART_UP_M, COVER_ART_HALF_W_M, COVER_ART_LAND_M, EVAC_ART_PX_PER_M, EVAC_CAVE_PX_PER_M } from '../config/evac-art-config';
import { EVAC_RAMP_SEA_M, EVAC_RAMP_W_M, evacCaveMouthY } from '../config/evac-config';
import { SHELTER_CAVE } from '../core/evac-data';
import { paintCave, paintSlip } from './evac-cave-paint';
import { paintCover } from './evac-cover-paint';
import type { LandPixels } from './land-sprite';

/** 置く時の左上（世界の m）と画像の大きさ */
export interface EvacArtPlacement {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}
/** 隠れ場所（core/evac-data の記録が形で満たす） */
export interface EvacShelterView { readonly id: string; readonly x: number; readonly y: number; readonly kind: number }
type Paint = Generator<void, LandPixels>;

/** 作りかけの絵（1 枚ずつ）。塗り終えたら canvas に持ち、次の 1 切れで GPU へ送る */
let work: { readonly key: string; readonly gen: Paint; canvas: HTMLCanvasElement | null } | null = null;

/** 1 つ進める。できたらテクスチャにして真 */
function carryOn(scene: Phaser.Scene, { place: { key }, make }: EvacArt): boolean {
  if (scene.textures.exists(key)) return true;
  if (work?.key !== key) work = { key, gen: make(), canvas: null };
  if (work.canvas) { // 空の絵を送ってから描き直さない（送るのは 1 回だけ）
    scene.textures.addCanvas(key, work.canvas);
    work = null;
    return true;
  }
  const r = work.gen.next();
  if (!r.done) return false;
  const { w, h, px } = r.value, c = (work.canvas = document.createElement('canvas'));
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  return false;
}

/** 岩の絵の鍵: 陰は隠れ場所の id ごと、壕と斜路は 3 つの壕で同じ 1 枚 */
const EVAC_KEY_PREFIX = 'tex-evac-art-';
const COVER_ART_KEY = `${EVAC_KEY_PREFIX}cover-`;
const CAVE_ART_KEY = `${EVAC_KEY_PREFIX}cave`;
const SLIP_ART_KEY = `${EVAC_KEY_PREFIX}slip`;
export interface EvacArt { readonly place: EvacArtPlacement; readonly make: () => Paint }

/** 陰の絵。cx は陰の点の x、sy は陰の点の y（岸の線 y 0 から） */
const coverArt = (id: string, cx: number, sy: number): EvacArt => ({ place: { key: COVER_ART_KEY + id, x: cx - COVER_ART_HALF_W_M, y: -COVER_ART_LAND_M, scale: 1 / EVAC_ART_PX_PER_M }, make: () => paintCover(sy) });
/** 壕の口の周りの岩と木・陸の側の斜路。mx は壕の x、h は岸の線の y */
const caveArt = (mx: number, h: number): EvacArt => ({ place: { key: CAVE_ART_KEY, x: mx - CAVE_ART_HALF_W_M, y: evacCaveMouthY(h) - CAVE_ART_UP_M, scale: 1 / EVAC_CAVE_PX_PER_M }, make: paintCave });
/** 海の中の斜路（隠れ場所の点の少し海側から岸の線まで） */
const slipArt = (mx: number, sy: number, h: number): EvacArt => ({ place: { key: SLIP_ART_KEY, x: mx - EVAC_RAMP_W_M / 2 - 6, y: sy - EVAC_RAMP_SEA_M, scale: 1 / EVAC_CAVE_PX_PER_M }, make: () => paintSlip(h - sy + EVAC_RAMP_SEA_M) });

/** 隠れ場所の絵の一覧（h は南の岸の線の y） */
export function evacArts(shelters: readonly EvacShelterView[], h: number): { readonly covers: EvacArt[]; readonly caves: EvacArt[]; readonly slips: EvacArt[] } {
  const caves = shelters.filter((s) => s.kind === SHELTER_CAVE);
  return { covers: shelters.filter((s) => s.kind !== SHELTER_CAVE).map((s) => coverArt(s.id, s.x, s.y)), caves: caves.map((s) => caveArt(s.x, h)), slips: caves.map((s) => slipArt(s.x, s.y, h)) };
}
export const evacArtReady = (scene: Phaser.Scene, a: EvacArt): boolean => scene.textures.exists(a.place.key);

let pending: EvacArt[] = [];
/** 今夜の隠れ場所の絵を仕事に積む: 壕と斜路 → 陰。隠れ場所の無い任務は空で、前の絵と作りかけを捨てる */
export function prepareEvacArt(scene: Phaser.Scene, shelters: readonly EvacShelterView[] | undefined, h: number): void {
  const a = shelters ? evacArts(shelters, h) : null;
  pending = a ? [...a.caves.slice(0, 1), ...a.slips.slice(0, 1), ...a.covers] : [];
  if (a) return;
  work = null;
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith(EVAC_KEY_PREFIX)) scene.textures.remove(key);
}
/** 約 ms ミリ秒ぶん作る（0 なら 1 切れだけ）。仕事が無ければ false */
export function stepEvacArtPrep(scene: Phaser.Scene, ms: number): boolean {
  if (pending.length === 0) return false;
  const t0 = performance.now();
  do if (carryOn(scene, pending[0]!)) pending.shift();
  while (pending.length > 0 && performance.now() - t0 < ms);
  return true;
}
