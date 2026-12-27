// 海の面の GLSL（systems/sea-pipeline が使う。WebGL 1・拡張なし）: 1 枚の起伏の絵（tex-sea-relief。assets/sea-relief-shape が 4 つの値を詰める）を 1 回だけ読んで、いつもの海・月の照り返し・照らされた海・火に光る波頭・空気の光を 1 度に出す
// ＝前は「海 → 月の照り返し → 照らされた海 → 霞 → 光の玉」を画面いっぱいに重ねて塗っていた（v0.13.14 の 2 倍の塗り）。iPhone では塗りの回数が一番効く。
// 起伏の絵: r＝いつもの海の明るさ（α を掛け終えた白）・g＝その α・b＝照らされた波頭の白・a＝照らされた水の体。模様の曲がりと明るさのむらは頂点で（引いた画面で 1,024 m の繰り返しが並んで見えない）。
// 灯りの形（扇・円・火の楕円）と明るさの断面は画素ごとに式で出す＝格子を細かく割らずに済み、縁に帯や段が出ない。GLSL の文字列の中の注は ASCII だけ。
import { SEA_MOOD, SEA_TILE_PERIOD_M } from '../config/sea-art-config';
import { BEAM_DAY_FLAT, BEAM_DAY_RGB, BEAM_EDGE, FIRE_CREST_SPAN, HUD_VEIL_ALPHA, HUD_VEIL_TINT, LIT_BODY_RGB, LIT_CREST_RGB, POOL_EDGE, SEA_LAND_FADE_M, SEA_SHORE_FADE_M } from '../config/water-art-config';

const f = (x: number): string => x.toFixed(5);
const v3 = (a: readonly [number, number, number]): string => `vec3(${a.map(f).join(',')})`;

/** 灯りの種類（頂点の inKind）: 縁のある溜まり・縁の無い溜まり・探照灯の扇・火 */
export const KIND_POOL = 0;
export const KIND_SOFT = 1;
export const KIND_BEAM = 2;
export const KIND_FIRE = 3;
/** 光の溜まりの升のうち、光だけの升（世界の縁の外と、同じ升の 2 つ目からの溜まり。海は塗らない） */
export const KIND_BARE = -1;

export const SEA_VS = `
#define SHADER_NAME SEA_VS
precision highp float;
uniform mat4 uProjectionMatrix;
uniform vec4 uDrift;  /* drift x, y (m) */
uniform vec4 uWorld;  /* half width, half height (m) */
attribute vec2 inPosition;
attribute vec2 inWorld;
attribute vec2 inLocal;  /* pool, fire: place in the circle; beam: along 0..1, across at the far end -1..1 */
attribute vec2 inKind;   /* 0 pool, 1 soft pool, 2 beam, 3 fire; reach of the glow. pool sheet: how much the lights overlap, -1 where there is no sea to paint */
attribute vec4 inTint;
attribute vec4 inGlow;
varying vec2 vUv;
varying vec2 vLocal;
varying vec2 vKind;
varying vec2 vOut;
varying vec4 vTint;
varying vec4 vGlow;
varying vec3 vSea;  /* place on the screen 0..1 from the top left, strength of the sea */
void main () {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  vec2 w = inWorld;
  vUv = vec2(
    w.x + uDrift.x + 74.0 * sin(w.x * 0.00231 + w.y * 0.00147 + 0.7) + 33.0 * sin(w.y * 0.0049 - w.x * 0.0021 + 2.1),
    w.y + uDrift.y + 66.0 * sin(w.y * 0.00263 - w.x * 0.00118 + 3.9) + 29.0 * sin(w.x * 0.0046 + w.y * 0.0017 + 5.3)
  ) * ${f(1 / SEA_TILE_PERIOD_M)};
  float mood = 0.44 * sin(w.x * 0.0029 + w.y * 0.0013 + 1.1) + 0.33 * sin(w.y * 0.0041 - w.x * 0.0017 + 4.2) + 0.23 * sin(w.x * 0.0053 + w.y * 0.0044 + 2.6);
  vTint = vec4(inTint.bgr, inTint.a);
  vGlow = vec4(inGlow.bgr, inGlow.a);
  vLocal = inLocal;
  vKind = inKind;
  vSea = vec3(0.5 + 0.5 * gl_Position.x, 0.5 - 0.5 * gl_Position.y, 1.0 + ${f(SEA_MOOD)} * mood);
  vOut = abs(w - uWorld.xy) - uWorld.xy;
}
`;

