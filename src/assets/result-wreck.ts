// Result の一枚絵の「失った夜」の細部（v0.13.6）: 色を抜く・喫水線の泡・漂う物・浅瀬・霧・うねり・雨。乱数は種から。Phaser なし。
import type { PosterCtx, PosterPalette, PosterShip } from '../config/title-poster-types';
import { glow, mix, posterRng, rgba } from './poster-scene';
import { paintShip } from './poster-ships';

/** 任務の一枚絵の色から色味を抜いて暗くする（gray 0〜1 灰へ・dark 0〜1 闇へ） */
export function drainPalette(p: PosterPalette, gray: number, dark: number): PosterPalette {
  const f = (c: number): number => {
    const g = Math.round(((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15);
    return mix(mix(c, (g << 16) | (Math.min(255, Math.round(g * 1.06)) << 8) | Math.min(255, Math.round(g * 1.18)), gray), 0x05090f, dark);
  };
  return { ...p, skyTop: f(p.skyTop), skyMid: f(p.skyMid), skyLow: f(p.skyLow), cloudLit: f(p.cloudLit), cloudDark: f(p.cloudDark), land: f(p.land), landLit: f(p.landLit), haze: f(p.haze), seaFar: f(p.seaFar), seaMid: f(p.seaMid), seaGlint: f(p.seaGlint) };
}

const dab = (ctx: PosterCtx, x: number, y: number, rx: number, ry: number): void => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 6.29);
  ctx.fill();
};

/** 沈む船体を囲む泡: 奥の半分は細く、手前の半分は厚い。外へ 3 重の輪が広がる（cx・rx は船体が海を切る断面の中央と半分の幅、k は荒れ具合） */
export function paintWaterline(ctx: PosterCtx, p: PosterPalette, cx: number, y: number, rx: number, seed: number, k: number): void {
  const rnd = posterRng(seed);
  for (let ring = 0; ring < 4; ring++) {
    const r = 1 + ring * 0.62;
    const n = Math.round((110 + ring * 34) * k);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283;
      const front = Math.sin(a);
      if (ring === 0 && front < 0) continue; // 船体の後ろ
      const j = 1 + (rnd() - 0.5) * (0.12 + 0.1 * ring);
      ctx.fillStyle = rgba(p.seaGlint, (0.14 + 0.56 * rnd()) * (0.4 + 0.6 * Math.max(0, front)) * 0.62 ** ring);
      dab(ctx, cx + Math.cos(a) * rx * r * j, y + 2 + front * 12 * r * j, 3 + 11 * rnd() * r, 0.7 + (front > 0 ? 1.7 : 0.8) * rnd() * k);
    }
  }
  // 船体の中から上がる空気の泡
  for (let i = 0; i < 90 * k; i++) {
    const u = rnd() + rnd() - 1;
    ctx.fillStyle = rgba(mix(p.seaGlint, 0xffffff, 0.5), 0.2 + 0.5 * rnd());
    const q = 0.7 + 2.1 * rnd() * (1 - Math.abs(u));
    dab(ctx, cx + u * rx * 1.05, y + 1 + 8 * rnd() * (1 - u * u), q * 1.7, q);
  }
}

