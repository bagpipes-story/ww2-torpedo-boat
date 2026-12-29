// 灯りと火に照らされた陸の GLSL（systems/land-light が四角を積む。描画の本体は systems/sea-pipeline）: 焼いてある陸の絵をもう 1 回だけ読み、灯りの形の中だけ、その絵の色 × 光を足す（重ねる α は 0＝足し算）。
// 絵には月の光の陰影が焼いてある＝葉の頂と砂が浮き、木の影は暗いまま。GLSL の文字列の中の注は ASCII だけ。
import { LAND_LIT_LOOK } from '../config/land-light-config';
import { BEAM_EDGE, POOL_EDGE } from '../config/water-art-config';

const f = (x: number): string => x.toFixed(5);

/** 頂点は海の描画と同じ並び（sea-pipeline）。inWorld は陸の絵の中の場所 0〜1 */
export const LAND_LIGHT_VS = `
#define SHADER_NAME LAND_LIGHT_VS
precision highp float;
uniform mat4 uProjectionMatrix;
attribute vec2 inPosition;
attribute vec2 inWorld;  /* place in the picture of the land */
attribute vec2 inLocal;  /* place in the light, as in SEA_VS */
attribute vec2 inKind;   /* 0 pool, 1 soft pool, 2 beam, 3 fire */
attribute vec4 inTint;
attribute vec4 inGlow;   /* colour, strength here */
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vGlow;
void main () {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  vUv = inWorld;
  vLocal = vec3(inLocal, inKind.x);
  vGlow = inGlow.bgr * inGlow.a;
}
`;
export const LAND_LIGHT_FS = `
#define SHADER_NAME LAND_LIGHT_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vGlow;
float fall (float x) { float g = 1.0 / (1.0 + 0.25 * x); g *= g; return g * g; }
void main () {
  vec3 c = texture2D(uMainSampler, vUv).rgb;
  float kind = vLocal.z;
  float r2 = dot(vLocal.xy, vLocal.xy);
  float l;
  if (kind > 1.5 && kind < 2.5) {
    float d = max(vLocal.x, 0.0001);
    float s = vLocal.y / d;
    l = (1.0 - smoothstep(${f(1 - BEAM_EDGE)}, 1.0, abs(s))) * step(vLocal.x, 1.0) * step(0.0, vLocal.x) * (1.0 - 0.5 * d) * (1.0 - 0.2 * s * s);
  } else if (kind < 0.5) l = (1.0 - smoothstep(${f((1 - POOL_EDGE) ** 2)}, 1.0, r2)) * (0.5 + 0.5 * fall(7.5 * r2));
  else l = max(0.0, 1.0 - r2) * fall(2.7 * r2);
  float v = dot(c, vec3(0.3, 0.5, 0.2));
  l *= 1.0 - 0.62 * smoothstep(0.24, 0.6, v);  /* pale sand stays grey under a light: no dazzling white */
  c = mix(c, vec3(v), kind > 2.5 ? 0.6 : 0.3);  /* lit leaves are paler than leaves by day: no glaring green */
  gl_FragColor = vec4(c * vGlow * (l * min(1.0, ${f(LAND_LIT_LOOK[0])} + ${f(LAND_LIT_LOOK[1])} * v) * ${f(LAND_LIT_LOOK[2])}), 0.0);
}
`;
