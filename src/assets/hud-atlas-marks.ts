// HUD の 1 枚の絵の小さい部品（v0.13.20。assets/hud-atlas-parts から分けた）: 発射管の印・9 切りの板・端の印の台と三角・帯の断面・光・縁の輪の針。原点は枠の真ん中・1 単位＝論理 1 px。白で描き、色は掛ける。
import { disc, line, poly, ring, round, type Pen2D } from './hud-icons';

const rgb = (hex: number, a = 1): string => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;

/** 発射管の印（小さい魚雷の形） */
export function pip(c: Pen2D): void {
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(-3.1, -4);
  c.quadraticCurveTo(-3.1, -9.5, 0, -9.5);
  c.quadraticCurveTo(3.1, -9.5, 3.1, -4);
  c.lineTo(3.1, 6);
  c.lineTo(4.6, 9.5);
  c.lineTo(-4.6, 9.5);
  c.lineTo(-3.1, 6);
  c.closePath();
  c.fill();
}
/** 9 切りの板（角 12）: ガラス・白い無地（色を掛ける）・枠の線だけ */
export function plate(kind: number): (c: Pen2D) => void {
  return (c) => {
    if (kind === 0) {
      const g = c.createLinearGradient(0, -22, 0, 22);
      g.addColorStop(0, rgb(0x0f2136, 0.84));
      g.addColorStop(1, rgb(0x060f1d, 0.84));
      c.fillStyle = g;
      round(c, -22, -22, 44, 44, 5);
    } else if (kind === 1) {
      c.fillStyle = '#fff';
      round(c, -22, -22, 44, 44, 5);
    }
    if (kind !== 1) {
      c.strokeStyle = kind === 0 ? rgb(0x5d7f9e, 0.72) : '#fff';
      c.lineWidth = kind === 0 ? 1.2 : 1.8;
      c.beginPath();
      c.roundRect(-21.4, -21.4, 42.8, 42.8, 4.6);
      c.stroke();
    }
  };
}
/** 端の印の台（暗い円と、外へ向く三角） */
export function badge(c: Pen2D): void {
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.85)';
  c.shadowBlur = 4;
  c.fillStyle = 'rgba(5,11,21,0.86)';
  disc(c, 0, 0, 17);
  c.restore();
  c.strokeStyle = '#fff';
  ring(c, 0, 0, 17, 2);
}
export function arrow(c: Pen2D): void {
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.9)';
  c.shadowBlur = 3;
  c.fillStyle = '#fff';
  poly(c, 0, -8, 11, 7, 0, 3.4, -11, 7);
  c.restore();
}
/** 帯の断面（縦に透ける）: 細い線・柔らかい光・無地 */
export function band(stops: readonly (readonly [number, number])[]): (c: Pen2D) => void {
  return (c) => {
    const g = c.createLinearGradient(0, -8, 0, 8);
    for (const [s, a] of stops) g.addColorStop(s, `rgba(255,255,255,${a})`);
    c.fillStyle = g;
    c.fillRect(-4, -8, 8, 16);
  };
}
export function glow(c: Pen2D): void {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 40);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  disc(c, 0, 0, 40);
}
/** 縁の輪の上の針: 自艇の艇首（白い艇の形）・命じた針路（細い三角） */
export function lubber(c: Pen2D): void {
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.95)';
  c.shadowBlur = 3;
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(0, -12);
  c.bezierCurveTo(5.4, -5, 6, 1, 5.4, 9);
  c.lineTo(-5.4, 9);
  c.bezierCurveTo(-6, 1, -5.4, -5, 0, -12);
  c.fill();
  c.restore();
  line(c, 0.01, 0, 0, 0, 0);
}
export function pointer(c: Pen2D): void {
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.95)';
  c.shadowBlur = 3;
  c.fillStyle = '#fff';
  poly(c, 0, 9, 7.4, -7, 0, -3.6, -7.4, -7);
  c.restore();
}
