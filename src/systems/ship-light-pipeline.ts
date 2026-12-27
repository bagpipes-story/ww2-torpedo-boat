// 艦と艇の絵に光を当てる描画（WebGL の自前の pipeline。GLSL は ship-light-shader・材料は assets/relief-atlas の表）。持ち主の側は sprite.setPipeline(SHIP_LIGHT) だけ＝鍵・大きさ・角度・濃さ・tint・切り抜きはそのまま読む。
// 艦が回っても月の光と影は世界の同じ向きから来る＝舳先を返すと舷の明暗と砲塔の影が回る。短い光（爆発・砲口・炎・探照灯・照明弾）は systems/ship-lights。
// 1 隻は四角 1 枚（船体と、その外の影と泡を同じ四角で）。隠れた艦・濃さ 0 の艦は四角そのものが無い＝光も影も泡も出ない（見つかっていない敵を教えない）。毎フレームの確保なし。
// 使えない時（Canvas・作れない GPU・?debug&noshiplight・自動の切り下げ）は、鍵の絵＝決まった向きの光で焼いた 1 枚をふつうの描画で出す。
import Phaser from 'phaser';
import { DEBUG_ENABLED } from '../config/game-config';
import { BOUNCE_COLOR, DAY_SKY_COLOR, MOON_COLOR, MOON_DIR, SHADOW_DEPTH, SKY_COLOR, SUN_COLOR, type RimLook } from '../config/relief-art-config';
import { farShare } from '../assets/far-shape';
import { RELIEF_LEVELS } from '../assets/relief-atlas';
import { SHIP_LIGHT_FS, SHIP_LIGHT_VS } from './ship-light-shader';
import type { LitSource } from './lit-textures';
import { drawFar, type FarSource } from './flat-far';
import { gfxLevel } from './gfx-level';
import { LIGHT_COL, LIGHT_DIR, LIGHT_POS, LIGHT_STATE, SHIP_LIGHT, shipDay } from './ship-lights';

type GlTexture = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
/** 鍵の絵の customData に置く材料（assets/relief-texture が作る） */
export interface LitTexture {
  /** 表の画素（GPU の絵は、描く時に上げて任務の終わりに下ろす） */
  readonly src: LitSource;
  readonly w: number;
  readonly h: number;
  readonly rw: number;
  readonly rh: number;
  readonly pad: number;
  /** 1 単位の画素・距離の目盛りの端（単位）・船体の長さと幅（単位） */
  readonly d: number;
  readonly reach: number;
  readonly L: number;
  readonly B: number;
  /** 鍵の絵 1 画素に入る表の画素（1 辺）・海に落ちる影の長さ（単位） */
  readonly fine: number;
  readonly cast: number;
  /** 縁の帯の見せ方（config/relief-art-config） */
  readonly rim: RimLook;
  /** 飛ぶ機（海の側の影と泡を描かない） */
  readonly air: boolean;
  /** 段 2 の引いた画面用の、縮めた絵 */
  readonly far: FarSource;
}
interface Mat { a: number; b: number; c: number; d: number; e: number; f: number }
interface Crop { x: number; y: number; width: number; height: number }
type LitObject = Phaser.GameObjects.Image & { isCropped?: boolean; _crop?: Crop };
type Batcher = { batchSprite(o: unknown, c: unknown, p?: unknown): void };

/** ?debug&noshiplight: 光の描画を切る＝焼いた 1 枚の絵（Canvas の描画・自動の切り下げと同じ絵。比べる道具） */
const DEBUG_SHIP_LIGHT_OFF = DEBUG_ENABLED && new URLSearchParams(window.location.search).has('noshiplight');
const FLOATS = 11;
/** 縮小の段の寄せ: 寄った画面（表の 1〜2 画素が画面の 1 画素）ではくっきり・引いた画面では少しやわらかく（旋回でちらつかない） */
const LOD_SHARP = -0.55;
const LOD_SOFT = 0.28;
/** 描いた回（道具が読む） */
export const SHIP_LIGHT_COUNT = { quads: 0, flushes: 0 };

export class ShipLightPipeline extends Phaser.Renderer.WebGL.WebGLPipeline {
  private bound: LitTexture | null = null;
  private sent = -1;

  constructor(game: Phaser.Game) {
    super({
      game, name: SHIP_LIGHT, vertShader: SHIP_LIGHT_VS, fragShader: SHIP_LIGHT_FS, forceZero: true, batchSize: 128,
      attributes: [
        { name: 'inPosition', size: 2 }, { name: 'inTexel', size: 2 }, { name: 'inWorld', size: 2 }, { name: 'inPose', size: 4 },
        { name: 'inTint', size: 4, type: { enum: 0x1401, size: 1 }, normalized: true },
      ],
    } as unknown as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig);
  }

