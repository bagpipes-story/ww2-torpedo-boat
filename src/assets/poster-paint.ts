// 任務の一枚絵を組む（v0.13.3）: 空・陸・海 → 奥の艦と煙 → 手前の艇。光る物（炎・閃光・照明弾・曳光弾）は別に足せる＝画面ではゆっくり明滅する層。Phaser なし。
import { POSTER_PALETTES, POSTER_THUMB, POSTERS } from '../config/title-poster-config';
import type { PosterCtx, PosterPalette, PosterSpec } from '../config/title-poster-types';
import { paintBackFx, paintBeam, paintGlowFx } from './poster-fx';
import { POSTER_H, POSTER_W, paintAir, paintSea, rgba } from './poster-scene';
import { paintShip, paintWake } from './poster-ships';

export function posterOf(missionId: string): { spec: PosterSpec; pal: PosterPalette } {
  const spec = POSTERS[missionId];
  const pal = spec && POSTER_PALETTES[spec.palette];
  if (!spec || !pal) throw new Error(`任務の一枚絵が無い: ${missionId}`);
  return { spec, pal };
}

/** 暗い層（空・陸・海・艦・艇）を描く仕事の並び（順に全部やると 1 枚。画面では 1 コマに 1 つずつ） */
export function posterBaseSteps(ctx: PosterCtx, missionId: string): (() => void)[] {
  const { spec: s, pal: p } = posterOf(missionId);
  return [
    () => paintAir(ctx, s, p),
    () => paintSea(ctx, s, p),
    () => {
      s.fx.forEach((f, i) => { if (f.t === 'cave' || f.t === 'smoke' || f.t === 'plane') paintBackFx(ctx, f, p, s.seed + 100 + i); });
      s.ships.forEach((k, i) => { paintShip(ctx, k, p); paintWake(ctx, k, p, s.seed + 200 + i); });
    },
    () => {
      s.fx.forEach((f, i) => { if (f.t === 'column' || f.t === 'torpedo' || f.t === 'heads') paintBackFx(ctx, f, p, s.seed + 100 + i); });
      s.boats.forEach((k, i) => { paintShip(ctx, k, p, p.rim, 0.95); paintWake(ctx, k, p, s.seed + 300 + i); });
    },
  ];
}
export function paintPosterBase(ctx: PosterCtx, missionId: string): void {
  for (const f of posterBaseSteps(ctx, missionId)) f();
}

/** 光る層（足し算） */
export function paintPosterGlow(ctx: PosterCtx, missionId: string): void {
  const { spec: s } = posterOf(missionId);
  s.fx.forEach((f, i) => paintGlowFx(ctx, f, s.seed + 400 + i));
}

/** 札の小さい絵: 見せたい所を切り出して 1 枚に（探照灯と光る物も焼き込む） */
export function paintPosterThumb(ctx: PosterCtx, missionId: string, w: number, h: number): void {
  const { spec: s, pal } = posterOf(missionId);
  const t = POSTER_THUMB;
  const k = Math.max(w / t.w, h / t.h);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.translate((w - t.w * k) / 2, (h - t.h * k) / 2);
  ctx.scale(k, k);
  ctx.translate(-t.x, -t.y);
  paintPosterBase(ctx, missionId);
  ctx.globalCompositeOperation = 'lighter';
  for (const b of s.beams) paintBeam(ctx, b);
  paintPosterGlow(ctx, missionId);
  ctx.restore();
  // 小さくても読めるように明るくし、番号と題の下だけなだらかに暗くする
  if (!pal.day) {
    ctx.save();
    ctx.globalCompositeOperation = 'color-dodge';
    ctx.fillStyle = 'rgb(84,84,84)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  const shade = (y0: number, y1: number, a: number): void => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, `rgba(3,7,14,${a})`);
    g.addColorStop(0.45, `rgba(3,7,14,${a * 0.72})`);
    g.addColorStop(1, 'rgba(3,7,14,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0));
  };
  shade(h, h * 0.42, 0.9);
  shade(0, h * 0.34, 0.6);
}

export { POSTER_H, POSTER_W, rgba };
