// 艦と艇の光の描画の GLSL（systems/ship-light-pipeline が使う。WebGL 1 の highp・拡張なし・微分なし）。材料は assets/relief-atlas の 1 枚の表。式は assets/relief-shade の CPU の側と同じ。
// 1 隻は四角 1 枚: 船体（月の拡散・影・空の光・つや・縁の帯・短い光）と、その外の海（水際の暗がり・海に落ちる影・舷を洗う泡）を同じ画素の仕事で出す。船体の縁は距離の面から切る（どの倍率でもなめらか）。
// GLSL の文字列の中の注は ASCII だけ（WebGL 1 は字の種類を狭く決めている）。色の決め: 昼は暗い甲板を持ち上げ砲塔を抑える（DAY_LIFT）・つやは陣営の色を保つ（GLOSS_HUE）・爆発の側の縁は金色。
// 重さと組み立ての秒: 材料は 2 つの縮小の段を混ぜて 1 回だけ光を当てる（光の本体を何度も展開しない）。短い光は 1 つの輪の中で、影を落とすのは強い順の SHIP_LIGHT_SHADOWED 個だけ。
import {
  DAY_LIFT, FOAM_ALPHA, FOAM_COLOR, FOAM_DAY_COLOR, FOAM_FAR, FOAM_WIDTH, FORM_MOON, GLOSS_GAIN, GLOSS_HUE, GLOW_COLOR, RIM_BEAM_SHARE, RIM_WIDTH_UNITS, SEA_CONTACT, SEA_SHADE, SEA_SHADOW, TONE_CURVE, TONE_GAIN,
} from '../config/relief-art-config';
import { LAMP_CAP, LAMP_FAR, LAMP_FORM, LAMP_NEAR_M, LAMP_NEUTRAL, SHIP_LIGHT_MAX, SHIP_LIGHT_SHADOWED, SHIP_LIGHT_WARM } from '../config/ship-light-config';

const f = (x: number): string => x.toFixed(5);
const v3 = (a: readonly [number, number, number]): string => `vec3(${a.map(f).join(',')})`;

export const SHIP_LIGHT_VS = `
#define SHADER_NAME SHIP_LIGHT_VS
precision highp float;
uniform mat4 uProjectionMatrix;
uniform vec4 uPage;   /* page w, h (texels); 1 / atlas w, h */
attribute vec2 inPosition;
attribute vec2 inTexel;
attribute vec2 inWorld;
attribute vec4 inPose; /* cos, sin of the heading; level; units per screen px (negative: hull only) */
attribute vec4 inTint;
varying vec4 vA;
varying vec4 vB;
varying vec4 vS;
varying vec4 vScale;
varying float vScaleB;
varying vec4 vPose;
varying vec4 vAt;
varying vec4 vTint;
/* top left of page A at level L: same as levelOrigins in assets/relief-atlas */
vec2 org (float L, float s) { return step(0.5, L) * uPage.xy * vec2(4.0 - 2.0 * s, 1.0 - 2.0 * s); }
vec2 shadowOrg (float L, float s) { return L < 0.5 ? vec2(uPage.x * 2.0, 0.0) : org(L, s) + vec2(0.0, uPage.y * s); }
void main () {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  float lod = inPose.z;
  float a = floor(lod);
  float b = min(a + 1.0, 3.0);
  float sa = exp2(-a);
  float sb = exp2(-b);
  vec2 oa = org(a, sa) + inTexel * sa;
  vec2 ob = org(b, sb) + inTexel * sb;
  vA = vec4(oa, ob) * uPage.zwzw;
  vB = (vec4(oa, ob) + vec4(uPage.x * sa, 0.0, uPage.x * sb, 0.0)) * uPage.zwzw;
  /* shadow pages are half size: one level lower */
  float l = max(0.0, lod - 1.0);
  float c = floor(l);
  float d = min(c + 1.0, 3.0);
  float sc = exp2(-c);
  float sd = exp2(-d);
  vS = vec4(shadowOrg(c, sc) + inTexel * 0.5 * sc, shadowOrg(d, sd) + inTexel * 0.5 * sd) * uPage.zwzw;
  vScale = vec4(sc, l - c, step(0.0, inPose.w), lod - a);
  vScaleB = sd;
  vPose = vec4(inPose.xy, abs(inPose.w), sb);
  vAt = vec4(inTexel, inWorld);
  vTint = vec4(inTint.bgr, inTint.a);
}
`;