  /** 先に 1 回だけ、見えない点を描く: GPU の側の組み立てを起動の間に済ませる（最初の艦が出た瞬間に止まらない） */
  warm(): void {
    this.manager!.set(this);
    this.setTexture2D(this.renderer.whiteTexture as unknown as GlTexture);
    this.vertexViewF32.fill(0, 0, 6 * FLOATS);
    for (let v = 0; v < 3; v++) {
      this.vertexViewF32[v * FLOATS] = v === 1 ? 2 : 0;
      this.vertexViewF32[v * FLOATS + 1] = v === 2 ? 2 : 0;
      this.vertexViewF32[v * FLOATS + 6] = 1;
      this.vertexViewF32[v * FLOATS + 9] = 1;
    }
    this.vertexCount = 3;
    this.currentBatch!.count = 3;
    this.flush();
    this.bound = null;
  }

  // onBind は 1 隻ごとに来る（PipelineManager.set）。送った値は GLSL の側に残るので消さない＝同じ絵の艇と艦が続く所は 1 回の描画にまとまる
  override onRebind(): void { // WebGL の文脈を失って戻った時は送り直す
    this.bound = null;
    this.sent = -1;
  }
  override onBeforeFlush(): void {
    SHIP_LIGHT_COUNT.flushes++;
  }

  /** 1 コマに 1 回だけ変わる値 */
  private sendFrame(): void {
    this.sent = LIGHT_STATE.version;
    const l = Math.hypot(MOON_DIR[0], MOON_DIR[1], MOON_DIR[2]);
    this.set3f('uMoon', MOON_DIR[0] / l, MOON_DIR[1] / l, MOON_DIR[2] / l);
    const t = shipDay.t;
    const s = 1 - t;
    this.set3f('uMoonColor', MOON_COLOR[0] * s + SUN_COLOR[0] * t, MOON_COLOR[1] * s + SUN_COLOR[1] * t, MOON_COLOR[2] * s + SUN_COLOR[2] * t);
    this.set3f('uSky', SKY_COLOR[0] * s + DAY_SKY_COLOR[0] * t, SKY_COLOR[1] * s + DAY_SKY_COLOR[1] * t, SKY_COLOR[2] * s + DAY_SKY_COLOR[2] * t);
    this.set3f('uBounce', BOUNCE_COLOR[0], BOUNCE_COLOR[1], BOUNCE_COLOR[2]);
    this.set4f('uDay', t, LIGHT_STATE.time % 628, 0, 0);
    this.set4fv('uLp', LIGHT_POS as unknown as number[]);
    this.set4fv('uLc', LIGHT_COL as unknown as number[]);
    this.set4fv('uLd', LIGHT_DIR as unknown as number[]);
  }

  /** 1 枚の絵ごとに変わる値（絵が替わる時だけ＝どのみち描画が分かれる所） */
  private sendTexture(g: LitTexture): void {
    this.bound = g;
    this.set4f('uPage', g.rw, g.rh, 1 / g.w, 1 / g.h);
    this.set4f('uHull', g.pad + (g.B * g.d) / 2, 2 / (g.B * g.d), g.pad, 1 / (g.L * g.d));
    this.set4f('uEdge', g.reach, 1 / g.pad, 1 / g.d, Math.max(1, Math.min(3, 150 / g.L)));
    this.set1f('uCast', g.cast * g.d);
    const { color, px, alpha, fill, swell, shade, umbra, stop } = g.rim;
    this.set4f('uRim', color[0] / 255, color[1] / 255, color[2] / 255, fill);
    this.set4f('uRimPx', px[0], px[1], swell, shade);
    this.set4f('uRimA', alpha[0], alpha[1], umbra ?? SHADOW_DEPTH, stop ?? 0);
  }

  /** 焼いた 1 枚の絵で描く（引いた画面では縮めた絵へ移る＝白い艇と艦の縁が点々に割れない。systems/flat-far） */
  private drawFlat(obj: LitObject, camera: Phaser.Cameras.Scene2D.Camera, g: LitTexture): void {
    const m = (camera as unknown as { matrix: Mat }).matrix;
    const share = farShare(1 / Math.max(1e-6, Math.hypot(m.a, m.b)));
    const far = share > 0 ? g.far.use() : null;
    if (share < 1 || far === null) (this.manager!.default as unknown as Batcher).batchSprite(obj, camera);
    if (far !== null) drawFar(this.manager!.default, obj, camera, g.far.size, far, share);
  }

