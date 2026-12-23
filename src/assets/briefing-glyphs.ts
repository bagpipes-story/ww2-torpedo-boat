// 出撃準備の小さい印（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 危険・計器・一言の行の線画（24 × 24）と、月・魚雷。色は呼ぶ側が決める。
import { BRF_AMBER, BRF_SOFT, BRF_TORP_W } from '../config/briefing-layout-config';
import type { MoonGlyph } from '../ui/briefing-typeset';
import { rgba } from './poster-scene';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export type BriefGlyph =
  | 'storm' | 'gun' | 'plane' | 'dawnplane' | 'reef' | 'friend' | 'shore' | 'mine' | 'engine' | 'radio' | 'clock' | 'fuel' | 'torp' | 'ring' | 'eye' | 'radar' | 'marker' | 'mg' | 'tip' | 'cave' | 'box' | 'wake';

/** 危険の印（risk_events の id ごと。無い id は砲撃の印） */
const HAZARD_GLYPH: Readonly<Record<string, BriefGlyph>> = {
  storm: 'storm', enemy_ship_gunfire_or_ram: 'gun', dawn_air_strike: 'dawnplane', friendly_fire: 'friend', grounding: 'reef', shore_battery: 'shore', mine: 'mine', engine_failure: 'engine', radio_failure: 'radio',
  enemy_aircraft: 'plane', patrol_air: 'plane', unten_air_raid: 'plane',
};
export function hazardGlyph(id: string): BriefGlyph {
  return HAZARD_GLYPH[id] ?? 'gun';
}

/** 折れ線（x, y, x, y, …） */
function poly(ctx: Ctx, ...p: number[]): void {
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.stroke();
}
function circle(ctx: Ctx, x: number, y: number, r: number, fill = false): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) ctx.fill();
  else ctx.stroke();
}
/** 放射の線 8 本 */
function rays(ctx: Ctx, y: number, r0: number, r1: number): void {
  for (let i = 0; i < 8; i++) {
    const t = (i * TAU) / 8;
    poly(ctx, Math.cos(t) * r0, y + Math.sin(t) * r0, Math.cos(t) * r1, y + Math.sin(t) * r1);
  }
}
/** 上から見た機（中心の y・倍率） */
function plane(ctx: Ctx, y: number, q: number): void {
  const half: readonly (readonly [number, number])[] = [[1.8, -5], [1.8, -2], [11, 1.6], [11, 3.8], [1.6, 2.2], [1.2, 7], [4.2, 9]];
  ctx.beginPath();
  ctx.moveTo(0, y - 9 * q);
  for (const [a, b] of half) ctx.lineTo(a * q, y + b * q);
  for (let i = half.length - 1; i >= 0; i--) ctx.lineTo(-half[i]![0] * q, y + half[i]![1] * q);
  ctx.closePath();
  ctx.fill();
}

