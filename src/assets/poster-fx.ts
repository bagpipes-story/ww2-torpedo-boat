// 任務の一枚絵の灯り・炎・水柱・機（v0.13.3）。光る物は呼ぶ側が別の層（足し算）へ描き、画面でゆっくり明滅させる。Phaser なし。
import type { PosterBeam, PosterCtx, PosterFx, PosterPalette } from '../config/title-poster-types';
import { glow, posterRng, rgba } from './poster-scene';

/** 探照灯の光の筋（根元が細く先が広い。x 0 → len） */
export function paintBeamShape(ctx: PosterCtx, len: number, half: number, a: number): void {
  for (const [k, q] of [[1, 0.34], [0.6, 0.4], [0.28, 0.5]] as const) {
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, rgba(0xdff0ff, a * q));
    g.addColorStop(0.35, rgba(0xbfdcff, a * q * 0.62));
    g.addColorStop(1, rgba(0x9cc4f0, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -1.4 * k);
    ctx.lineTo(len, -half * k);
    ctx.lineTo(len, half * k);
    ctx.lineTo(0, 1.4 * k);
    ctx.closePath();
    ctx.fill();
  }
}

export function paintBeam(ctx: PosterCtx, b: PosterBeam): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.ang);
  paintBeamShape(ctx, b.len, b.half, b.a);
  ctx.restore();
}