/** 漂う物: 板・木箱・救命浮環。どれも半分沈み、足元に波の輪（乗員は描かない） */
export function paintDebris(ctx: PosterCtx, p: PosterPalette, wl: number, rough: boolean): void {
  const wood = mix(p.hull, p.rim, 0.22);
  const lit = mix(p.rim, 0xffffff, 0.1);
  const ripple = (x: number, y: number, w: number): void => {
    ctx.fillStyle = rgba(p.seaDark, 0.5);
    dab(ctx, x, y + 2, w * 0.66, w * 0.1);
    ctx.strokeStyle = rgba(p.seaGlint, 0.34);
    ctx.lineWidth = 1.1;
    for (const k of [0.78, 1.12]) {
      ctx.beginPath();
      ctx.ellipse(x, y + 2, w * k, w * k * 0.13, 0, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  };
  const plank = (x: number, y: number, w: number, h: number, rot: number): void => {
    ripple(x, y, w * 0.6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = rgba(wood, 1);
    ctx.beginPath();
    ctx.moveTo(-w / 2, 1);
    ctx.lineTo(-w / 2 + h * 0.8, -h);
    ctx.lineTo(w / 2 - h * 0.2, -h);
    ctx.lineTo(w / 2 + h * 0.3, -h * 0.45);
    ctx.lineTo(w / 2 - h * 0.6, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(lit, 0.6);
    ctx.fillRect(-w / 2 + h * 0.8, -h - 0.6, w - h, 1.4);
    ctx.restore();
  };
  const jog = rough ? 9 : 0;
  plank(934, wl + 20 + jog, 62, 5.5, -0.07);
  plank(1420, wl + 22 - jog, 74, 6.5, 0.05);
  plank(916, wl - 16, 34, 3.4, 0.1);
  // 木箱: 上の面と横の面
  {
    const x = 1352;
    const y = wl - 6 + jog;
    ripple(x, y, 26);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.16);
    ctx.fillStyle = rgba(mix(wood, p.hull, 0.3), 1);
    ctx.fillRect(-13, -12, 26, 13);
    ctx.fillStyle = rgba(mix(wood, p.rim, 0.3), 1);
    ctx.beginPath();
    ctx.moveTo(-13, -12);
    ctx.lineTo(-6, -17);
    ctx.lineTo(19, -17);
    ctx.lineTo(13, -12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(p.hull, 0.6);
    ctx.fillRect(-13, -7, 26, 1.4);
    ctx.fillRect(-1, -12, 1.4, 13);
    ctx.restore();
  }
  // 救命浮環: 楕円の輪に 4 つの帯
  {
    const x = 1012;
    const y = wl + 35 + jog;
    ripple(x, y, 24);
    ctx.lineCap = 'butt';
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = rgba(i % 2 ? 0xb3543c : mix(p.rim, 0xffffff, 0.35), 0.92);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 17, 6.4, -0.08, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
      ctx.stroke();
    }
  }
}

/** 座礁: 海の下に透ける浅瀬・乗り上げた艇・砕ける波・低い岩 */
export function paintShoal(ctx: PosterCtx, p: PosterPalette, b: PosterShip, seed: number): void {
  const rnd = posterRng(seed);
  const y = b.y + 4;
  const sand = mix(p.seaGlint, 0x8a8f6c, 0.45);
  for (const [rx, ry, a] of [[430, 40, 0.16], [340, 30, 0.2], [250, 21, 0.24]] as const) glow(ctx, b.x + 60, y + 12, rx, sand, a, ry);
  const rock = (x: number, h: number, w: number, dy: number): void => {
    const n = 7;
    const top: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      top.push([x - w / 2 + w * u, y + dy - h * Math.sin(Math.PI * u) ** 0.7 * (0.72 + 0.42 * rnd())]);
    }
    ctx.fillStyle = rgba(mix(p.hull, p.seaMid, 0.18), 1);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + dy + 3);
    for (const [a, c] of top) ctx.lineTo(a, c);
    ctx.lineTo(x + w / 2, y + dy + 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(p.rim, 0.5);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    top.slice(1, -2).forEach(([a, c], i) => (i ? ctx.lineTo(a, c) : ctx.moveTo(a, c)));
    ctx.stroke();
    ctx.fillStyle = rgba(p.seaGlint, 0.55);
    for (let i = 0; i < w * 0.5; i++) dab(ctx, x + (rnd() - 0.5) * w * 1.15, y + dy + 2 + 3 * rnd(), 2 + 7 * rnd(), 0.8 + 1.4 * rnd());
  };
  rock(b.x + b.len * 0.36, 26, 92, -6);
  rock(b.x + b.len * 0.58, 15, 58, -3);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1584, y + 4);
  ctx.clip();
  paintShip(ctx, b, p, p.rim, 0.95);
  ctx.restore();
  rock(b.x + b.len * 0.2, 13, 70, 8);
  rock(b.x - b.len * 0.36, 9, 44, 6);
  // 寄せて砕ける波: 艇の足元の厚い泡と、手前へ 2 本の白い線
  for (let i = 0; i < 260; i++) {
    const u = rnd();
    ctx.fillStyle = rgba(p.seaGlint, 0.14 + 0.5 * rnd());
    dab(ctx, b.x + (u - 0.5) * b.len * 1.12, y + 3 + 8 * rnd() * rnd(), 4 + 15 * rnd(), 0.8 + 2.2 * rnd());
  }
  for (const [dy, w, a] of [[22, 330, 0.34], [38, 420, 0.24]] as const) {
    for (let i = 0; i < 120; i++) {
      const u = rnd() * 2 - 1;
      ctx.fillStyle = rgba(p.seaGlint, a * (0.3 + 0.7 * rnd()) * (1 - u * u));
      dab(ctx, b.x + 40 + u * w, y + dy + 7 * Math.sin(u * 5 + dy) + 3 * rnd(), 6 + 20 * rnd(), 0.8 + 1.5 * rnd());
    }
  }
}

/** 漂流: 海の上に薄い霧の帯（広い海に艇が 1 隻だけ） */
export function paintAdriftMist(ctx: PosterCtx, p: PosterPalette, y: number, seed: number): void {
  const rnd = posterRng(seed);
  for (let i = 0; i < 26; i++) {
    const u = i / 26;
    const far = u < 0.6;
    glow(ctx, 520 + 1150 * rnd(), far ? 262 + 44 * rnd() : y + 18 + 44 * rnd(), 190 + 240 * rnd(), p.haze, far ? 0.15 : 0.07, 9 + 13 * rnd());
  }
}

/** 荒波: 手前へ盛り上がるうねりと白い波頭 */
export function paintSwell(ctx: PosterCtx, p: PosterPalette, seed: number): void {
  const rnd = posterRng(seed);
  for (let k = 0; k < 7; k++) {
    const t = k / 6;
    const y0 = 306 + 330 * t ** 1.3;
    const amp = 5 + 26 * t;
    const ph = rnd() * 6.28;
    const at = (x: number): number => y0 - amp * (0.5 + 0.5 * Math.sin(x / (120 + 170 * t) + ph)) ** 2 - amp * 0.25 * Math.sin(x / (47 + 40 * t) + ph * 2);
    const g = ctx.createLinearGradient(0, y0 - amp, 0, y0 + amp * 1.7);
    g.addColorStop(0, rgba(mix(p.seaMid, p.seaGlint, 0.24), 0.62));
    g.addColorStop(0.45, rgba(p.seaMid, 0.42));
    g.addColorStop(1, rgba(p.seaNear, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, y0 + amp * 1.7);
    for (let x = 0; x <= 1584; x += 8) ctx.lineTo(x, at(x));
    ctx.lineTo(1584, y0 + amp * 1.7);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 1584;
      const crest = (y0 - at(x)) / amp;
      if (crest < 0.55) continue;
      ctx.fillStyle = rgba(p.seaGlint, (0.12 + 0.42 * rnd()) * crest);
      dab(ctx, x, at(x) + 1 + 4 * rnd() * (0.4 + t), (5 + 22 * rnd()) * (0.4 + t), 0.8 + 2 * t * rnd());
    }
  }
}

/** 雨: 風下へ傾いた細い筋（遠い雨は短く薄い）と、水平線にかかる雨の幕 */
export function paintRain(ctx: PosterCtx, p: PosterPalette, seed: number): void {
  const rnd = posterRng(seed);
  for (let i = 0; i < 9; i++) {
    const x = 560 + 1000 * rnd();
    glow(ctx, x, 210, 120 + 90 * rnd(), p.skyMid, 0.24, 130);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const near = rnd() ** 2;
    const x = rnd() * 1700;
    const y = rnd() * 640;
    const l = 12 + 46 * near;
    ctx.strokeStyle = rgba(p.rim, 0.07 + 0.2 * near);
    ctx.lineWidth = 0.8 + 0.9 * near;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - l * 0.34, y + l);
    ctx.stroke();
  }
}
