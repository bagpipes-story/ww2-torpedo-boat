// HUD の部品の絵（v0.13.20）: 舵輪の文字盤・縁の輪・つまみ・窓・ボタンの面・板・魚雷・輪の帯。「夜の計器」＝黒に近いガラス・細い暗い金属の縁・淡い光の目盛り。光はどれも左上から。
import type { HudPart } from './hud-atlas-build';
import { disc, line, poly, ring, round, turned, type Pen2D } from './hud-icons';
import { arrow, badge, band, glow, lubber, plate, pointer } from './hud-atlas-marks';
import { BEZEL_R, DIAL_FACE_R, STEALTH_WINDOW } from '../config/hud-dial-config';

const rgb = (hex: number, a = 1): string => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;

/** ガラスの円い面: 上がわずかに明るい・縁に向かって暗く・左上に細い映り込み */
function glassDisc(c: Pen2D, r: number, a: number): void {
  const g = c.createRadialGradient(-r * 0.25, -r * 0.45, r * 0.1, 0, 0, r);
  g.addColorStop(0, rgb(0x18304a, a));
  g.addColorStop(0.55, rgb(0x0a1828, a));
  g.addColorStop(1, rgb(0x040a14, Math.min(1, a + 0.06)));
  c.fillStyle = g;
  disc(c, 0, 0, r);
}
/** 金属の細い縁: 暗い外の線・左上が明るく右下が暗い線・内側の暗い溝 */
function metalRim(c: Pen2D, r: number, w: number, hi = 0x9db4c8, lo = 0x24364a): void {
  c.strokeStyle = 'rgba(2,5,11,0.92)';
  ring(c, 0, 0, r, w + 2.6);
  const g = c.createLinearGradient(-r * 0.7, -r * 0.7, r * 0.7, r * 0.7);
  g.addColorStop(0, rgb(hi));
  g.addColorStop(0.42, rgb(0x55708a));
  g.addColorStop(1, rgb(lo));
  c.strokeStyle = g;
  ring(c, 0, 0, r, w);
  c.strokeStyle = 'rgba(1,4,9,0.75)';
  ring(c, 0, 0, r - w / 2 - 1.1, 1.4);
}
function gleam(c: Pen2D, r: number, a: number): void {
  c.save();
  c.strokeStyle = `rgba(214,232,240,${a})`;
  c.filter = 'blur(0.6px)';
  ring(c, 0, 0, r, 1.7, Math.PI * 1.08, Math.PI * 1.46);
  c.restore();
}
/** 目盛り（度の並び） */
function ticks(c: Pen2D, r0: number, r1: number, w: number, color: string, degs: readonly number[]): void {
  c.strokeStyle = color;
  c.lineCap = 'butt';
  c.lineWidth = w;
  for (const d of degs) {
    const a = ((d - 90) * Math.PI) / 180;
    c.beginPath();
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    c.stroke();
  }
}
const every = (step: number, skip = 0): number[] => Array.from({ length: 360 / step }, (_, i) => i * step).filter((d) => !skip || d % skip !== 0);