const DRAW: Readonly<Record<BriefGlyph, (ctx: Ctx) => void>> = {
  storm: (c) => {
    c.beginPath();
    c.arc(-4.5, -3, 4.5, Math.PI * 0.6, Math.PI * 1.6);
    c.arc(1, -5.5, 5, Math.PI * 1.15, Math.PI * 1.9);
    c.arc(6, -2, 3.8, Math.PI * 1.5, Math.PI * 0.5);
    c.closePath();
    c.stroke();
    for (const x of [-5, 0, 5]) poly(c, x, 5, x - 2, 10);
  },
  gun: (c) => {
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 1 ? 4.6 : 10.5;
      const t = (i * TAU) / 16;
      if (i === 0) c.moveTo(r, 0);
      else c.lineTo(Math.cos(t) * r, Math.sin(t) * r);
    }
    c.closePath();
    c.stroke();
    circle(c, 0, 0, 2, true);
  },
  plane: (c) => plane(c, 0, 1.05),
  dawnplane: (c) => {
    plane(c, -3, 0.82);
    poly(c, -11, 10, 11, 10);
    c.beginPath();
    c.arc(0, 10, 4.6, Math.PI, 0);
    c.stroke();
  },
  reef: (c) => {
    c.beginPath();
    c.moveTo(-9, 4);
    for (const [x, y] of [[-4, -5], [-0.5, -0.5], [3.5, -9], [9, 4]] as const) c.lineTo(x, y);
    c.closePath();
    c.stroke();
    poly(c, -11, 9, -7, 7.4, -3.5, 9, 0, 7.4, 3.5, 9, 7, 7.4, 11, 9);
  },
  friend: (c) => {
    circle(c, 0, 0, 7.5);
    poly(c, 0, -11, 0, -4);
    poly(c, 0, 11, 0, 4);
    poly(c, -11, 0, -4, 0);
    poly(c, 11, 0, 4, 0);
  },
  shore: (c) => {
    poly(c, -11, 9, 11, 9);
    c.beginPath();
    c.arc(-2, 8, 7, Math.PI, 0);
    c.stroke();
    c.lineWidth = 3;
    poly(c, 1, 2.5, 10, -6);
  },
  mine: (c) => {
    circle(c, 0, 1, 6.4, true);
    rays(c, 1, 6, 10);
  },
  engine: (c) => {
    circle(c, 0, 0, 5.6);
    c.lineWidth = 3.2;
    rays(c, 0, 7.4, 10);
  },
  radio: (c) => {
    poly(c, 0, 11, 0, -3);
    poly(c, -5, 11, 0, 1, 5, 11);
    for (const a of [0, Math.PI]) {
      c.beginPath();
      c.arc(0, -4, 5, a - 0.9, a + 0.9);
      c.stroke();
    }
    c.lineWidth = 2.4;
    poly(c, -10, -10, 10, 8);
  },
  clock: (c) => {
    poly(c, -11, 7, 11, 7);
    c.beginPath();
    c.arc(0, 7, 6, Math.PI, 0);
    c.stroke();
    poly(c, 0, -4, 0, -8);
    poly(c, -8, -1, -10.5, -3.5);
    poly(c, 8, -1, 10.5, -3.5);
  },
  fuel: (c) => {
    c.strokeRect(-6.5, -9, 13, 18);
    poly(c, -6.5, -3, 6.5, -3);
    poly(c, -6.5, 3, 6.5, 3);
  },
  torp: (c) => {
    c.beginPath();
    c.moveTo(-10, -2.6);
    c.lineTo(6, -2.6);
    c.arc(6, 0, 2.6, -Math.PI / 2, Math.PI / 2);
    c.lineTo(-10, 2.6);
    c.closePath();
    c.fill();
    poly(c, -11, -4.5, -11, 4.5);
  },
  ring: (c) => {
    c.lineWidth = 3;
    circle(c, 0, 0, 8);
  },
  radar: (c) => {
    circle(c, 0, 0, 9.5);
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 9.5, -1.35, -0.35);
    c.closePath();
    c.fill();
    circle(c, -3, 3, 1.6, true);
  },
  marker: (c) => {
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(9, 0);
    c.lineTo(0, 9);
    c.lineTo(-9, 0);
    c.closePath();
    c.stroke();
    circle(c, 0, 0, 2, true);
  },
  mg: (c) => {
    c.lineWidth = 3;
    poly(c, -10, 5, 9, -6);
    poly(c, -3, 1, -5, 9);
    poly(c, -3, 1, 3, 9);
    c.lineWidth = 2;
    poly(c, -10, 5, -10, 9);
  },
  tip: (c) => {
    c.beginPath();
    c.moveTo(-9, -7);
    for (const [x, y] of [[1, -7], [10, 0], [1, 7], [-9, 7]] as const) c.lineTo(x, y);
    c.closePath();
    c.stroke();
  },
  cave: (c) => {
    c.beginPath();
    c.moveTo(-10, 8);
    c.lineTo(-10, 2);
    c.arc(0, 2, 10, Math.PI, 0);
    c.lineTo(10, 8);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.moveTo(-4.5, 8);
    c.arc(0, 4, 4.5, Math.PI, 0);
    c.lineTo(4.5, 8);
    c.closePath();
    c.fill();
  },
  box: (c) => {
    c.strokeRect(-9, -6, 18, 14);
    poly(c, -9, -1, 9, -1);
    poly(c, 0, -6, 0, -1);
  },
  wake: (c) => {
    poly(c, 0, -10, 0, -3);
    poly(c, -2, 0, -8, 10);
    poly(c, 2, 0, 8, 10);
    poly(c, 0, 3, 0, 10);
  },
  eye: (c) => {
    c.beginPath();
    c.moveTo(-10, 0);
    c.quadraticCurveTo(0, -9, 10, 0);
    c.quadraticCurveTo(0, 9, -10, 0);
    c.stroke();
    circle(c, 0, 0, 3, true);
  },
};

