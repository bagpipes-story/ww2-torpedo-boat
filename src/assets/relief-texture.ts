// 立体の絵の材料（relief-bake の表）を Phaser の絵にする: 鍵の絵（船体の枠と同じ大きさの Canvas。決まった向きの光で焼いた 1 枚＝ストア・編成の画面・Canvas の描画・光の描画を切った時）と、
// WebGL の時は光の描画（systems/ship-light-pipeline）が読む表 1 枚を customData.lit に。遊びの中で見るのは表の側（鍵の絵の litFine 倍の細かさ）。鍵・論理の寸法・原点は前の絵と同じ
// （displayWidth・displayHeight は変わらない）。表の元の配列は Phaser が持ち続ける＝WebGL の文脈を失って戻っても描ける。起動時と戦闘の始めだけ。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { RIM_LOOKS, type RimId, type RimLook } from '../config/relief-art-config';
import { artTexDensity } from '../config/ship-art-config';
import { FarSource } from '../systems/flat-far';
import { LitSource } from '../systems/lit-textures';
import type { LitTexture } from '../systems/ship-light-pipeline';
import { hullTexSize, type BoatTextureSpec } from './art-dims';
import { RELIEF_ALIGN, type ReliefAtlas } from './relief-atlas';
import { bakeShadows, bakeShadowsSteps, bakeSurface, bakeSurfaceSteps, type ReliefWork } from './relief-bake';
import { runRelief } from './relief-queue';
import { shadeReliefSteps } from './relief-shade';
import { paintCanvas } from './sea-art';
import { drain, type Steps } from './steps';

/** 光の表の細かさ（鍵の絵に対する倍）: 一番寄った画面（ズーム 1）で表の 1.3〜1.7 画素が画面の 1 画素。大きな艦ほど粗くてよい（作る重さと絵の量） */
function litFine(beam: number): number {
  return beam > 30 ? 1.3 : beam > 16 ? 1.6 : 1.75;
}
/** 影と泡を落とす余白（世界の単位） */
function padUnits(beam: number): number {
  return beam > 55 ? 10 : beam > 30 ? 8 : beam > 16 ? 6.5 : 4.4;
}
/** 海に落ちる影の長さ（世界の単位。舷の高さ × 月の低さ。余白からはみ出さない） */
function castUnits(beam: number): number {
  return beam > 55 ? 9 : beam > 30 ? 7 : beam > 16 ? 5.4 : 3.2;
}
/** 機の表の細かさ（鍵の絵に対する倍）と余白（単位） */
const airFine = (S: number): number => Math.max(1, 1.7 / S);
const AIR_PAD_UNITS = 4;
const align = (n: number): number => Math.ceil(n / RELIEF_ALIGN) * RELIEF_ALIGN;

/** 材料を作る口: (1 単位の画素, 頁の幅, 頁の高さ, 余白の画素) → 高さの地図 */
export type ReliefMaker = (d: number, w: number, h: number, pad: number) => ReliefWork;

/** 陣営 faction の材料 make を key の絵にする（鍵と大きさはすぐ・中身は relief-queue の順に） */
export function paintRelief(scene: Phaser.Scene, key: string, spec: BoatTextureSpec, faction: RimId, make: ReliefMaker): void {
  if (scene.textures.exists(key)) return;
  const S = artTexDensity(key);
  const size = hullTexSize(spec.lengthUnits, spec.beamUnits, RENDER_SCALE);
  const [w, h] = [size.w * S, size.h * S];
  const fine = litFine(spec.beamUnits);
  const d = RENDER_SCALE * S * fine;
  const pad = Math.round(padUnits(spec.beamUnits) * d);
  const { textures, game } = scene; // 焼く時に scene（Boot）は終わっていることがある
  let ctx: CanvasRenderingContext2D | null = null;
  paintCanvas(scene, key, w, h, (c) => {
    ctx = c;
  });
  const data: { density: number; lit?: LitTexture; ms: number[] } = { density: S, ms: [] }; // density は道具（tex-ab）が論理の寸法＝画素 / S で比べる・ms は 5 つの仕事の時間（道具）
  Object.assign(textures.get(key).customData, data);
  let work: ReliefWork | null = null;
  let map: Uint8Array | null = null;
  let img: ImageData | null = null;
  const timed = (f: () => void): (() => void) => () => {
    const t = performance.now();
    f();
    data.ms.push(performance.now() - t);
  };
  runRelief(key, [
    timed(() => {
      work = make(d, align(Math.ceil(w * fine) + pad * 2), align(Math.ceil(h * fine) + pad * 2), pad);
    }),
    timed(() => work!.dress?.()),
    timed(() => {
      map = bakeShadows(work!);
    }),
    timed(() => {
      const A = bakeSurface(work!, map!);
      work = map = null;
      img = drain(finish(textures.get(key) as Phaser.Textures.CanvasTexture, ctx!, w, h, game, A, spec, { fine, cast: castUnits(spec.beamUnits), rim: RIM_LOOKS[faction], air: false }));
    }),
    timed(() => {
      bakeFar(textures.get(key), img!);
      img = null;
    }),
  ]);
}