const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
varying vec2 vUv;
varying vec2 vLocal;
varying vec2 vKind;
varying vec2 vOut;
varying vec4 vTint;
varying vec4 vGlow;
varying vec3 vSea;
`;

const FALL = `
/* a soft fall-off close to exp(-x), without exp: this shader covers the screen */
float fall (float x) { float g = 1.0 / (1.0 + 0.25 * x); g *= g; return g * g; }
`;
/** いつもの海と、空の光の照り返し（月のある夜は斜めの帯の中だけ・昼は画面の全部で右寄りが明るい） */
const SEA = `
uniform vec4 uMoon;  /* colour, strength of the moon glade */
uniform vec4 uDay;   /* colour, strength of the morning light */
vec4 seaOf (vec4 t, vec4 tint) {
  float q = vSea.x - 0.16 * (vSea.y - 0.5) - 0.32;
  float g = 1.0 / (1.0 + q * q * (q < 0.0 ? 16.0 : 6.5));
  float moon = uMoon.a * (0.05 + 0.95 * g * g) * (1.0 - 0.55 * vSea.y);
  q -= 0.38;
  float day = uDay.a * (0.5 + 0.5 / (1.0 + q * q * 11.0)) * (1.0 - 0.25 * vSea.y);
  vec3 lc = (${v3(LIT_CREST_RGB)} * t.b + ${v3(LIT_BODY_RGB)} * t.a) * (uMoon.rgb * moon + uDay.rgb * day);
  float la = (t.b + t.a) * (moon + day);
  float a = tint.a * vSea.z;
  return vec4(tint.rgb * (a * t.r) * (1.0 - la) + lc, 1.0 - (1.0 - a * t.g) * (1.0 - la));
}
`;
/** 光の溜まり（星弾・照明弾）に照らされた海（systems/sea-pool-sheet）: 升の角で足した光 vTint（色 × 濃さと濃さの、和の半分）と、縁がこの升を通る 1 つ vGlow（vLocal＝その溜まりの中の場所）。vKind＝重なりの割合 [中の溜まりだけ, その 1 つも] */
const POOL = `
uniform float uPlain;  /* 1: flat light, no waves (slow phones) */
${FALL}
vec4 poolOf (vec4 t) {
  t = mix(t, vec4(0.0, 0.0, 0.085, 0.27), uPlain);  /* the mean of the relief */
  float r2 = dot(vLocal, vLocal);
  float e = 1.0 - smoothstep(${f((1 - POOL_EDGE) ** 2)}, 1.0, r2);
  vec4 p = vGlow * (e * (0.5 + 0.5 * fall(7.5 * r2)));
  /* the colour of the water melts into the night before the crests do */
  vec4 q = vTint * 2.0;  /* the corners carry half of the sum: four lights on one ship add up to more than 1 */
  vec4 c = vec4(${v3(LIT_CREST_RGB)}, 1.0) * (q + p) * t.b + vec4(${v3(LIT_BODY_RGB)}, 1.0) * (q + p * e) * t.a;
  c *= 1.0 - smoothstep(0.0, ${f(SEA_SHORE_FADE_M)}, max(vOut.x, vOut.y));
  float s = mix(max(0.0, vKind.x), vKind.y, e);  /* 0: one light, 1/2: two equal ones, ... */
  return c * (1.0 - s * c.a * (0.5 - c.a * max(0.0, 2.0 * s - 1.0) * 0.16667));  /* as bright as the lights laid one over the other */
}
`;
/** いつもの海（画面いっぱいに 1 回だけ）・溜まりに照らされた海と一緒に（起伏の絵は 1 回だけ読む）・溜まりだけ（陸の見える任務） */
export const SEA_FS = `
#define SHADER_NAME SEA_FS
${HEAD}${SEA}
void main () {
  gl_FragColor = seaOf(texture2D(uMainSampler, vUv), vTint);
}
`;
export const LIT_FS = `
#define SHADER_NAME SEA_LIT_FS
${HEAD}
uniform vec4 uSea;  /* tint of the sea */
${SEA}${POOL}
void main () {
  vec4 t = texture2D(uMainSampler, vUv);
  vec4 c = poolOf(t);
  gl_FragColor = c + seaOf(t, uSea) * (step(-0.5, vKind.x) * (1.0 - c.a));
}
`;
export const POOL_FS = `
#define SHADER_NAME SEA_POOL_FS
${HEAD}${POOL}
void main () {
  gl_FragColor = poolOf(texture2D(uMainSampler, vUv));
}
`;

/** 灯り（探照灯・火・縁の無い溜まりと溜まりの真下の照り返し。land だけは縁のある溜まりも）が照らす海と、空気の光。海の面の上に重ねる。land は陸の上の層＝海の外にだけ、波の無い淡い光を置く（絵を読まない） */
const lightFs = (land: boolean): string => `
#define SHADER_NAME SEA_LIGHT_FS
${HEAD}
uniform float uPlain;  /* 1: flat light, no waves (slow phones) */
${FALL}
void main () {
  float kind = vKind.x;
  float r2 = dot(vLocal, vLocal);
  float m;    /* the edge of the light, exactly 0 at the rule's range */
  float lit;  /* light on the water */
  float air;  /* light in the air, added */
  float day = 0.0;
  if (kind > 1.5 && kind < 2.5) {
    day = vKind.y;
    float d = max(vLocal.x, 0.0001);
    float s = vLocal.y / d;
    m = (1.0 - smoothstep(${f(1 - BEAM_EDGE)}, 1.0, abs(s))) * step(vLocal.x, 1.0);
    lit = smoothstep(0.0, 0.05, d) * (1.0 - 0.42 * d * d) * (1.0 - smoothstep(0.78, 1.0, d)) * (1.0 - 0.16 * s * s);
    air = (0.78 * fall(8.0 * d) + 0.24) * sqrt(max(0.0, 1.0 - d)) * fall(8.0 * s * s);
  }${land ? ` else if (kind < 0.5) {
    m = 1.0 - smoothstep(${f((1 - POOL_EDGE) ** 2)}, 1.0, r2);
    lit = 0.5 + 0.5 * fall(7.5 * r2);
    air = 0.0;
  }` : ''} else {
    m = max(0.0, 1.0 - r2);
    lit = fall(2.7 * r2);
    air = fall(kind > 2.5 ? 3.8 * sqrt(r2) : 6.0 * r2 * vKind.y);
  }
  float o = max(vOut.x, vOut.y);  /* metres outside the sea */
${land ? `  gl_FragColor = vec4(vGlow.rgb * (m * lit * step(0.0, o) * (1.0 - smoothstep(0.0, ${f(SEA_LAND_FADE_M)}, o))), 0.0);
}` : `  m *= 1.0 - smoothstep(0.0, ${f(SEA_SHORE_FADE_M)}, o);
  vec4 t = vec4(0.0, 0.0, 0.085, 0.27);  /* the mean of the relief */
  if (uPlain < 0.999 && vTint.a > 0.0) t = mix(texture2D(uMainSampler, vUv), t, max(uPlain, ${f(BEAM_DAY_FLAT)} * day));  /* the glow under a flare needs no waves */
  float w = t.b;
  float k = vTint.a * lit;
  if (kind > 2.5) {
    /* fire: only the crests light up (added), the troughs keep the blue of the sea. The light comes from low down, so the backs of the
       waves in the hollows (t.g - t.r) glint as well: fitted to the relief itself (R2 0.98) */
    float c = clamp(0.185 + w * (1.641 - 0.814 * w + 22.7 * (t.g - t.r)) + t.a * (4.109 * t.a - 1.825), 0.0, 1.0);
    c *= min(1.0, ${f(FIRE_CREST_SPAN)} * k * m) * (1.0 - 0.4 * uPlain);
    gl_FragColor = vec4(vTint.rgb * c + vGlow.rgb * (air * m), 0.157 * c);
    return;
  }
  float b = t.a * k * m * m;  /* the colour of the water melts into the night before the crests do */
  w *= k * m;
  gl_FragColor = vec4((${v3(LIT_CREST_RGB)} * w + mix(${v3(LIT_BODY_RGB)}, ${v3(BEAM_DAY_RGB)}, day) * b) * vTint.rgb + vGlow.rgb * (air * m), (w + b) * (1.0 - day));  /* by day the beam only adds a pale, even cone: the sea is brighter than its body colour */
}`}
`;
export const SEA_LIGHT_FS = lightFs(false);
export const LAND_LIGHT_FS = lightFs(true);

const rgbOf = (c: number): readonly [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
/** 画面の上の縁の暗がり（systems/hud-veil）: 上の縁で一番濃く、vLocal.y ＝ 1 でなめらかに 0。絵を読まない */
export const VEIL_FS = `
#define SHADER_NAME VEIL_FS
${HEAD}
void main () {
  float f = 1.0 - clamp(vLocal.y, 0.0, 1.0);
  float a = ${f(HUD_VEIL_ALPHA)} * f * f * (3.0 - 2.0 * f);
  gl_FragColor = vec4(${v3(rgbOf(HUD_VEIL_TINT))} * a, a);
}
`;

/** 層の種類ごとの pipeline の名と GLSL: いつもの海・光の溜まりに照らされた海も一緒に・光の溜まりだけ・ほかの灯りに照らされた海・陸の上の淡い光・画面の上の縁の暗がり（systems/hud-veil） */
export const SEA_PIPES = {
  sea: ['SeaSurface', SEA_FS],
  lit: ['SeaLit', LIT_FS],
  pool: ['SeaPool', POOL_FS],
  light: ['SeaLight', SEA_LIGHT_FS],
  land: ['SeaLandLight', LAND_LIGHT_FS],
  veil: ['SeaVeil', VEIL_FS],
} as const;
export type SeaLayer = keyof typeof SEA_PIPES;