/** 舵輪の面（つまみの動く範囲） */
function face(c: Pen2D): void {
  glassDisc(c, DIAL_FACE_R, 0.7);
  gleam(c, DIAL_FACE_R - 6, 0.16);
}
/** 縁の輪: 羅針の目盛り（10 度・30 度・90 度）と北 */
function bezel(c: Pen2D): void {
  const [r0, r1] = [BEZEL_R.in, BEZEL_R.out];
  const mid = (r0 + r1) / 2;
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.7)';
  c.shadowBlur = 7;
  c.strokeStyle = rgb(0x060d18, 0.9);
  ring(c, 0, 0, mid, r1 - r0);
  c.restore();
  const g = c.createLinearGradient(-90, -90, 90, 90);
  g.addColorStop(0, rgb(0x1f3448, 0.9));
  g.addColorStop(0.5, rgb(0x0a1624, 0.9));
  g.addColorStop(1, rgb(0x050b15, 0.95));
  c.strokeStyle = g;
  ring(c, 0, 0, mid, r1 - r0 - 1);
  metalRim(c, r1, 1.7);
  c.strokeStyle = rgb(0x5d7890, 0.7);
  ring(c, 0, 0, r0, 1.1);
  ticks(c, r1 - 8, r1 - 3.4, 1.3, 'rgba(220,239,220,0.5)', every(10, 30));
  ticks(c, r1 - 12, r1 - 3.4, 2, 'rgba(220,239,220,0.88)', every(30, 90));
  ticks(c, r1 - 13, r1 - 3.4, 3, 'rgba(236,246,232,0.98)', [90, 180, 270]);
  c.fillStyle = 'rgba(246,243,228,1)';
  turned(c, 0, () => poly(c, 0, -8, 5.6, 4, -5.6, 4), 0, -(mid + 1.4));
}
/** つまみ: 低い金属の頭（自艇の白より暗い）と十字の溝 */
function knob(c: Pen2D): void {
  c.save();
  c.shadowColor = 'rgba(0,2,8,0.8)';
  c.shadowBlur = 7;
  c.shadowOffsetY = 3;
  c.fillStyle = '#0b1826';
  disc(c, 0, 0, 33);
  c.restore();
  const g = c.createLinearGradient(-22, -26, 22, 28);
  g.addColorStop(0, '#5b7488');
  g.addColorStop(0.45, '#2a3f54');
  g.addColorStop(1, '#101e2e');
  c.fillStyle = g;
  disc(c, 0, 0, 32);
  c.strokeStyle = 'rgba(190,212,226,0.75)';
  ring(c, 0, 0, 31.2, 1.3, Math.PI * 0.95, Math.PI * 1.62);
  const h = c.createLinearGradient(16, 18, -16, -20);
  h.addColorStop(0, '#4a6276');
  h.addColorStop(1, '#16283a');
  c.fillStyle = h;
  disc(c, 0, 0, 22);
  c.strokeStyle = 'rgba(3,8,16,0.6)';
  ring(c, 0, 0, 22, 1.4);
  c.fillStyle = 'rgba(220,239,220,0.92)';
  for (let i = 0; i < 4; i++) turned(c, i * 90, () => round(c, -1.4, -18.5, 2.8, 6.4, 1.4));
  disc(c, 0, 0, 3);
}
/** 縁の輪に付いた窓（左の辺は輪に沿ってへこむ） */
function windowPlate(c: Pen2D, half = false): void {
  const { w, h, r, dx, dy } = STEALTH_WINDOW;
  const path = (inset: number): void => {
    const x1 = w / 2 - inset;
    const y0 = -h / 2 + inset;
    const y1 = half ? 2 : h / 2 - inset;
    const R = r + inset;
    const k = 7;
    c.beginPath();
    c.moveTo(dx + Math.sqrt(R * R - (y0 - dy) ** 2), y0);
    c.lineTo(x1 - k, y0);
    c.quadraticCurveTo(x1, y0, x1, y0 + k);
    c.lineTo(x1, y1 - k);
    c.quadraticCurveTo(x1, y1, x1 - k, y1);
    c.lineTo(dx + Math.sqrt(R * R - (y1 - dy) ** 2), y1);
    c.arc(dx, dy, R, Math.asin((y1 - dy) / R), Math.asin((y0 - dy) / R), true);
    c.closePath();
  };
  if (half) {
    c.fillStyle = '#fff'; // 見つかった時に上の段へ重ねる色（色は掛ける）
    path(4.6);
    c.fill();
    return;
  }
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.6)';
  c.shadowBlur = 6;
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, rgb(0x10233a, 0.86));
  g.addColorStop(1, rgb(0x060f1d, 0.86));
  c.fillStyle = g;
  path(3);
  c.fill();
  c.restore();
  c.strokeStyle = rgb(0x5d7f9e, 0.8);
  c.lineWidth = 1.2;
  path(3.6);
  c.stroke();
}
/** 部品の一覧（枠は論理 px） */
export function hudParts(): HudPart[] {
  const sq = (name: string, s: number, draw: (c: Pen2D) => void): HudPart => ({ name, w: s, h: s, draw });
  return [
    sq('face', DIAL_FACE_R * 2 + 6, face), sq('bezel', BEZEL_R.out * 2 + 22, bezel), sq('knob', 86, knob),
    { name: 'window', w: STEALTH_WINDOW.w + 10, h: STEALTH_WINDOW.h + 10, draw: (c) => windowPlate(c) },
    { name: 'windowTop', w: STEALTH_WINDOW.w + 10, h: STEALTH_WINDOW.h + 10, draw: (c) => windowPlate(c, true) },
    sq('plate', 44, plate(0)), sq('solid', 44, plate(1)), sq('edge', 44, plate(2)),
    sq('badge', 46, badge), sq('arrow', 30, arrow), sq('lubber', 32, lubber), sq('pointer', 26, pointer), sq('glow', 84, glow),
    { name: 'band', w: 8, h: 16, draw: band([[0, 0], [0.14, 1], [0.86, 1], [1, 0]]) },
    { name: 'soft', w: 8, h: 16, draw: band([[0, 0], [0.3, 0.35], [0.5, 1], [0.7, 0.35], [1, 0]]) },
    { name: 'fade', w: 8, h: 16, draw: band([[0, 0], [1, 1]]) },
    sq('dot', 6, (c) => { c.fillStyle = '#fff'; c.fillRect(-3, -3, 6, 6); }),
  ];
}
