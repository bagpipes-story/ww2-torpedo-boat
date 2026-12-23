// 任務の一枚絵の空・陸・海（v0.13.3。Title の選択画面）。夜の海を横から見た絵を Canvas 2D でコードで描く（外部の画像を使わない。CLAUDE.md §2「アート」）。
// 座標は 1584 × 720 の絵の px（呼ぶ側が ctx.scale で大きさを替える＝札の小さい絵も同じ式）。乱数は種から（同じ絵はいつも同じ）。Phaser なし。
import type { PosterCtx, PosterLight, PosterPalette, PosterSpec } from '../config/title-poster-types';

export const POSTER_W = 1584;
export const POSTER_H = 720;

/** 種から 0〜1 の乱数（mulberry32。絵の細部だけ） */
export function posterRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rgba(c: number, a: number): string {
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

export function mix(a: number, b: number, t: number): number {
  const m = (s: number): number => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** 丸いにじんだ光（足し算の合成は呼ぶ側） */
export function glow(ctx: PosterCtx, x: number, y: number, r: number, c: number, a: number, ry = r): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / r);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(0.35, rgba(c, a * 0.42));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

export function paintSky(ctx: PosterCtx, s: PosterSpec, p: PosterPalette): void {
  const h = s.horizon;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgba(p.skyTop, 1));
  g.addColorStop(0.55, rgba(p.skyMid, 1));
  g.addColorStop(1, rgba(p.skyLow, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, POSTER_W, h + 2);
  const rnd = posterRng(s.seed);
  for (let i = 0; i < p.stars; i++) {
    const x = rnd() * POSTER_W;
    const y = rnd() * rnd() * h * 0.92;
    const b = rnd();
    const r = b > 0.94 ? 1.7 : b > 0.7 ? 1.1 : 0.7;
    ctx.fillStyle = rgba(0xdce8ff, (0.2 + 0.6 * b) * (1 - y / h) ** 0.7);
    ctx.fillRect(x, y, r, r);
  }
}

/** 月（lit は光る割合 0〜1。欠けは空の色の円で） */
export function paintMoon(ctx: PosterCtx, s: PosterSpec, p: PosterPalette): void {
  const m = s.moon;
  if (!m) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, m.x, m.y, m.r * 9, 0x6f8fb8, 0.34);
  glow(ctx, m.x, m.y, m.r * 3.2, 0xb8cbe6, 0.4);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  // 半月: 右の半分の弧と、内側の楕円の弧
  ctx.translate(m.x, m.y);
  ctx.rotate(m.tilt);
  ctx.arc(0, 0, m.r, -Math.PI / 2, Math.PI / 2);
  const k = 2 * m.lit - 1;
  ctx.ellipse(0, 0, Math.abs(k) * m.r, m.r, 0, Math.PI / 2, -Math.PI / 2, k < 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(m.r, 0, -m.r * 0.6, 0);
  g.addColorStop(0, '#fbf6e4');
  g.addColorStop(1, rgba(mix(0xe6dcc0, p.skyMid, 0.35), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

export function paintClouds(ctx: PosterCtx, s: PosterSpec, p: PosterPalette): void {
  const rnd = posterRng(s.seed + 11);
  for (let b = 0; b < s.clouds; b++) {
    const cx = rnd() * POSTER_W;
    const cy = s.horizon * (0.18 + 0.62 * rnd());
    const w = 260 + 420 * rnd();
    const far = cy / s.horizon;
    for (let i = 0; i < 16; i++) {
      const x = cx + (rnd() - 0.5) * w * 1.5;
      const y = cy + (rnd() - 0.5) * 34 * (1.3 - far);
      const r = (60 + 120 * rnd()) * (1.25 - 0.6 * far);
      glow(ctx, x, y, r, rnd() > 0.45 ? p.cloudLit : p.cloudDark, 0.1 + 0.1 * rnd(), r * (0.16 + 0.14 * rnd()));
    }
  }
}

/** 木の梢の高さ px（丸い樹冠の重なり。x と種だけから） */
function canopy(x: number, seed: number): number {
  let top = 0;
  for (const [step, amp] of [[23, 6.5], [13, 4.6], [7, 2.6]] as const) {
    const i = Math.floor(x / step);
    for (let k = i - 1; k <= i + 1; k++) {
      const q = Math.sin(k * 127.1 + seed * 31.7 + step) * 43758.5453;
      const f = q - Math.floor(q);
      const d = (x - (k + 0.2 + 0.6 * f) * step) / (step * (0.45 + 0.3 * f));
      if (Math.abs(d) < 1) top = Math.max(top, amp * (0.45 + 0.75 * f) * Math.sqrt(1 - d * d));
    }
  }
  return top;
}

/** 島と山の影（far 0 = 手前の濃い影 … 1 = 遠くの霞） */
export function paintRidges(ctx: PosterCtx, s: PosterSpec, p: PosterPalette): void {
  for (const r of s.ridges) {
    const rnd = posterRng(r.seed);
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    const base = s.horizon + 1;
    const w = r.x1 - r.x0;
    const topAt = (x: number): number => {
      const u = (x - r.x0) / w;
      const env = Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, u))) * 1.25) ** (r.steep ? 0.55 : 0.85);
      const n = 0.62 + 0.2 * Math.sin(u * 7.1 + ph[0]!) + 0.13 * Math.sin(u * 15.7 + ph[1]!) + 0.06 * Math.sin(u * 37 + ph[2]!) + 0.025 * Math.sin(u * 83 + ph[3]!) + 0.018 * Math.sin(u * 171 + ph[4]!);
      if (r.cone) { // 裾の広い火山: 頂は欠けた火口の縁
        const k = Math.max(0, 1 - Math.abs(u - 0.5) * 2) ** 1.3;
        const lip = 0.84 + 0.05 * Math.sin(u * 61 + ph[0]!) + 0.03 * Math.sin(u * 143 + ph[1]!);
        return base - r.h * (Math.min(k * 1.12, lip - 0.06 * Math.max(0, k - 0.8)) + (0.05 * n - 0.03) * env);
      }
      const leaf = r.trees ? canopy(x, r.seed) * env : 0; // 木の梢（稜線そのものを細かく）
      return base - r.h * env * n - leaf;
    };
    ctx.beginPath();
    ctx.moveTo(r.x0, base);
    for (let x = r.x0; x <= r.x1; x += r.trees ? 2 : 4) ctx.lineTo(x, topAt(x));
    ctx.lineTo(r.x1, base);
    ctx.closePath();
    const c = mix(p.land, p.skyLow, r.far);
    const g = ctx.createLinearGradient(0, base - r.h, 0, base);
    g.addColorStop(0, rgba(mix(c, p.landLit, 0.2), 1));
    g.addColorStop(0.5, rgba(c, 1));
    g.addColorStop(1, rgba(mix(c, p.skyLow, 0.28), 1));
    ctx.fillStyle = g;
    ctx.fill();
    // 尾根の細い光（木の稜線は弱く）
    ctx.strokeStyle = rgba(p.landLit, (r.trees ? 0.16 : 0.3) * (1 - r.far * 0.6));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = r.x0 + w * 0.03; x <= r.x1 - w * 0.03; x += r.trees ? 2 : 4) ctx.lineTo(x, topAt(x));
    ctx.stroke();
  }
  // 水平線の靄
  const g = ctx.createLinearGradient(0, s.horizon - 46, 0, s.horizon + 14);
  g.addColorStop(0, rgba(p.skyLow, 0));
  g.addColorStop(0.75, rgba(p.haze, p.hazeA));
  g.addColorStop(1, rgba(p.haze, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, s.horizon - 46, POSTER_W, 60);
}

