// 空襲下の退避（v0.6.11 IP2 の U11。jp_03）の岩の絵のテクスチャ: 陰「屋我地の陰（東）」（assets/evac-cover-paint）と、壕ごとに違う魚雷艇ドック 3 枚・その坑口の屋根 3 枚・海の中の斜路・台車（v0.13.17 IP1。assets/evac-dock-*）。
// 重さ（§7）: 全部で 0.8 秒ほどの計算・GPU 約 5.9 MB（陰 3.3・ドック 2.6〔縮んだ絵こみ〕。前は 4.4）＝出撃準備の画面の裏で少しずつ作り（assets/mission-art。prepareEvacArt → stepEvacArtPrep）、急いで出撃した時は任務の中で続きを作る（systems/evac-terrain の grow）。ページの間残る（やり直しは描かない）。
// systems/evac-terrain が Image で置く（毎フレームは画像の描画だけ）。乱れは絵だけの SeededRng（EVAC_ART_SEED。ゲームの乱数とは別）。
import type Phaser from 'phaser';
import { COVER_ART_HALF_W_M, COVER_ART_LAND_M, EVAC_ART_PX_PER_M } from '../config/evac-art-config';
import { EVAC_RAMP_SEA_M } from '../config/evac-config';
import { CRADLE_PX_PER_M, DOCK_ART_HALF_W_M, DOCK_ART_SEA_M, DOCK_PX_PER_M, DOCK_SLIP_HALF_W_M, DOCK_SLIP_LEN_M, PORTAL } from '../config/evac-dock-art-config';
import { SHELTER_CAVE } from '../core/evac-data';
import { paintCover } from './evac-cover-paint';
import { paintCradle } from './evac-dock-cradle';
import { dropDockRoofs, paintDock, paintDockRoof } from './evac-dock-paint';
import { paintDockSlip } from './evac-dock-track';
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

