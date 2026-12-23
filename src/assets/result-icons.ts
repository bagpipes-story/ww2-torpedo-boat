// Result の小さい絵（v0.13.6）: 行の頭の絵・乗員 1 人の影・魚雷 1 本の点を、白で 1 枚の Canvas に並べて 1 回だけ描く（色は置く時の setTint・大きさは 24 格を 2 倍で描いて縮める）。
// 起動では作らない（Result を初めて開いた時に 1 回）。画像のファイルは使わない（CLAUDE.md §2「アート」）。
import type Phaser from 'phaser';
import type { FigureKind, IconKind } from '../config/result-layout-config';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export const RESULT_ICON_KEY = 'tex-result-icons';
const ICONS: readonly IconKind[] = ['torpedo', 'ship', 'sun', 'boat', 'plane', 'floatplane', 'crew', 'storm', 'home', 'gun', 'raft', 'barge', 'shelter', 'note', 'raid', 'clock', 'aim', 'flag'];
/** 絵 1 つの枠（論理 px）と描く倍率・枠の間（にじみ止め） */
const CELL = 24;
const K = 2;
const GAP = 4;
/** 乗員と点の枠（論理 px。乗員は幅 16・高さ 30 で足元が中央の下） */
const FIGURE_SIZE: Readonly<Record<FigureKind, readonly [w: number, h: number]>> = { man: [16, 30], manDown: [16, 30], dotHit: [16, 16], dotDud: [16, 16], dotMiss: [16, 16] };

/** 24 格・線 1.9 の絵を 1 つ描く（左上 x, y・大きさ s。色は今の fillStyle・strokeStyle） */
export function paintIcon(c: Ctx, k: IconKind, x: number, y: number, s: number): void {
  const u = s / 24;
  const X = (a: number): number => x + a * u;
  const Y = (a: number): number => y + a * u;
  const path = (ps: readonly number[], close = false): void => {
    c.beginPath();
    for (let i = 0; i < ps.length; i += 2) {
      if (i === 0) c.moveTo(X(ps[i]!), Y(ps[i + 1]!));
      else c.lineTo(X(ps[i]!), Y(ps[i + 1]!));
    }
    if (close) c.closePath();
  };
  const line = (...ps: number[]): void => { path(ps); c.stroke(); };
  const fill = (...ps: number[]): void => { path(ps, true); c.fill(); };
  const ring = (cx: number, cy: number, r: number): void => { c.beginPath(); c.arc(X(cx), Y(cy), r * u, 0, TAU); c.stroke(); };
  const disc = (cx: number, cy: number, r: number): void => { c.beginPath(); c.arc(X(cx), Y(cy), r * u, 0, TAU); c.fill(); };
  const hull = (y0: number, x0 = 2, x1 = 22): void => fill(x0, y0, x1, y0, x1 - 3, y0 + 5, x0 + 2.5, y0 + 5);
  c.save();
  c.lineWidth = 1.9 * u;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  switch (k) {
    case 'torpedo':
      c.beginPath();
      c.moveTo(X(6), Y(9));
      c.lineTo(X(18), Y(9));
      c.arc(X(18), Y(12), 3 * u, -Math.PI / 2, Math.PI / 2);
      c.lineTo(X(6), Y(15));
      c.lineTo(X(3.4), Y(12.8));
      c.lineTo(X(3.4), Y(11.2));
      c.closePath();
      c.fill();
      fill(6.5, 9, 4.2, 6, 2.6, 6, 3.6, 11, 3.6, 13, 2.6, 18, 4.2, 18, 6.5, 15);
      line(1.2, 9.6, 1.2, 14.4);
      break;
    case 'ship':
      hull(14);
      fill(6, 13, 6, 9, 11, 9, 11, 6, 15, 6, 15, 13);
      line(13, 6, 13, 2.5);
      break;
    case 'boat':
      hull(14, 3, 21);
      fill(8, 13, 9, 9.5, 14, 9.5, 15, 13);
      line(11.5, 9, 11.5, 5);
      break;
    case 'barge':
      fill(2, 11, 5, 13, 19, 13, 22, 11, 20, 19, 4, 19);
      fill(15, 12, 15, 8, 19, 8, 19, 12);
      break;
    case 'sun':
      c.beginPath();
      c.arc(X(12), Y(16), 5 * u, Math.PI, 0);
      c.closePath();
      c.fill();
      line(2, 19.5, 22, 19.5);
      line(12, 4, 12, 7.5);
      line(4.6, 7.6, 6.8, 10);
      line(19.4, 7.6, 17.2, 10);
      break;
    case 'plane':
    case 'floatplane':
      fill(12, 2.5, 13.6, 5, 13.6, 8.5, 22.5, 11, 22.5, 13.4, 13.6, 13, 13, 18, 16.4, 20, 16.4, 21.4, 7.6, 21.4, 7.6, 20, 11, 18, 10.4, 13, 1.5, 13.4, 1.5, 11, 10.4, 8.5, 10.4, 5);
      if (k === 'floatplane') {
        line(6, 7, 6, 17);
        line(18, 7, 18, 17);
      }
      break;
    case 'crew':
      disc(12, 7.5, 4);
      c.beginPath();
      c.moveTo(X(4), Y(21));
      c.quadraticCurveTo(X(4.5), Y(13.4), X(12), Y(13.4));
      c.quadraticCurveTo(X(19.5), Y(13.4), X(20), Y(21));
      c.closePath();
      c.fill();
      break;
    case 'storm':
      for (const yy of [8, 13.5, 19]) {
        c.beginPath();
        c.moveTo(X(2), Y(yy));
        c.bezierCurveTo(X(5), Y(yy - 5), X(8), Y(yy - 5), X(9.6), Y(yy));
        c.bezierCurveTo(X(12), Y(yy + 1), X(14), Y(yy - 5), X(17), Y(yy - 2.6));
        c.quadraticCurveTo(X(18.4), Y(yy), X(22), Y(yy));
        c.stroke();
      }
      break;
    case 'home':
      ring(12, 12, 8.6);
      disc(12, 12, 3);
      break;
    case 'gun':
      fill(3, 19, 3, 15, 9, 13, 13, 13, 13, 19);
      c.lineWidth = 2.6 * u;
      line(10, 13, 21, 5);
      break;
    case 'raft':
      c.lineWidth = 4.2 * u;
      ring(12, 12, 7.6);
      break;
    case 'shelter':
      c.beginPath();
      c.moveTo(X(3), Y(20));
      c.lineTo(X(3), Y(12));
      c.arc(X(12), Y(12), 9 * u, Math.PI, 0);
      c.lineTo(X(21), Y(20));
      c.lineTo(X(16), Y(20));
      c.lineTo(X(16), Y(14));
      c.arc(X(12), Y(14), 4 * u, 0, Math.PI, true);
      c.lineTo(X(8), Y(20));
      c.closePath();
      c.fill();
      break;
    case 'raid':
      line(12, 3, 12, 21);
      line(3, 12, 21, 12);
      ring(12, 12, 6);
      break;
    case 'clock':
      ring(12, 12, 8.8);
      line(12, 6.8, 12, 12, 16, 14);
      break;
    case 'aim':
      ring(12, 12, 7.2);
      line(12, 1.5, 12, 8);
      line(12, 16, 12, 22.5);
      line(1.5, 12, 8, 12);
      line(16, 12, 22.5, 12);
      break;
    case 'flag':
      line(5, 2.5, 5, 22);
      fill(6, 3.5, 20, 3.5, 16.5, 8.5, 20, 13.5, 6, 13.5);
      break;
    case 'note':
      c.fillRect(X(9), Y(9), 6 * u, 6 * u);
      break;
  }
  c.restore();
}