/** 海: 奥から手前へ細い光の筋を置き、灯り（月・炎・探照灯）の下ほど強く光らせる＝照り返しが勝手にできる */
export function paintSea(ctx: PosterCtx, s: PosterSpec, p: PosterPalette): void {
  for (const f of seaSteps(ctx, s, p, [])) f();
}

/** 海を描く仕事の並び（v0.13.6。cuts は奥 0〜手前 1 の切れ目。乱数は続きから引くので、どう切っても paintSea と同じ画素） */
export function seaSteps(ctx: PosterCtx, s: PosterSpec, p: PosterPalette, cuts: readonly number[]): (() => void)[] {
  const h = s.horizon;
  const rnd = posterRng(s.seed + 23);
  const lights: PosterLight[] = [...s.lights];
  if (s.moon) lights.push({ x: s.moon.x, c: 0xc9d8ee, a: 0.55 * s.moon.lit + 0.25, w: 46 });
  const depth = POSTER_H - h;
  let y = h + 2;
  const base = (): void => {
    const g = ctx.createLinearGradient(0, h, 0, POSTER_H);
    g.addColorStop(0, rgba(p.seaFar, 1));
    g.addColorStop(0.3, rgba(p.seaMid, 1));
    g.addColorStop(1, rgba(p.seaNear, 1));
    ctx.fillStyle = g;
    ctx.fillRect(0, h, POSTER_W, POSTER_H - h);
  };
  const rows = (to: number): void => {
    while (y < to) {
      const t = (y - h) / depth;
      const n = Math.round(74 - 46 * t);
      for (let i = 0; i < n; i++) {
        const x = rnd() * POSTER_W;
        const len = (7 + 34 * rnd()) * (0.35 + 2.2 * t);
        const th = 0.7 + 2.6 * t * rnd();
        const yy = y + rnd() * (3 + 9 * t);
        const up = rnd() > 0.45;
        ctx.fillStyle = up ? rgba(p.seaGlint, 0.05 + 0.13 * rnd()) : rgba(p.seaDark, 0.1 + 0.2 * rnd());
        wave(ctx, x, yy, len, th);
      }
      for (const l of lights) {
        const m = Math.round(7 + 9 * l.a);
        for (let i = 0; i < m; i++) {
          const spread = l.w * (0.55 + 2.4 * t);
          const x = l.x + (rnd() + rnd() + rnd() - 1.5) * 1.15 * spread;
          const fall = Math.max(0, 1 - (l.reach ? t / l.reach : t * 0.72));
          ctx.fillStyle = rgba(l.c, l.a * fall * (0.16 + 0.5 * rnd()));
          wave(ctx, x, y + rnd() * (3 + 9 * t), (6 + 24 * rnd()) * (0.4 + 1.5 * t), 0.8 + 2 * t * rnd());
        }
      }
      y += 3 + 11 * t;
    }
  };
  return [...cuts, 1].map((c, i) => () => {
    if (i === 0) base();
    rows(h + depth * c);
  });
}

/** 波の 1 筋（両端が細い） */
function wave(ctx: PosterCtx, x: number, y: number, len: number, th: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, len, th, 0, 0, 6.29);
  ctx.fill();
}

/** 海より上（空・月・雲・陸） */
export function paintAir(ctx: PosterCtx, s: PosterSpec, p: PosterPalette): void {
  paintSky(ctx, s, p);
  paintMoon(ctx, s, p);
  paintClouds(ctx, s, p);
  paintRidges(ctx, s, p);
}