export const SHIP_LIGHT_FS = `
#define SHADER_NAME SHIP_LIGHT_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#define NL ${SHIP_LIGHT_MAX}
#define NS ${SHIP_LIGHT_SHADOWED}
#define NW ${SHIP_LIGHT_WARM}
uniform sampler2D uMainSampler;
uniform vec4 uPage;
uniform vec4 uHull;   /* centre x, 1 / half beam, bow y, 1 / length (level 0 texels) */
uniform vec4 uEdge;   /* reach of the distance scale, 1 / pad, texel to units, foam grain */
uniform vec4 uRim;    /* rim colour, far fill */
uniform vec4 uRimPx;  /* least rim width in screen px (near, far); swell in px (far); share on the dark side */
uniform vec4 uRimA;   /* rim alpha (near, far); depth of the shadows on the hull; how far lamps stop the exposure down */
uniform vec3 uMoon;
uniform vec3 uMoonColor;
uniform vec3 uSky;
uniform vec3 uBounce;
uniform float uCast;  /* length of the shadow on the sea (level 0 texels) */
uniform vec4 uDay;    /* day share, clock, 0, 0 */
uniform vec4 uLp[NL];
uniform vec4 uLc[NL];
uniform vec4 uLd[NL];
varying vec4 vA;
varying vec4 vB;
varying vec4 vS;
varying vec4 vScale;
varying float vScaleB;
varying vec4 vPose;
varying vec4 vAt;
varying vec4 vTint;

vec2 toShip (vec2 v) { return vec2(v.x * vPose.x + v.y * vPose.y, v.y * vPose.x - v.x * vPose.y); }
/* one azimuth of the shadow map: 4 azimuths per page in RGBA */
float one (vec2 uv, float s, float k) {
  float p = floor(k * 0.25 + 0.01);
  vec2 page = vec2(floor(p * 0.5 + 0.01), mod(p, 2.0)) * uPage.xy * uPage.zw * 0.5 * s;
  return dot(texture2D(uMainSampler, uv + page), vec4(1.0) - min(abs(vec4(0.0, 1.0, 2.0, 3.0) - (k - p * 4.0)), vec4(1.0)));
}
float litFrom (vec2 uv, float s, vec2 d) {
  float az = mod(atan(d.x, -d.y) * 2.5464791 + 16.0, 16.0);
  float k = floor(az);
  return mix(one(uv, s, mod(k, 16.0)), one(uv, s, mod(k + 1.0, 16.0)), az - k);
}

void main () {
  vec4 a = mix(texture2D(uMainSampler, vA.xy), texture2D(uMainSampler, vA.zw), vScale.w);
  float px = vPose.z;
  float far = smoothstep(0.85, 1.9, px);
  float raw = (a.a * 255.0 - 128.0) / 127.0;
  float d = raw * uEdge.x + min(uRimPx.z * far * px, max(0.0, uEdge.x - 0.6 * px));
  float cov = clamp(d / px + 0.5, 0.0, 1.0) * smoothstep(-0.99, -0.86, raw); /* the distance scale ends at -1: never paint the far sea of the page, however small the picture */
  vec2 e = min(vAt.xy, uPage.xy - vAt.xy) * uEdge.y; /* 0 at the border of the page, 1 at the box of the hull */
  cov *= smoothstep(0.5, 0.66, min(e.x, e.y)); /* the small mip levels mix in the next page there */
  vec2 big = vec2(clamp((vAt.x - uHull.x) * uHull.y, -1.0, 1.0), 0.0);
  float along = (vAt.y - uHull.z) * uHull.w;
  big.y = clamp((along - 0.5) * 1.4, -0.7, 0.7);
  vec3 M = vec3(toShip(uMoon.xy), uMoon.z);
  vec4 outc = vec4(0.0);

  if (cov > 0.0) {
    vec4 b = mix(texture2D(uMainSampler, vB.xy), texture2D(uMainSampler, vB.zw), vScale.w);
    vec2 nl = (b.xy * 255.0 - 128.0) / 127.0;
    vec3 n = vec3(nl, sqrt(max(0.04, 1.0 - dot(nl, nl))));
    vec3 alb = a.rgb * a.rgb;
    vec3 tone = alb / max(0.0005, max(alb.r, max(alb.g, alb.b)));
    alb = mix(alb, alb * ${f(DAY_LIFT[0])} + tone * ${f(DAY_LIFT[1])}, uDay.x);
    float sh = 1.0 - (1.0 - mix(litFrom(vS.xy, vScale.x, M.xy), litFrom(vS.zw, vScaleB, M.xy), vScale.y)) * uRimA.z;
    float ndl = max(dot(n, M), 0.0) * sh * (1.0 + ${f(FORM_MOON)} * dot(big, M.xy));
    vec3 H = normalize(M + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(n, H), 0.0), 18.0) * b.z * ${f(GLOSS_GAIN)} * sh * (1.0 - 0.72 * n.z);
    vec3 hue = mix(vec3(1.0), tone, ${f(GLOSS_HUE)});
    vec3 x = alb * (uSky * (0.5 + 0.5 * n.z) + uMoonColor * ndl + uBounce * max(0.0, -dot(n.xy, M.xy))) + uMoonColor * hue * spec;

    /* short lights: warm = blasts, muzzles, fires; cool = searchlights, flares */
    vec3 warm = vec3(0.0);
    vec3 cool = vec3(0.0);
    vec3 shine = vec3(0.0);
    for (int i = 0; i < NL; i++) {
      vec4 lc = uLc[i];
      if (lc.r + lc.g + lc.b > 0.004) {
        vec4 lp = uLp[i];
        vec4 ld = uLd[i];
        vec2 dl = lp.xy - vAt.zw;
        float dist = length(dl);
        float q = dist / lp.w;
        if (q < 1.0) {
          vec2 dw = dl / max(dist, 0.01);
          float att = 1.0 - q * q;
          if (lc.a > -1.5) att *= smoothstep(lc.a - 0.0015, lc.a + 0.0008, -dot(dw, ld.xy)) * smoothstep(ld.z, ld.z * 1.6 + 1.0, dist);
          else if (ld.w > 0.5) {
            float r0 = dist / ${f(LAMP_NEAR_M)};
            float r1 = dist / ${f(LAMP_FAR[1])};
            att *= ${f(1 - LAMP_FAR[0])} / (1.0 + r0 * r0) + ${f(LAMP_FAR[0])} / (1.0 + r1 * r1);
          }
          if (att > 0.002) {
            vec2 dir = toShip(dw);
            vec3 l3 = normalize(vec3(dir, lp.z / max(dist, lp.z * 0.5) + 0.05));
            float s = 1.0;
            if (i < NS || i == NW) s = 1.0 - (1.0 - litFrom(vS.xy, vScale.x, dir)) * smoothstep(3.0, 22.0, dist) * 0.9 * (1.0 - l3.z * l3.z);
            float form = clamp(0.5 + 0.85 * dot(big, dir), 0.0, 1.3);
            float nd = dot(n, l3);
            vec3 c = lc.rgb * att * s;
            vec3 dif = c * (max(0.0, (nd + 0.05) / 1.05) * (0.45 + 0.8 * form) + ${f(LAMP_FORM)} * form * form);
            if (ld.w > 0.5) warm += dif; else cool += dif;
            shine += c * pow(max(dot(n, normalize(l3 + vec3(0.0, 0.0, 1.0))), 0.0), 14.0) * b.z * 0.22 * (1.0 - 0.7 * n.z);
          }
        }
      }
    }
    vec3 all = warm + cool;
    float cap = ${f(LAMP_CAP)} / (${f(LAMP_CAP)} + max(all.r, max(all.g, all.b)));
    float lum = dot(alb, vec3(0.35, 0.45, 0.2));
    x += (mix(alb, vec3(lum * 1.1 + 0.07), ${f(LAMP_NEUTRAL)}) * warm + alb * cool + shine * hue) * cap;
    x /= 1.0 + uRimA.w * cap * max(all.r, max(all.g, all.b)); /* white boats: keep guns, shadows and the warm tint */

    vec3 col = sqrt(1.0 - exp(-${f(TONE_GAIN)} * x));
    col = mix(col, col * col * (3.0 - 2.0 * col), ${f(TONE_CURVE)}) + b.w * ${v3(GLOW_COLOR)};
    /* far view: small own boats become one white shape; the rim never gets thinner than a pixel */
    col = mix(col, max(col, uRim.rgb * 0.94), uRim.w * far);
    float rw = max(${f(RIM_WIDTH_UNITS)}, mix(uRimPx.x, uRimPx.y, far) * px);
    rw = min(rw, max(1.5 * px, ${f(RIM_BEAM_SHARE)} * uEdge.z / uHull.y)); /* the rim must not cover the deck */
    float band = clamp(1.0 - abs(d - rw * 0.5) / rw, 0.0, 1.0);
    vec2 outw = normalize(vec2(big.x, big.y * 0.4) + vec2(0.0001, 0.0));
    float side = mix(uRimPx.w, 1.0, smoothstep(-0.5, 0.6, dot(outw, M.xy) * 1.27));
    vec3 rim = uRim.rgb * side;
    rim += (vec3(1.0) - exp(-(warm + cool * 0.4) * cap * 0.5)) * (vec3(1.0, 0.86, 0.66) - rim) * 0.8;
    col = mix(col, rim, band * mix(uRimA.x, uRimA.y, far));
    outc = vec4(col * vTint.rgb * cov, cov);
  }

  if (cov < 1.0 && vScale.z > 0.5) {
    float gap = max(0.0, -d);
    float fade = clamp(min(e.x, e.y) * 2.2 - 0.5, 0.0, 1.0);
    /* shadow on the sea: the distance field read towards the moon (2 taps), so its edge is smooth */
    vec2 to = normalize(M.xy) * uCast;
    vec2 lo = vec2(1.0 / vPose.w) - vAt.xy; /* stay inside this page */
    vec2 hi = uPage.xy - 1.0 / vPose.w - vAt.xy;
    vec2 sc = vPose.w * uPage.zw;
    float n0 = (texture2D(uMainSampler, vA.zw + clamp(to * 0.5, lo, hi) * sc).a * 255.0 - 128.0) / 127.0 * uEdge.x;
    float n1 = (texture2D(uMainSampler, vA.zw + clamp(to, lo, hi) * sc).a * 255.0 - 128.0) / 127.0 * uEdge.x;
    float shd = max(smoothstep(-1.2, 1.6, n0), 0.85 * smoothstep(-2.4, 2.4, n1));
    float lim = 1.0 - smoothstep(uEdge.x * 0.45, uEdge.x * 0.95, gap);
    float g0 = max(${f(SEA_CONTACT[0])}, ${f(SEA_CONTACT[1])} * px);
    float dark = 1.0 - (1.0 - ${f(SEA_CONTACT[2])} * exp(-gap * gap / (g0 * g0))) * (1.0 - ${f(SEA_SHADE[1])} * exp(-gap / (${f(SEA_SHADE[0])} * uEdge.x)) * lim) * (1.0 - ${f(SEA_SHADOW)} * shd);
    dark *= fade * (1.0 - 0.35 * uDay.x);
    /* one foam line around the hull: strong at the bow, faint amidships, closed around the transom */
    float u = vAt.y * uEdge.z * uEdge.w;
    float sd = 1.7 * smoothstep(-0.35, 0.35, big.x); /* blended across the centre line: no seam off the bow and the transom */
    float no = 0.5 + 0.27 * sin(u * 0.13 + sd + uDay.y * 0.7) + 0.17 * sin(u * 0.29 - sd * 2.0 - uDay.y * 0.9) + 0.06 * sin(u * 0.61 + sd * 3.0 + uDay.y * 1.5);
    float wf = max(${f(FOAM_WIDTH[0])} * (0.75 + 0.6 * no), ${f(FOAM_WIDTH[1])} * px);
    float s = gap - g0;
    float foam = (s < 0.0 ? smoothstep(-0.7 * g0, 0.0, s) : exp(-s * s / (wf * wf))) * lim * mix(1.0, ${f(FOAM_FAR)}, smoothstep(0.9, 2.2, px));
    foam *= mix(mix(${f(FOAM_ALPHA[0])}, ${f(FOAM_ALPHA[1])}, smoothstep(0.03, 0.32, along)), ${f(FOAM_ALPHA[2])}, smoothstep(0.82, 1.0, along)) * (0.62 + 0.76 * no) * (1.0 - 0.6 * shd) * fade;
    vec3 fc = mix(${v3(FOAM_COLOR)}, ${v3(FOAM_DAY_COLOR)}, uDay.x);
    outc += vec4(fc * foam, 1.0 - (1.0 - foam) * (1.0 - dark)) * (1.0 - cov);
  }
  gl_FragColor = outc * vTint.a;
}
`;