  /** Image の描画の口（Phaser の ImageWebGLRenderer が呼ぶ） */
  batchSprite(obj: LitObject, camera: Phaser.Cameras.Scene2D.Camera, parent?: Phaser.GameObjects.Components.TransformMatrix): void {
    const g = (obj.texture.customData as { lit?: LitTexture }).lit;
    if (g === undefined || parent || obj.tintFill) {
      (this.manager!.default as unknown as Batcher).batchSprite(obj, camera, parent);
      return;
    }
    const m = (camera as unknown as { matrix: Mat }).matrix;
    const sx = obj.scaleX / g.fine;
    const sy = obj.scaleY / g.fine;
    const cx = camera.scrollX * obj.scrollFactorX;
    const cy = camera.scrollY * obj.scrollFactorY;
    const zoom = Math.hypot(m.a, m.b);
    const far = Math.hypot(g.rw * sx, g.rh * sy) * zoom; // 画面の外の船体は描かない（絵ごとに描画が分かれるので、見えない艦隊の分だけ描画の回数が増える）
    const midX = (obj.x - cx) * m.a + (obj.y - cy) * m.c + m.e;
    const midY = (obj.x - cx) * m.b + (obj.y - cy) * m.d + m.f;
    if (midX < -far || midX > camera.width + far || midY < -far || midY > camera.height + far) return;
    if (gfxLevel.flat) {
      this.drawFlat(obj, camera, g);
      return;
    }
    const alpha = camera.alpha * obj.alpha * (1 - gfxLevel.plain);
    if (alpha <= 0) return;
    if (gfxLevel.plain > 0) this.drawFlat(obj, camera, g); // 焼いた 1 枚の絵へ溶け合う間
    this.manager!.set(this, obj);
    if (this.sent !== LIGHT_STATE.version) {
      this.flush();
      this.sendFrame();
    }
    if (this.bound !== g) {
      this.flush();
      this.sendTexture(g);
    }
    if (this.shouldFlush(6)) this.flush();
    this.setTexture2D(g.src.use());
    const cos = Math.cos(obj.rotation);
    const sin = Math.sin(obj.rotation);
    // 画面の 1 画素に入る表の画素の数 → 縮小の段
    const tpp = 1 / Math.max(1e-6, zoom * Math.abs(sy));
    const l0 = Math.log2(tpp);
    const lod = Math.min(RELIEF_LEVELS - 1.001, Math.max(0, l0 + LOD_SHARP * Math.min(1, Math.max(0, 2 - l0)) + LOD_SOFT * Math.min(1, Math.max(0, l0 - 1))));
    const cut = obj.isCropped === true ? obj._crop! : null;
    // 四角の範囲（頁の画素）: ふだんは頁の全部（隣の頁がにじまない分だけ内へ）・切り抜きは船体の枠の中のその部分だけ（海の側は描かない）
    const inset = Math.min(g.pad * 0.5, 2 ** Math.ceil(lod + 0.5));
    const x0 = cut ? g.pad + cut.x * g.fine : inset;
    const y0 = cut ? g.pad + cut.y * g.fine : inset;
    const x1 = cut ? x0 + cut.width * g.fine : g.rw - inset;
    const y1 = cut ? y0 + cut.height * g.fine : g.rh - inset;
    const ox = g.pad + obj.width * g.fine * obj.originX;
    const oy = g.pad + obj.height * g.fine * obj.originY;
    const px = (tpp / g.d) * (cut || g.air ? -1 : 1);
    const tint = (((alpha * 255) & 0xff) << 24) | obj.tintTopLeft;
    const F = this.vertexViewF32;
    const U = this.vertexViewU32;
    let o = this.vertexCount * FLOATS;
    for (let v = 0; v < 6; v++) {
      const tx = v === 2 || v === 4 || v === 5 ? x1 : x0;
      const ty = v === 1 || v === 2 || v === 4 ? y1 : y0;
      const lx = (tx - ox) * sx;
      const ly = (ty - oy) * sy;
      const wx = obj.x + lx * cos - ly * sin;
      const wy = obj.y + lx * sin + ly * cos;
      F[o++] = (wx - cx) * m.a + (wy - cy) * m.c + m.e;
      F[o++] = (wx - cx) * m.b + (wy - cy) * m.d + m.f;
      F[o++] = tx;
      F[o++] = ty;
      F[o++] = wx;
      F[o++] = wy;
      F[o++] = cos;
      F[o++] = sin;
      F[o++] = lod;
      F[o++] = px;
      U[o++] = tint;
    }
    this.vertexCount += 6;
    this.currentBatch!.count = this.vertexCount - this.currentBatch!.start;
    SHIP_LIGHT_COUNT.quads++;
  }
}

/** Boot で 1 回: WebGL なら pipeline を足して組み立てを済ませる。作れなければ（古い GPU など）焼いた 1 枚の絵のまま */
export function installShipLight(game: Phaser.Game): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (r.type !== Phaser.WEBGL || !r.pipelines || r.pipelines.has(SHIP_LIGHT) || DEBUG_SHIP_LIGHT_OFF) return;
  try {
    const p = new ShipLightPipeline(game);
    r.pipelines.add(SHIP_LIGHT, p);
    p.warm();
    LIGHT_STATE.ready = true;
  } catch (e) {
    console.warn('ship-light: using the flat pictures', e);
    gfxLevel.broken = true;
  }
}