interface LitLook { readonly fine: number; readonly cast: number; readonly rim: RimLook; readonly air: boolean }
/** 引いた画面用の縮めた絵（systems/flat-far）を、鍵の絵の画素から */
function bakeFar(T: Phaser.Textures.Texture, img: ImageData): void {
  (T.customData as { lit?: LitTexture }).lit?.far.bake(img);
}
/** 焼いた表 A を、鍵の絵（決まった向きの光の 1 枚。戻り＝その画素）と、WebGL の時は光の描画の表（customData.lit）に */
function* finish(T: Phaser.Textures.CanvasTexture, ctx: CanvasRenderingContext2D, w: number, h: number, game: Phaser.Game, A: ReliefAtlas, spec: BoatTextureSpec, o: LitLook): Steps<ImageData> {
  const img = ctx.createImageData(w, h);
  yield* shadeReliefSteps(A, o.rim, img.data, w, h, o.fine);
  ctx.putImageData(img, 0, 0);
  T.refresh();
  // 描画が WebGL の時だけ（Canvas の描画には gl が無い。phaser は型だけ import する＝世界の試験が読める）
  const r = game.renderer as unknown as ConstructorParameters<typeof LitSource>[0];
  if (r.gl === undefined) return img;
  const data = T.customData as { lit?: LitTexture };
  data.lit?.src.drop(); // 描き直し（任務ごとの敵機）
  data.lit?.far.drop();
  data.lit = { src: new LitSource(r, A), w: A.w, h: A.h, rw: A.rw, rh: A.rh, pad: A.pad, d: A.d, reach: A.reach, L: spec.lengthUnits, B: spec.beamUnits, fine: o.fine, cast: o.cast, rim: o.rim, air: o.air, far: new FarSource(r, spec.lengthUnits, spec.beamUnits, o.rim) };
  return img;
}

/** 飛ぶ機と沿岸砲の絵を key に（あれば描き直す。鍵の絵は w × h の画素・S は密度）。海の側の影と泡は描かない＝影は形の被りを onMask へ渡して別の絵に（systems/aircraft-fx） */
export function paintAirRelief(scene: Phaser.Scene, key: string, w: number, h: number, S: number, spec: BoatTextureSpec, rim: RimId, make: ReliefMaker, onMask: (mask: Uint8Array) => void, fine = airFine(S)): void {
  const { textures, game } = scene;
  const T = (textures.exists(key) ? textures.get(key) : textures.createCanvas(key, w, h)) as Phaser.Textures.CanvasTexture;
  const { context } = T;
  const d = RENDER_SCALE * S * fine;
  const pad = Math.round(AIR_PAD_UNITS * d);
  const [rw, rh] = [align(Math.ceil(w * fine) + pad * 2), align(Math.ceil(h * fine) + pad * 2)];
  // 5 つの仕事に分け、それぞれを数 ms より短い切れで進める（大きな砲台の絵を画面の裏で少しずつ。機は今までどおり頼んだ所で続けて済む）
  let work: ReliefWork | null = null;
  let map: Uint8Array | null = null;
  let img: ImageData | null = null;
  const own = (): Phaser.Textures.CanvasTexture => textures.get(key) as Phaser.Textures.CanvasTexture;
  runRelief(key, [
    () => {
      work = make(d, rw, rh, pad);
    },
    function* () {
      const g = work!.dress?.();
      if (g) yield* g;
      yield;
      onMask(airMask(work!, w, h, fine));
    },
    function* () {
      map = yield* bakeShadowsSteps(work!);
    },
    function* () {
      const A = yield* bakeSurfaceSteps(work!, map!);
      work = map = null;
      yield;
      img = yield* finish(own(), context, w, h, game, A, spec, { fine, cast: 0, rim: RIM_LOOKS[rim], air: true });
    },
    () => {
      bakeFar(own(), img!);
      img = null;
    },
  ]);
}
/** 機の形の被り（鍵の絵と同じ大きさ。0〜255）: 海に落ちる影の絵の元 */
function airMask({ F }: ReliefWork, w: number, h: number, fine: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = Math.min(F.h - 1, Math.floor((y + 0.5) * fine) + F.pad) * F.w + Math.min(F.w - 1, Math.floor((x + 0.5) * fine) + F.pad);
    out[y * w + x] = F.m[k] !== 0 ? 255 : 0;
  }
  return out;
}
