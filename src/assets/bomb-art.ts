// 落ちていく爆弾の絵（真上から見た爆弾の胴と尾の羽・着く所の細い輪）。1 枚の Canvas に並べ、初めて使う時に 1 回だけ描く。描き方は systems/bomb-fall（色と濃さはそこで掛ける）。
import type Phaser from 'phaser';
import { paintCanvas } from './sea-art';

export const BOMB_TEX_KEY = 'tex-bomb';
/** 絵の寸法と、枠（左 上 右 下。px）: 爆弾は先が上・輪は中心から縁の線まで 46 px */
export const BOMB_TEX = [140, 96] as const;
export const BOMB_CELL = [1, 1, 35, 95] as const;
export const BOMB_RING_CELL = [42, 1, 138, 95] as const;
export const BOMB_RING_PX = 44;

function paintBomb(c: CanvasRenderingContext2D): void {
  const x = 18;
  c.lineJoin = 'round';
  // 尾の羽: 真上からは左右の 2 枚が広く、上の 1 枚が線に見える
  c.fillStyle = '#7d8590';
  c.strokeStyle = 'rgba(10,14,22,0.85)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x - 4, 62); c.lineTo(x - 13, 76); c.lineTo(x - 13, 91); c.lineTo(x - 3, 86); c.lineTo(x + 3, 86); c.lineTo(x + 13, 91); c.lineTo(x + 13, 76); c.lineTo(x + 4, 62); c.closePath();
  c.fill();
  c.stroke();
  // 胴: 丸い先・真ん中が太く・尾へ細る。左上からの光
  const g = c.createLinearGradient(x - 9, 0, x + 9, 0);
  g.addColorStop(0, '#c3cad3'); g.addColorStop(0.32, '#f2f5f8'); g.addColorStop(0.62, '#a3abb6'); g.addColorStop(1, '#4f5764');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x, 4); c.bezierCurveTo(x + 8, 10, x + 9, 24, x + 9, 34); c.bezierCurveTo(x + 9, 52, x + 5, 68, x + 3, 86); c.lineTo(x - 3, 86); c.bezierCurveTo(x - 5, 68, x - 9, 52, x - 9, 34); c.bezierCurveTo(x - 9, 24, x - 8, 10, x, 4);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(20,26,36,0.55)';
  c.fillRect(x - 8.4, 27, 16.8, 2.2); // 先の信管と胴の継ぎ目
  c.fillStyle = '#dfe4ea';
  c.fillRect(x - 0.9, 66, 1.8, 24);
}

function paintRing(c: CanvasRenderingContext2D): void {
  const x = 90;
  const y = 48;
  const g = c.createRadialGradient(x, y, 0, x, y, BOMB_RING_PX + 3);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0.05)'); g.addColorStop(0.87, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.925, 'rgba(255,255,255,1)'); g.addColorStop(0.95, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(42, 1, 96, 94);
}

export function ensureBombArt(scene: Phaser.Scene): void {
  paintCanvas(scene, BOMB_TEX_KEY, BOMB_TEX[0], BOMB_TEX[1], (c) => {
    paintBomb(c);
    paintRing(c);
  });
}
