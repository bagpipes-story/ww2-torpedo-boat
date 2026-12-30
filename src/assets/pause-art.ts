// 一時停止の画面の絵（v0.13.12。Canvas 2D・開いた時に 1 回だけ）: 止めた戦闘の上の暗がり・自艇の航跡と今見えている物の印（海図の上）・殴り込みの戦況図。
// どれも絵の列（assets/store-art-queue）の仕事＝1 コマに 1 つ。鍵は tex-store- の仲間で、画面を閉じる時に dropStoreTextures が消す（位置は開くたびに違うので持ち越さない）。
import type Phaser from 'phaser';
import { PAUSE_COLOR } from '../config/pause-config';
import { RAID_MENU_LINE } from '../config/raid-menu-config';
import { chartX, chartY, type ChartView } from '../ui/briefing-chart-frame';
import type { PauseContact } from '../ui/pause-chart-model';
import { RAID_MAP_NUM_PX, type RaidMap, type RaidMapMark } from '../ui/pause-raid-map';
import { storePiece, type StoreArtPiece } from './store-art-queue';
import { rgba } from './store-pen';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const HALO = 'rgba(4,14,22,0.85)';

// ---- 暗がり（小さい 1 枚を画面に伸ばす） ----
const SW = 390;
const SH = 180;
/** raid は全体方針の札の段まで下を暗く */
export function pauseScrimPiece(scene: Phaser.Scene, raid: boolean): StoreArtPiece {
  return storePiece(scene, raid ? 'pause-scrim-r' : 'pause-scrim-m', SW, SH, 1, (c) => [() => {
    const fill = (g: CanvasGradient, stops: readonly (readonly [number, number])[]): void => {
      for (const [t, a] of stops) g.addColorStop(t, `rgba(3,7,14,${a})`);
      c.fillStyle = g;
      c.fillRect(0, 0, SW, SH);
    };
    fill(c.createLinearGradient(0, 0, SW * 0.44, 0), [[0, 0.92], [0.62, 0.8], [1, 0]]);
    fill(c.createLinearGradient(0, 0, 0, SH * 0.12), [[0, 0.8], [1, 0]]);
    fill(c.createLinearGradient(0, SH * (raid ? 0.6 : 0.74), 0, SH * (raid ? 0.72 : 0.86)), [[0, 0], [1, 0.88]]);
  }]);
}