/** 乗員 1 人の影（頭と肩。x は中央・y は頭の上）。fit は塗る、死傷は輪郭だけ */
function paintMan(c: Ctx, x: number, y: number, fit: boolean): void {
  c.beginPath();
  c.arc(x, y + 4, 3.9, 0, TAU);
  c.moveTo(x - 6, y + 26);
  c.lineTo(x - 6, y + 16);
  c.quadraticCurveTo(x - 6, y + 10, x, y + 10);
  c.quadraticCurveTo(x + 6, y + 10, x + 6, y + 16);
  c.lineTo(x + 6, y + 26);
  c.closePath();
  if (fit) c.fill();
  else { c.lineWidth = 1.3; c.stroke(); }
}

/** 魚雷 1 本の点: 塗った丸（命中）・× の入った輪（不発）・輪（外れ） */
function paintDot(c: Ctx, x: number, y: number, kind: FigureKind): void {
  c.beginPath();
  c.arc(x, y, 5.5, 0, TAU);
  if (kind === 'dotHit') { c.fill(); return; }
  c.lineWidth = 1.7;
  c.stroke();
  if (kind !== 'dotDud') return;
  c.beginPath();
  c.moveTo(x - 2.6, y - 2.6);
  c.lineTo(x + 2.6, y + 2.6);
  c.moveTo(x + 2.6, y - 2.6);
  c.lineTo(x - 2.6, y + 2.6);
  c.stroke();
}

/** 1 枚に並べたテクスチャ（無ければ描く）。枠の名は IconKind・FigureKind */
export function ensureResultIcons(scene: Phaser.Scene): string {
  if (scene.textures.exists(RESULT_ICON_KEY)) return RESULT_ICON_KEY;
  const step = CELL * K + GAP;
  const figures = Object.keys(FIGURE_SIZE) as FigureKind[];
  const w = step * ICONS.length;
  const top = step; // 2 段目（乗員と点）
  const tex = scene.textures.createCanvas(RESULT_ICON_KEY, w, top + 30 * K + GAP);
  if (!tex) return RESULT_ICON_KEY;
  const c = tex.context;
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#ffffff';
  ICONS.forEach((k, i) => {
    paintIcon(c, k, i * step, 0, CELL * K);
    tex.add(k, 0, i * step, 0, CELL * K, CELL * K);
  });
  c.scale(K, K);
  let x = 0;
  for (const f of figures) {
    const [fw, fh] = FIGURE_SIZE[f];
    const y = top / K;
    if (f === 'man' || f === 'manDown') paintMan(c, x + fw / 2, y + 2, f === 'man');
    else paintDot(c, x + fw / 2, y + fh / 2, f);
    tex.add(f, 0, x * K, y * K, fw * K, fh * K);
    x += fw + GAP;
  }
  tex.refresh();
  return RESULT_ICON_KEY;
}