/** 艦の後ろに置く煙・水柱など（光らない層） */
export function paintBackFx(ctx: PosterCtx, f: PosterFx, p: PosterPalette, seed: number): void {
  const rnd = posterRng(seed);
  if (f.t === 'smoke') {
    for (let i = 0; i < 46; i++) {
      const u = i / 46;
      const r = f.s * (0.1 + 0.5 * u) * (0.75 + 0.5 * rnd());
      const x = f.x + f.lean * f.s * u * u * 2.4 + (rnd() - 0.5) * f.s * (0.12 + 0.5 * u);
      const y = f.y - f.s * 1.9 * u + (rnd() - 0.5) * f.s * 0.2;
      const lit = f.warm !== undefined && rnd() > 0.35 + u;
      glow(ctx, x, y, r, lit ? f.warm! : rnd() > 0.5 ? p.hull : p.cloudDark, lit ? 0.3 * (1 - u) : 0.5 * (1 - u * 0.75), r * 0.85);
    }
  } else if (f.t === 'column') {
    const c = f.warm ?? 0xc7d8e8;
    for (let i = 0; i < 90; i++) {
      const u = rnd();
      const spread = f.h * (0.05 + 0.13 * u ** 2.2);
      const r = f.h * (0.03 + 0.05 * rnd()) * (1 + 0.7 * u);
      glow(ctx, f.x + (rnd() - 0.5) * 2 * spread, f.y - f.h * u, r, c, 0.1 + 0.2 * rnd() * (1 - 0.5 * u), r * 1.4);
    }
    for (let i = 0; i < 40; i++) {
      const u = 0.55 + 0.5 * rnd();
      ctx.fillStyle = rgba(c, 0.25 + 0.4 * rnd());
      const q = 0.8 + 1.8 * rnd();
      ctx.fillRect(f.x + (rnd() - 0.5) * f.h * 0.42 * u, f.y - f.h * u, q, q * 1.6);
    }
    glow(ctx, f.x, f.y, f.h * 0.34, c, 0.4, f.h * 0.06);
  } else if (f.t === 'plane') {
    paintPlane(ctx, f.x, f.y, f.s, f.kind, f.rot, p);
  } else if (f.t === 'torpedo') {
    for (let i = 0; i < 90; i++) {
      const u = rnd();
      const t = u ** 1.25;
      const x = f.x0 + (f.x1 - f.x0) * t;
      const y = f.y0 + (f.y1 - f.y0) * t;
      const k = 1 - t;
      ctx.fillStyle = rgba(p.seaGlint, (0.1 + 0.4 * rnd()) * (0.35 + 0.65 * k));
      ctx.beginPath();
      ctx.ellipse(x + (rnd() - 0.5) * 9 * k, y + (rnd() - 0.5) * 5 * k, 2 + 13 * k * rnd(), 0.7 + 1.8 * k * rnd(), 0, 0, 6.29);
      ctx.fill();
    }
  } else if (f.t === 'heads') {
    const r2 = posterRng(f.seed);
    for (let i = 0; i < f.n; i++) {
      const x = f.x + (r2() - 0.5) * f.w;
      const y = f.y + (r2() - 0.5) * f.w * 0.16;
      const q = 2.2 + 1.5 * r2();
      ctx.fillStyle = rgba(0xd9843a, 0.95); // 救命胴衣
      ctx.beginPath(); ctx.ellipse(x, y + q * 0.6, q * 1.5, q * 0.7, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = rgba(0x1c2228, 0.95);
      ctx.beginPath(); ctx.arc(x, y - q * 0.5, q * 0.78, 0, 6.29); ctx.fill();
      ctx.fillStyle = rgba(0xe8f0f5, 0.5);
      ctx.beginPath(); ctx.ellipse(x, y + q * 1.3, q * 2.3, q * 0.35, 0, 0, 6.29); ctx.fill();
    }
  } else if (f.t === 'cave') {
    ctx.fillStyle = rgba(0x0a0d10, 0.95);
    ctx.beginPath();
    ctx.moveTo(f.x - f.w / 2, f.y);
    ctx.bezierCurveTo(f.x - f.w / 2, f.y - f.h * 1.25, f.x + f.w / 2, f.y - f.h * 1.25, f.x + f.w / 2, f.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(p.landLit, 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** 機の影: carrier = 単発の艦載機・boat = 4 発の飛行艇（どちらも斜め前下から。s は翼の幅） */
function paintPlane(ctx: PosterCtx, x: number, y: number, s: number, kind: 'carrier' | 'boat', rot: number, p: PosterPalette): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = rgba(p.hull, 0.96);
  const poly = (pts: readonly (readonly [number, number])[]): void => {
    ctx.beginPath();
    pts.forEach(([a, b], i) => (i === 0 ? ctx.moveTo(a * s, b * s) : ctx.lineTo(a * s, b * s)));
    ctx.closePath();
    ctx.fill();
  };
  if (kind === 'carrier') {
    poly([[-0.5, -0.015], [-0.44, -0.05], [-0.06, -0.012], [0.06, -0.012], [0.44, -0.05], [0.5, -0.015], [0.06, 0.055], [-0.06, 0.055]]);
    ctx.beginPath(); ctx.ellipse(0, 0.012, 0.062 * s, 0.07 * s, 0, 0, 6.29); ctx.fill();
    poly([[-0.17, -0.075], [-0.16, -0.092], [0.16, -0.092], [0.17, -0.075]]);
    poly([[-0.012, -0.06], [-0.006, -0.17], [0.006, -0.17], [0.012, -0.06]]);
    ctx.strokeStyle = rgba(p.rim, 0.35); ctx.lineWidth = Math.max(0.7, s * 0.012);
    ctx.beginPath(); ctx.arc(0, 0.012 * s, 0.1 * s, 0, 6.29); ctx.stroke();
  } else {
    // 4 発の飛行艇を斜め下から: 長い真っ直ぐな翼・太い胴・双尾翼（PB2Y）
    ctx.scale(1, 0.62);
    ctx.rotate(-0.42);
    const lit = (pts: readonly (readonly [number, number])[], a: number): void => { ctx.fillStyle = rgba(p.rim, a); poly(pts); ctx.fillStyle = rgba(p.hull, 0.98); };
    poly([[-0.045, -0.5], [0.05, -0.5], [0.085, -0.05], [0.085, 0.05], [0.05, 0.5], [-0.045, 0.5], [-0.075, 0.05], [-0.075, -0.05]]); // 翼（機首は右）
    poly([[-0.4, -0.012], [-0.1, -0.05], [0.18, -0.052], [0.3, -0.03], [0.335, 0], [0.3, 0.03], [0.18, 0.052], [-0.1, 0.05], [-0.4, 0.012]]);
    poly([[-0.4, -0.15], [-0.32, -0.15], [-0.31, 0.15], [-0.4, 0.15]]); poly([[-0.43, -0.165], [-0.29, -0.165], [-0.29, -0.142], [-0.43, -0.142]]); poly([[-0.43, 0.142], [-0.29, 0.142], [-0.29, 0.165], [-0.43, 0.165]]);
    for (const e of [-0.26, -0.13, 0.13, 0.26]) poly([[0, e - 0.019], [0.12, e - 0.016], [0.132, e], [0.12, e + 0.016], [0, e + 0.019]]);
    lit([[0.05, -0.5], [0.085, -0.05], [0.077, -0.05], [0.042, -0.5]], 0.5); lit([[0.085, 0.05], [0.05, 0.5], [0.042, 0.5], [0.077, 0.05]], 0.5); lit([[0.18, -0.052], [0.3, -0.03], [0.335, 0], [0.29, -0.022], [0.17, -0.042]], 0.45); lit([[-0.32, -0.142], [-0.31, 0.142], [-0.317, 0.142], [-0.327, -0.142]], 0.4);
  }
  ctx.restore();
}

/** 光る物（足し算の層）: 炎・閃光・照明弾・曳光弾・爆発 */
export function paintGlowFx(ctx: PosterCtx, f: PosterFx, seed: number): void {
  const rnd = posterRng(seed);
  if (f.t === 'fire') {
    glow(ctx, f.x, f.y - f.s * 0.2, f.s * 2.4, 0xff7a2a, 0.4);
    for (let i = 0; i < 26; i++) {
      const u = rnd();
      const r = f.s * (0.12 + 0.26 * (1 - u)) * (0.7 + 0.6 * rnd());
      glow(ctx, f.x + (rnd() - 0.5) * f.s * (0.9 - 0.5 * u), f.y - f.s * 0.95 * u, r, u > 0.55 ? 0xff5a1e : u > 0.25 ? 0xff9a3a : 0xffe0a0, 0.55 - 0.3 * u, r * 1.5);
    }
  } else if (f.t === 'flash') {
    glow(ctx, f.x, f.y, f.s * 2.6, 0xff9a4a, 0.42);
    glow(ctx, f.x, f.y, f.s, 0xffe6b8, 0.95);
    glow(ctx, f.x, f.y, f.s * 2.2, 0xffd79a, 0.6, f.s * 0.24);
  } else if (f.t === 'blast') {
    glow(ctx, f.x, f.y - f.s * 0.3, f.s * 3.6, 0xff6a24, 0.5);
    for (let i = 0; i < 60; i++) {
      const u = rnd();
      const an = -Math.PI * (0.12 + 0.76 * rnd());
      const d = f.s * (0.2 + 1.25 * u);
      const r = f.s * (0.42 - 0.26 * u) * (0.6 + 0.8 * rnd());
      glow(ctx, f.x + Math.cos(an) * d * 0.72, f.y + Math.sin(an) * d, r, u > 0.65 ? 0xe0401a : u > 0.35 ? 0xff8a30 : 0xffe9bd, 0.5 - 0.28 * u);
    }
    // 飛び散る破片の弧（放り上がって落ちる。長さも明るさもばらばら）
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const an = -Math.PI * (0.14 + 0.72 * rnd());
      const v = f.s * (1.2 + 2 * rnd() ** 1.6);
      const t0 = 0.45 + 0.35 * rnd();
      const at = (t: number): [number, number] => [f.x + Math.cos(an) * v * t, f.y - f.s * 0.3 + Math.sin(an) * v * t + 0.95 * f.s * t * t];
      const t1 = t0 + 0.05 + 0.1 * rnd();
      const [ax, ay] = at(t0);
      const [bx, by] = at(t1);
      ctx.strokeStyle = rgba(rnd() > 0.4 ? 0xffb060 : 0xffe2b0, 0.35 + 0.5 * rnd());
      ctx.lineWidth = 0.7 + 1.1 * rnd();
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
  } else if (f.t === 'flare') {
    glow(ctx, f.x, f.y, f.s * 7, 0xbfe0c8, 0.26);
    glow(ctx, f.x, f.y, f.s * 2.4, 0xe6fff0, 0.6);
    glow(ctx, f.x, f.y, f.s * 0.7, 0xffffff, 1);
    ctx.strokeStyle = rgba(0xdcefe4, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(f.x, f.y - f.s * 1.9, f.s * 0.55, Math.PI, 0); ctx.stroke();
  } else if (f.t === 'tracer') {
    ctx.lineCap = 'round';
    for (let i = 0; i < f.n; i++) {
      const u = (i + 0.5 * rnd()) / f.n;
      const at = (v: number): [number, number] => [f.x0 + (f.x1 - f.x0) * v, f.y0 + (f.y1 - f.y0) * v - f.sag * 4 * v * (1 - v)];
      const [ax, ay] = at(u);
      const [bx, by] = at(Math.min(1, u + 0.032));
      ctx.strokeStyle = rgba(f.c, 0.95);
      ctx.lineWidth = 2.2 * (1 - 0.55 * u);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      glow(ctx, bx, by, 9 * (1 - 0.5 * u), f.c, 0.4);
    }
    glow(ctx, f.x0, f.y0, 20, 0xffd79a, 0.7);
  }
}