/** 上から見た船（艇首 = deg・長さ len） */
function hull(c: Ctx, x: number, y: number, deg: number, len: number, fill: string): void {
  const b = len * 0.17 + 1;
  c.save();
  c.translate(x, y);
  c.rotate((deg * Math.PI) / 180);
  c.beginPath();
  c.moveTo(0, -len / 2);
  c.bezierCurveTo(b, -len * 0.26, b, -len * 0.05, b * 0.82, len / 2);
  c.lineTo(-b * 0.82, len / 2);
  c.bezierCurveTo(-b, -len * 0.05, -b, -len * 0.26, 0, -len / 2);
  c.closePath();
  c.lineWidth = 3;
  c.strokeStyle = HALO;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
  c.restore();
}
function word(c: Ctx, text: string, x: number, y: number, px: number, fill: string): void {
  c.font = `bold ${px}px Menlo, Consolas, monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.lineJoin = 'round';
  c.lineWidth = 4;
  c.strokeStyle = HALO;
  c.strokeText(text, x, y + px * 0.36);
  c.fillStyle = fill;
  c.fillText(text, x, y + px * 0.36);
}

// ---- 任務の海図の上 ----
/** 航跡（自艇の白い点線。出発点の小さい丸から） */
export function paintTrack(c: Ctx, v: ChartView, xy: ArrayLike<number>, n: number, own: { x: number; y: number }): void {
  if (n < 1) return;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const [w, color, dash] of [[4.5, 'rgba(4,14,22,0.55)', []], [2, 'rgba(244,249,255,0.85)', [1, 5]]] as const) {
    c.beginPath();
    c.moveTo(chartX(v, xy[0]!), chartY(v, xy[1]!));
    for (let i = 1; i < n; i++) c.lineTo(chartX(v, xy[i * 2]!), chartY(v, xy[i * 2 + 1]!));
    c.lineTo(chartX(v, own.x), chartY(v, own.y));
    c.lineWidth = w;
    c.strokeStyle = color;
    c.setLineDash([...dash]);
    c.stroke();
  }
  c.setLineDash([]);
  c.beginPath();
  c.arc(chartX(v, xy[0]!), chartY(v, xy[1]!), 4, 0, TAU);
  c.fillStyle = '#0a2436';
  c.fill();
  c.lineWidth = 1.8;
  c.strokeStyle = 'rgba(244,249,255,0.9)';
  c.stroke();
  c.restore();
}
export function paintContacts(c: Ctx, v: ChartView, list: readonly PauseContact[]): void {
  for (const q of list) {
    const x = Math.max(8, Math.min(v.pw - 8, chartX(v, q.x)));
    const y = Math.max(8, Math.min(v.ph - 8, chartY(v, q.y)));
    if (q.kind === 'survivor') {
      c.beginPath();
      c.arc(x, y, 5, 0, TAU);
      c.lineWidth = 2.4;
      c.strokeStyle = rgba(PAUSE_COLOR.rescue, 1);
      c.stroke();
      continue;
    }
    c.save();
    c.translate(x, y);
    c.beginPath(); // 敵と味方は菱形・敵機は三角
    if (q.kind === 'plane') for (const [px, py] of [[0, -8], [8, 6], [-8, 6]] as const) c.lineTo(px, py);
    else for (const [px, py] of [[0, -9], [7, 0], [0, 9], [-7, 0]] as const) c.lineTo(px, py);
    c.closePath();
    c.lineWidth = 3;
    c.strokeStyle = HALO;
    c.stroke();
    c.fillStyle = rgba(q.kind === 'friend' ? PAUSE_COLOR.need : PAUSE_COLOR.warn, 1);
    c.fill();
    c.restore();
  }
}

// ---- 殴り込みの戦況図 ----
const FILL: Readonly<Record<Exclude<RaidMapMark['kind'], 'wreck'>, string>> = { flag: rgba(RAID_MENU_LINE.enemy, 1), enemy: rgba(RAID_MENU_LINE.enemy, 0.92), ally: rgba(RAID_MENU_LINE.lane, 1), squad: rgba(RAID_MENU_LINE.lane, 1), own: rgba(RAID_MENU_LINE.decoy, 1) };
export function paintRaidMap(c: Ctx, m: RaidMap, pw: number, ph: number): void {
  const sea = c.createLinearGradient(0, 0, 0, ph);
  sea.addColorStop(0, '#0f3348');
  sea.addColorStop(1, '#0a2436');
  c.fillStyle = sea;
  c.fillRect(0, 0, pw, ph);
  const [l, t, w, h] = [m.ox, m.oy, m.w * m.s, m.h * m.s];
  c.strokeStyle = 'rgba(191,226,255,0.1)';
  c.lineWidth = 1;
  c.beginPath();
  for (let x = 0; x <= m.w; x += 1000) {
    c.moveTo(Math.round(l + x * m.s) + 0.5, t);
    c.lineTo(Math.round(l + x * m.s) + 0.5, t + h);
  }
  for (let y = 0; y <= m.h; y += 1000) {
    c.moveTo(l, Math.round(t + y * m.s) + 0.5);
    c.lineTo(l + w, Math.round(t + y * m.s) + 0.5);
  }
  c.stroke();
  c.strokeStyle = 'rgba(191,226,255,0.34)';
  c.setLineDash([7, 4]);
  c.strokeRect(l, t, w, h);
  c.setLineDash([]);
  // 沈んだ物（×）を先に、小さい物を後に
  for (const k of m.marks) {
    if (k.kind !== 'wreck') continue;
    c.strokeStyle = 'rgba(159,179,200,0.55)';
    c.lineWidth = 2;
    c.beginPath();
    for (const q of [-1, 1]) {
      c.moveTo(k.x - 5, k.y - 5 * q);
      c.lineTo(k.x + 5, k.y + 5 * q);
    }
    c.stroke();
  }
  for (const k of m.marks) if (k.kind !== 'wreck') hull(c, k.x, k.y, k.deg, k.len, FILL[k.kind]);
  const flag = m.marks.find((k) => k.kind === 'flag');
  if (flag) {
    c.strokeStyle = rgba(PAUSE_COLOR.flag, 1);
    c.lineWidth = 2;
    c.beginPath();
    c.arc(flag.x, flag.y, flag.len / 2 + 5, 0, TAU);
    c.stroke();
  }
  for (const k of m.marks) if (k.label) word(c, k.label, k.lx, k.ly, RAID_MAP_NUM_PX, k.kind === 'own' ? FILL.own : '#d6ecff');
}