/** 印 1 つ（中心 (cx, cy)・大きさ s px・色） */
export function paintGlyph(ctx: Ctx, k: BriefGlyph, cx: number, cy: number, s: number, color: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s / 24, s / 24);
  ctx.strokeStyle = rgba(color, 1);
  ctx.fillStyle = rgba(color, 1);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  DRAW[k](ctx);
  ctx.restore();
}

/** 月（半径 r）: 新月は輪だけ・月没後は水平線・昼は太陽 */
export function paintMoon(ctx: Ctx, cx: number, cy: number, r: number, kind: MoonGlyph): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (kind === 'day') {
    ctx.fillStyle = rgba(BRF_AMBER, 1);
    ctx.strokeStyle = rgba(BRF_AMBER, 1);
    ctx.lineWidth = 2;
    circle(ctx, 0, 0, r * 0.55, true);
    rays(ctx, 0, r * 0.78, r * 1.1);
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(20,34,54,0.9)';
  circle(ctx, 0, 0, r, true);
  ctx.fillStyle = '#e9e2c8';
  if (kind === 'half') {
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fill();
  }
  if (kind === 'full') circle(ctx, 0, 0, r, true);
  ctx.strokeStyle = 'rgba(200,216,236,0.75)';
  ctx.lineWidth = 1.4;
  circle(ctx, 0, 0, r - 0.7);
  if (kind === 'set') {
    ctx.strokeStyle = rgba(BRF_SOFT, 0.9);
    poly(ctx, -r * 1.3, r * 0.35, r * 1.3, r * 0.35);
  }
  ctx.restore();
}

/** 魚雷の印（艇首は右。左端 x・中心線 y・幅 BRF_TORP_W）: 丸い頭・細い胴・すぼむ尾・安定ひれ・推進器 */
export function paintTorpedo(ctx: Ctx, x: number, y: number, color: number): void {
  const W = BRF_TORP_W;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = rgba(color, 0.95);
  ctx.beginPath();
  ctx.moveTo(4, -1.1);
  ctx.lineTo(11, -3);
  ctx.lineTo(W - 8, -3);
  ctx.bezierCurveTo(W - 3, -3, W, -1.6, W, 0);
  ctx.bezierCurveTo(W, 1.6, W - 3, 3, W - 8, 3);
  ctx.lineTo(11, 3);
  ctx.lineTo(4, 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, -4.6);
  for (const [a, b] of [[7.5, -4.6], [10, -2.4], [10, 2.4], [7.5, 4.6], [4, 4.6]] as const) ctx.lineTo(a, b);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(1, -2.8, 1.6, 5.6);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(12, -2.2, 25, 1.2);
  ctx.fillStyle = 'rgba(8,20,34,0.55)';
  ctx.fillRect(33, -3, 1.2, 6);
  ctx.restore();
}
