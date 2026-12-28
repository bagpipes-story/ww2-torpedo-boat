// 煙幕の玉の描画（WebGL の自前の pipeline。GLSL は下）: ふつうの絵の貼り方に、「船体のまわりのすき間」を足しただけ＝玉の数も塗りの回数も前と同じ。Boot で 1 回だけ作り、ペン（systems/smoke-pen）へ渡す。
// 使えない時は渡さない＝持ち主（systems/smoke-screen）は前の薄い円で描く。§7: 描く間に確保しない。GLSL の中の注は ASCII だけ。
import Phaser from 'phaser';
import { GAP_D2, GAP_RAGGED, GAP_REST, GAP_SWIRL, GAP_SWIRL_PER_S, HULL_PATCH } from '../config/smoke-gap-config';
import { seaPhase } from './sea-phase';
import { setSmokePipe } from './smoke-pen';

type GlTexture = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
/** 頂点 1 つの 4 バイトの数（画面の点・絵の座標・すき間の中の場所 4 つ・深さ・色） */
const FLOATS = 14;
const f = (x: number): string => x.toFixed(5);
/** すき間の中の場所（2 乗）がこれより遠い画素は、ゆがみと縁の崩しを足しても煙がそのまま＝絵を貼るだけにする */
const CLEAR_D2 = (Math.sqrt(GAP_D2[1]) * 1.05 + 1.6 * GAP_SWIRL) ** 2;

const VS = `
#define SHADER_NAME SMOKE_VEIL_VS
precision highp float;
uniform mat4 uProjectionMatrix;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute vec4 inNearA;  /* place inside the first and second gap: 1 is its rim */
attribute vec4 inNearB;  /* third and fourth */
attribute vec4 inDepth;  /* how far each gap opens */
attribute vec4 inTint;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
varying vec4 vDepth;
varying vec4 vTint;
void main () {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  vUv = inTexCoord;
  vA = inNearA;
  vB = inNearB;
  vDepth = inDepth * ${f(1 - GAP_REST)};
  vTint = vec4(inTint.bgr * inTint.a, inTint.a);
}
`;
const FS = `
#define SHADER_NAME SMOKE_VEIL_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec4 uPhase;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
varying vec4 vDepth;
varying vec4 vTint;
#define CLEAR_D2 ${f(CLEAR_D2)}
/* close to a sine, without sin: this shader covers the whole smoke screen several times */
vec4 wave (vec4 x) { x = fract(x * 0.159155) * 2.0 - 1.0; return 4.0 * x * (1.0 - abs(x)); }
/* what is left of the smoke near two gaps. The smoke swirls slowly around the hull (the place in the gap is bent), and the bright
   billows of the puff hold on longer than its hollows: a torn edge, never a round hole. Thick patches drift over a hull (the same
   place for every puff, so they add up): it fades in and out. A gap that is fully open hardly has them */
float left (vec4 v, vec4 phase, vec2 deep, float billow) {
  vec4 w = wave(v.yxwz * vec4(1.9, 3.1, 2.4, 1.7) + phase) + 0.6 * wave(v.yxwz * vec4(5.3, 4.4, 4.1, 5.6) - phase.yxwz * 1.7);
  v += ${f(GAP_SWIRL)} * w;
  deep *= 1.0 - ${f(4 * HULL_PATCH)} * deep * (1.0 - deep) * clamp(0.5 + 0.35 * (w.xz + w.yw), 0.0, 1.0);
  vec2 d = vec2(dot(v.xy, v.xy), dot(v.zw, v.zw));
  vec2 s = clamp((d * (1.0 + ${f(GAP_RAGGED)} * billow) - ${f(GAP_D2[0])}) * ${f(1 / (GAP_D2[1] - GAP_D2[0]))}, 0.0, 1.0);
  s *= s * (3.0 - 2.0 * s);
  s = 1.0 - deep * (1.0 - s * s * s);
  return s.x * s.y;
}
void main () {
  vec4 t = texture2D(uMainSampler, vUv);
  float k = 1.0;
  vec4 d = vec4(dot(vA.xy, vA.xy), dot(vA.zw, vA.zw), dot(vB.xy, vB.xy), dot(vB.zw, vB.zw));
  if (min(min(d.x, d.y), min(d.z, d.w)) < CLEAR_D2) {  /* most of the smoke is near no hull: the plain picture */
    float billow = t.g - 0.45 * t.a;
    k = left(vA, uPhase, vDepth.xy, billow);
    if (min(d.z, d.w) < CLEAR_D2) k *= left(vB, uPhase, vDepth.zw, billow);
    if (t.a < 0.5 * t.g) k *= k * k;  /* the added daylight goes first: no bright line around the gap */
  }
  gl_FragColor = t * vTint * k;
}
`;

class SmokePipeline extends Phaser.Renderer.WebGL.WebGLPipeline {
  private sent = NaN;

  constructor(game: Phaser.Game) {
    super({
      game, name: 'SmokeVeil', vertShader: VS, fragShader: FS, forceZero: true, batchSize: 512,
      attributes: [
        { name: 'inPosition', size: 2 }, { name: 'inTexCoord', size: 2 }, { name: 'inNearA', size: 4 }, { name: 'inNearB', size: 4 },
        ...['inDepth', 'inTint'].map((n) => ({ name: n, size: 4, type: { enum: 0x1401, size: 1 }, normalized: true })),
      ],
    } as unknown as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig);
  }

  override onRebind(): void { // WebGL の文脈を失って戻った時は送り直す
    this.sent = NaN;
  }

  open(src: unknown, tex: GlTexture): void {
    this.manager!.set(this, src as Phaser.GameObjects.GameObject);
    if (this.sent !== seaPhase.t) {
      this.flush();
      this.sent = seaPhase.t;
      const p = (seaPhase.t * GAP_SWIRL_PER_S) % (Math.PI * 100); // どの項も 1 周の倍数で戻る
      this.set4f('uPhase', p, 1.7 - p * 0.8, 4.1 + p * 0.6, 2.9 - p);
    }
    this.setTexture2D(tex);
  }

  /** 見えない点を 1 回だけ描く: GPU の側の組み立てを起動の間に済ませる（初めての煙幕の瞬間に止まらない） */
  warm(): void {
    const near = new Float32Array(8);
    this.open(null, this.renderer.whiteTexture as unknown as GlTexture);
    for (let v = 0; v < 3; v++) this.vert(v === 1 ? 2 : 0, v === 2 ? 2 : 0, 0, 0, 0, near, 0, 0);
    this.flush();
    this.onRebind();
  }

  vert(x: number, y: number, u: number, v: number, tint: number, near: Float32Array, at: number, depth: number): void {
    const F = this.vertexViewF32;
    const U = this.vertexViewU32;
    let o = this.vertexCount * FLOATS;
    F[o++] = x; F[o++] = y; F[o++] = u; F[o++] = v;
    for (let k = 0; k < 8; k++) F[o++] = near[at + k]!;
    U[o++] = depth; U[o] = tint;
    this.vertexCount++;
    this.currentBatch!.count = this.vertexCount - this.currentBatch!.start;
  }
}

/** Boot で 1 回: WebGL なら pipeline を足す。作れなければ前の薄い円のまま */
export function installSmokeVeil(game: Phaser.Game): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (r.type !== Phaser.WEBGL || !r.pipelines || r.pipelines.has('SmokeVeil')) return;
  try {
    const p = new SmokePipeline(game);
    r.pipelines.add('SmokeVeil', p);
    p.warm();
    setSmokePipe(p);
  } catch (e) {
    console.warn('smoke-veil: using the plain circles', e);
  }
}