/** 大きさが 2 の累乗の絵（ドックの全部）は、縮んだ絵を使い、縁を反対側へ回さない: 見張りの引いた画面で枕木やレールがちらつかない */
function shrinkable(scene: Phaser.Scene, tex: Phaser.Textures.Texture | null, c: HTMLCanvasElement): void {
  const gl = (scene.game.renderer as Partial<Phaser.Renderer.WebGL.WebGLRenderer>).gl, g = tex?.source[0]?.glTexture as Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper | null | undefined;
  if (!gl || !g || (c.width & (c.width - 1)) !== 0 || (c.height & (c.height - 1)) !== 0) return;
  g.update(c, c.width, c.height, g.flipY, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, g.format);
}
/** 1 つ進める。できたらテクスチャにして真 */
function carryOn(scene: Phaser.Scene, { place: { key }, make }: EvacArt): boolean {
  if (scene.textures.exists(key)) return true;
  if (work?.key !== key) work = { key, gen: make(), canvas: null };
  if (work.canvas) { // 空の絵を送ってから描き直さない（送るのは 1 回だけ）
    shrinkable(scene, scene.textures.addCanvas(key, work.canvas), work.canvas);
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

/** 岩の絵の鍵: 陰は隠れ場所の id ごと、ドックと屋根は壕の順ごと、海の中の斜路と台車は 3 つの壕で同じ 1 枚 */
const EVAC_KEY_PREFIX = 'tex-evac-art-';
const COVER_ART_KEY = `${EVAC_KEY_PREFIX}cover-`;
const DOCK_ART_KEY = `${EVAC_KEY_PREFIX}dock-`;
const ROOF_ART_KEY = `${EVAC_KEY_PREFIX}roof-`;
const SLIP_ART_KEY = `${EVAC_KEY_PREFIX}slip`;
const CRADLE_ART_KEY = `${EVAC_KEY_PREFIX}cradle`;
export interface EvacArt { readonly place: EvacArtPlacement; readonly make: () => Paint }

/** 陰の絵。cx は陰の点の x、sy は陰の点の y（岸の線 y 0 から） */
const coverArt = (id: string, cx: number, sy: number): EvacArt => ({ place: { key: COVER_ART_KEY + id, x: cx - COVER_ART_HALF_W_M, y: -COVER_ART_LAND_M, scale: 1 / EVAC_ART_PX_PER_M }, make: () => paintCover(sy) });
/** 壕 i のドック（岸壁・斜路の陸の側・坑口・崖）。mx は壕の x、h は岸の線の y、seaM は斜路が岸の線から海へ出る長さ */
const dockArt = (i: number, mx: number, h: number, seaM: number): EvacArt => ({ place: { key: DOCK_ART_KEY + i, x: mx - DOCK_ART_HALF_W_M, y: h - DOCK_ART_SEA_M, scale: 1 / DOCK_PX_PER_M }, make: () => paintDock(i, seaM) });
/** 坑口の屋根（艇の上に重ねる） */
const roofArt = (i: number, mx: number, h: number, seaM: number): EvacArt => ({ place: { key: ROOF_ART_KEY + i, x: mx - PORTAL.roofHalfW, y: h + PORTAL.roofY0, scale: 1 / DOCK_PX_PER_M }, make: () => paintDockRoof(i, seaM) });
/** 海の中の斜路（隠れ場所の点の少し海側から、ドックの絵の海の側の端まで） */
const slipArt = (mx: number, h: number, seaM: number): EvacArt => ({ place: { key: SLIP_ART_KEY, x: mx - DOCK_SLIP_HALF_W_M, y: h - DOCK_ART_SEA_M - DOCK_SLIP_LEN_M, scale: 1 / DOCK_PX_PER_M }, make: () => paintDockSlip(seaM) });
/** 台車（位置は systems/evac-cradles） */
export const cradleArt = (): EvacArt => ({ place: { key: CRADLE_ART_KEY, x: 0, y: 0, scale: 1 / CRADLE_PX_PER_M }, make: paintCradle });

/** 隠れ場所の絵の一覧（h は南の岸の線の y） */
export function evacArts(shelters: readonly EvacShelterView[], h: number): { readonly covers: EvacArt[]; readonly docks: EvacArt[]; readonly roofs: EvacArt[]; readonly slips: EvacArt[] } {
  const caves = shelters.filter((s) => s.kind === SHELTER_CAVE), sea = (s: EvacShelterView): number => h - s.y + EVAC_RAMP_SEA_M;
  return {
    covers: shelters.filter((s) => s.kind !== SHELTER_CAVE).map((s) => coverArt(s.id, s.x, s.y)),
    docks: caves.map((s, i) => dockArt(i, s.x, h, sea(s))), roofs: caves.map((s, i) => roofArt(i, s.x, h, sea(s))), slips: caves.map((s) => slipArt(s.x, h, sea(s))),
  };
}
export const evacArtReady = (scene: Phaser.Scene, a: EvacArt): boolean => scene.textures.exists(a.place.key);

let pending: EvacArt[] = [];
/** 仕事の最後に残る陰の数（これより多ければ、ドックがまだ） */
let covers = 0;
/** 運天港のドックの絵がまだか（急いで出撃した時は、見えている陸と同じ速さで作る。assets/mission-art） */
export const docksWanting = (): boolean => pending.length > covers;
/** 今夜の隠れ場所の絵を仕事に積む: 斜路 → 台車 → ドックとその屋根（自艇の x に近い順に 1 つずつ）→ 陰。隠れ場所の無い任務は空で、前の絵と作りかけを捨てる */
export function prepareEvacArt(scene: Phaser.Scene, shelters: readonly EvacShelterView[] | undefined, h: number, eyeX = 0): void {
  const a = shelters ? evacArts(shelters, h) : null;
  const far = (d: EvacArt): number => Math.abs(d.place.x + DOCK_ART_HALF_W_M - eyeX);
  pending = a ? [...a.slips.slice(0, 1), cradleArt(), ...a.docks.map((d, i) => [d, a.roofs[i]!] as const).sort((p, q) => far(p[0]) - far(q[0])).flat(), ...a.covers] : [];
  covers = a ? a.covers.length : 0;
  if (a) return;
  work = null;
  dropDockRoofs();
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith(EVAC_KEY_PREFIX)) scene.textures.remove(key);
}
/** 約 ms ミリ秒ぶん作る（0 なら 1 切れだけ）。仕事が無ければ false */
export function stepEvacArtPrep(scene: Phaser.Scene, ms: number): boolean {
  if (pending.length === 0) return false;
  const t0 = performance.now();
  do if (carryOn(scene, pending[0]!)) pending.shift();
  while (pending.length > 0 && performance.now() - t0 < ms);
  if (pending.length === 0) dropDockRoofs(); // 木の部品（約 1.5 MB）は任務の間持たない
  return true;
}
