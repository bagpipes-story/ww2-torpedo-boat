// HUD の部品の絵（v0.13.20）: 舵輪の文字盤・縁の輪・つまみ・ボタンの面・板・魚雷・輪の帯。「夜の計器」＝黒に近いガラス・細い暗い金属の縁・淡い光の目盛り。光はどれも左上から。
import type { HudPart } from './hud-atlas-build';
import { disc, line, poly, ring, round, turned, type Pen2D } from './hud-icons';
import { arrow, badge, band, glow, lubber, plate, pointer } from './hud-atlas-marks';
import { BEZEL_R, DIAL_FACE_R } from '../config/hud-dial-config';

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
  // 幅の違う 2 本で縁をやわらげる（Canvas の filter は iPhone では効かない）
  c.globalAlpha = 0.45;
  ring(c, 0, 0, r, 2.9, Math.PI * 1.08, Math.PI * 1.46);
  c.globalAlpha = 0.6;
  ring(c, 0, 0, r, 1.3, Math.PI * 1.08, Math.PI * 1.46);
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

/** 舵輪の面（つまみの動く範囲）: 静かで薄いガラス＝下の海がいつも透ける。真ん中に小さい十字だけ */
function face(c: Pen2D): void {
  glassDisc(c, DIAL_FACE_R, 0.46);
  gleam(c, DIAL_FACE_R - 6, 0.13);
  c.fillStyle = 'rgba(220,239,220,0.34)';
  for (let i = 0; i < 4; i++) turned(c, i * 90, () => round(c, -0.7, -8, 1.4, 4.6, 0.7));
}
/** 方位の印（白で描き、色は掛ける。暗い縁は残る）: 点・菱形・十字。どれも 9〜11 px */
function markDot(c: Pen2D): void {
  c.fillStyle = MARK_RIM;
  disc(c, 0, 0, 6.6);
  c.fillStyle = '#fff';
  disc(c, 0, 0, 4.5);
}
function markDiamond(c: Pen2D): void {
  c.fillStyle = MARK_RIM;
  poly(c, 0, -8.6, 8.6, 0, 0, 8.6, -8.6, 0);
  c.fillStyle = '#fff';
  poly(c, 0, -5.7, 5.7, 0, 0, 5.7, -5.7, 0);
}
function markCross(c: Pen2D): void {
  c.strokeStyle = MARK_RIM;
  line(c, 6.6, -4, -4, 4, 4);
  line(c, 6.6, 4, -4, -4, 4);
  c.strokeStyle = '#fff';
  line(c, 2.8, -3.9, -3.9, 3.9, 3.9);
  line(c, 2.8, 3.9, -3.9, -3.9, 3.9);
}
/** 失った乗員の印: 人の頭と肩（12 px） */
function markCrew(c: Pen2D): void {
  const body = (): void => {
    c.beginPath();
    c.arc(0, 6.2, 5.6, Math.PI, Math.PI * 2);
    c.closePath();
  };
  c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = MARK_RIM;
  ring(c, 0, -3.4, 3.2, 3.6);
  c.lineWidth = 3.6;
  body();
  c.stroke();
  c.fillStyle = '#fff';
  disc(c, 0, -3.4, 3.2);
  body();
  c.fill();
}
const MARK_RIM = 'rgba(3,8,17,0.92)';
/** 縁の輪: 羅針の目盛り（30 度・90 度。間の 10 度は淡く）と北の三角 */
function bezel(c: Pen2D): void {
  const [r0, r1] = [BEZEL_R.in, BEZEL_R.out];
  const mid = (r0 + r1) / 2;
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.7)';
  c.shadowBlur = 6;
  c.strokeStyle = rgb(0x060d18, 0.9);
  ring(c, 0, 0, mid, r1 - r0);
  c.restore();
  const g = c.createLinearGradient(-86, -86, 86, 86);
  g.addColorStop(0, rgb(0x223a50, 0.94));
  g.addColorStop(0.5, rgb(0x0b1827, 0.94));
  g.addColorStop(1, rgb(0x050b15, 0.96));
  c.strokeStyle = g;
  ring(c, 0, 0, mid, r1 - r0 - 1);
  metalRim(c, r1 - 0.4, 1.5);
  c.strokeStyle = rgb(0x4c6680, 0.75);
  ring(c, 0, 0, r0, 1);
  ticks(c, r1 - 6.4, r1 - 3.2, 1.1, 'rgba(220,239,220,0.38)', every(10, 30));
  ticks(c, r1 - 9, r1 - 3.2, 1.7, 'rgba(220,239,220,0.74)', every(30, 90));
  ticks(c, r1 - 11, r1 - 3.2, 2.6, 'rgba(236,246,232,0.95)', [90, 180, 270]);
  c.fillStyle = 'rgba(246,243,228,0.95)';
  turned(c, 0, () => poly(c, 0, -6.4, 4.8, 3.4, -4.8, 3.4), 0, -(mid + 1.2));
}
/** つまみ: 低い金属の頭（自艇の白より暗い）。縁の刻み・くぼんだ面・4 つの向きの小さい山形。mark が偽なら面だけ（「自動」の字を載せる） */
const knob = (mark: boolean) => (c: Pen2D): void => {
  c.save();
  c.shadowColor = 'rgba(0,2,8,0.85)';
  c.shadowBlur = 8;
  c.shadowOffsetY = 3.4;
  c.fillStyle = '#0b1826';
  disc(c, 0, 0, 33);
  c.restore();
  const g = c.createLinearGradient(-22, -26, 22, 28);
  g.addColorStop(0, '#7a93a8');
  g.addColorStop(0.4, '#34495e');
  g.addColorStop(1, '#111f2f');
  c.fillStyle = g;
  disc(c, 0, 0, 32);
  c.strokeStyle = 'rgba(4,10,19,0.42)'; // 縁の刻み
  c.lineWidth = 1.1;
  for (let i = 0; i < 48; i++) turned(c, i * 7.5, () => { c.beginPath(); c.moveTo(0, -31); c.lineTo(0, -27.4); c.stroke(); });
  c.strokeStyle = 'rgba(206,224,236,0.8)';
  ring(c, 0, 0, 31.3, 1.2, Math.PI * 0.95, Math.PI * 1.62);
  const h = c.createLinearGradient(17, 20, -17, -22);
  h.addColorStop(0, '#4d667b');
  h.addColorStop(1, '#14253700');
  c.fillStyle = '#142537';
  disc(c, 0, 0, 25.6);
  c.fillStyle = h;
  disc(c, 0, 0, 25.6);
  c.strokeStyle = 'rgba(3,8,16,0.65)';
  ring(c, 0, 0, 25.6, 1.4);
  if (!mark) return;
  c.strokeStyle = 'rgba(228,240,232,0.86)';
  c.lineJoin = 'round';
  for (let i = 0; i < 4; i++) turned(c, i * 90, () => line(c, 2, -4, -13.4, 0, -17.4, 4, -13.4));
  c.fillStyle = 'rgba(228,240,232,0.7)';
  disc(c, 0, 0, 2.2);
};
/** 字のうしろの柔らかい暗がり（色は掛ける）: 真ん中が平らな横長の楕円 */
function veil(c: Pen2D): void {
  c.scale(2, 1);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 29);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.86)');
  g.addColorStop(0.72, 'rgba(255,255,255,0.36)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  disc(c, 0, 0, 29);
}
/** 部品の一覧（枠は論理 px） */
export function hudParts(): HudPart[] {
  const sq = (name: string, s: number, draw: (c: Pen2D) => void): HudPart => ({ name, w: s, h: s, draw });
  return [
    sq('face', DIAL_FACE_R * 2 + 6, face), sq('bezel', BEZEL_R.out * 2 + 18, bezel), sq('knob', 88, knob(true)), sq('knobBare', 88, knob(false)),
    sq('plate', 44, plate(0)), sq('solid', 44, plate(1)), sq('edge', 44, plate(2)),
    sq('mDot', 18, markDot), sq('mDiamond', 22, markDiamond), sq('mCross', 18, markCross), sq('mCrew', 20, markCrew),
    sq('badge', 46, badge), sq('arrow', 30, arrow), sq('lubber', 32, lubber), sq('pointer', 26, pointer), sq('glow', 84, glow),
    { name: 'veil', w: 120, h: 60, draw: veil },
    { name: 'band', w: 8, h: 16, draw: band([[0, 0], [0.14, 1], [0.86, 1], [1, 0]]) },
    { name: 'soft', w: 8, h: 16, draw: band([[0, 0], [0.3, 0.35], [0.5, 1], [0.7, 0.35], [1, 0]]) },
    sq('dot', 6, (c) => { c.fillStyle = '#fff'; c.fillRect(-3, -3, 6, 6); }),
  ];
}
