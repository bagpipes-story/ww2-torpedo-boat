// 殴り込みのタブの背景（v0.13.8）: 夜の母港を真上から。左の海に魚雷艇の桟橋（背骨と渡り板・灯り 5 つ）、右の岸壁に 4 つの乾ドック（扉船・渠底の段・盤木・縁の灯り）。艇と艦・番号・値段は画面の側が載せる。
// 背景は 1 回だけ Canvas に描く（assets/store-art-queue の仕事に分けて 1 コマに 1 つ）。まだ配備していないドックは水を張った渠（wetPiece）を上に重ねる＝配備で水が引く。
// 灯り・木・海の光の筋の描き方は桟橋の絵（store-pier-paint）と同じ道具（store-pen）。乱数は posterRng（種から）。
import type Phaser from 'phaser';
import { portGeo, PORT_DOCKS, portRowY, type PortGeo } from '../config/store-port-config';
import { STAGE_H } from '../config/store-stage-config';
import { STORE_BG_K } from './store-pier-paint';
import { storePiece, type StoreArtJob, type StoreArtPiece } from './store-art-queue';
import { COOL_RIM, dot, flatG, glow, mix, posterRng, rgba, WORK_LAMP, type PenCtx } from './store-pen';

const BLACK = 0x000000;
const WHITE = 0xffffff;
const QUAY = 0x2c343c;
const WOOD = 0x5a4632;
const LAMP_GLOW = 0xffa850;
const LAMP_CORE = 0xffe6bd;
/** 桟橋の背骨の幅・渡り板の長さと厚さ */
const SPINE_W = 14;
const BROW_L = 74;
const BROW_H = 5;
/** 岸壁の縁（ドックの列の上）と縁石の太さ */
const QUAY_TOP = 8;
/** ドックの縁の灯り: 渠の幅に対する x の割合・行の下の縁からの差 */
const DOCK_LAMPS: readonly number[] = [0.12, 0.62, 1.04];
const DOCK_LAMP_DY = 4;
/** 海の筋の数（SEA_CUTS の仕事に同じ数ずつ） */
const SEA_STREAKS = 1500;
const SEA_CUTS = 3;
export const PORT_JOBS = SEA_CUTS + 4;
/** ドックの行の中の、渠の上下の余白 */
const DOCK_PAD = 8;

/** 灯り（海の筋を暖かくする）: [x, y, 半径] */
type Warm = readonly [number, number, number];

/** 上から見た夜の海の筋を n 本（続きから描けるように乱数を渡す） */
function streaks(ctx: PenCtx, x0: number, y0: number, x1: number, y1: number, r: () => number, n: number, warm: readonly Warm[]): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * r();
    const y = y0 + (y1 - y0) * r();
    const l = 5 + 16 * r();
    let a = 0.05 + 0.1 * r();
    let c = r() > 0.5 ? 0x8fb8d8 : 0x02060c;
    for (const [wx, wy, wr] of warm) {
      const d = Math.hypot(x - wx, y - wy);
      if (d < wr) { c = 0xffc27a; a = 0.1 + 0.34 * (1 - d / wr) * r(); }
    }
    ctx.fillStyle = rgba(c, a);
    ctx.beginPath();
    ctx.ellipse(x, y, l, 0.7 + 0.8 * r(), -0.06, 0, 6.29);
    ctx.fill();
  }
}

/** 海の面 */
function paintWater(ctx: PenCtx, W: number): void {
  const g = ctx.createLinearGradient(0, 0, W, STAGE_H);
  g.addColorStop(0, '#050b15');
  g.addColorStop(0.45, '#0a1a2b');
  g.addColorStop(1, '#061120');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, STAGE_H);
  glow(ctx, 250, 60, 520, 0x3f6f98, 0.32, 200);
}

/** 岸壁: 影・コンクリートの面と染み・目地・縁石 */
function paintQuay(ctx: PenCtx, W: number, g: PortGeo): void {
  const x0 = g.dx + g.ch;
  const y0 = portRowY(0) - QUAY_TOP;
  const w = W - x0;
  const h = STAGE_H - y0;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = -10;
  ctx.fillStyle = rgba(QUAY, 1);
  ctx.fillRect(x0, y0, w + 10, h);
  ctx.restore();
  const f = ctx.createLinearGradient(x0, 0, W, 0);
  f.addColorStop(0, rgba(mix(QUAY, WHITE, 0.07), 1));
  f.addColorStop(1, rgba(mix(QUAY, BLACK, 0.28), 1));
  ctx.fillStyle = f;
  ctx.fillRect(x0, y0, w, h);
  const r = posterRng(41);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rgba(r() > 0.5 ? BLACK : WHITE, 0.03 + 0.05 * r());
    const s = 1 + 3 * r();
    ctx.fillRect(x0 + w * r(), y0 + h * r(), s * 2, s);
  }
  for (let i = 0; i < 26; i++) glow(ctx, x0 + w * r(), y0 + 400 * r(), 18 + 40 * r(), 0x05080c, 0.16, 8 + 20 * r());
  ctx.fillStyle = rgba(BLACK, 0.28);
  for (let x = x0 + 58; x < W; x += 58) ctx.fillRect(x - 0.5, y0, 1, h);
  ctx.fillStyle = rgba(0x9aa6b1, 0.75);
  ctx.fillRect(x0, y0, w, 2.4);
  ctx.fillRect(x0, y0, 2.4, g.y1 + 12 - y0);
}

/** 乾ドック 1 つ: 縁石・渠底の段・盤木の列・扉船・繋船柱 */
function paintDock(ctx: PenCtx, g: PortGeo, i: number): void {
  const bx = g.basinX;
  const bw = g.basinW;
  const by = portRowY(i) + DOCK_PAD;
  const bh = g.rowH - 2 * DOCK_PAD;
  ctx.fillStyle = rgba(0x8a95a0, 1);
  ctx.fillRect(bx - 1, by - 3, bw + 4, bh + 6);
  ctx.fillStyle = rgba(0xffdcae, 0.35);
  ctx.fillRect(bx - 1, by - 3, bw + 4, 1.4);
  [0x39434d, 0x2b333b, 0x20272e, 0x171c22].forEach((c, j) => {
    const d = j * 4;
    const inset = j ? 2 : 0;
    ctx.fillStyle = rgba(c, 1);
    ctx.fillRect(bx + inset, by + d, bw - d * 1.6 - inset, bh - 2 * d);
    ctx.fillStyle = rgba(0xffd6a0, 0.16);
    ctx.fillRect(bx, by + bh - d - 1.2, bw - d * 1.6, 1.2);
  });
  const shade = ctx.createLinearGradient(0, by, 0, by + 26); // 上の縁の影
  shade.addColorStop(0, 'rgba(0,0,0,0.75)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(bx, by, bw, 26);
  const cy = portRowY(i) + g.rowH / 2;
  const block = flatG(ctx, cy - 3, cy + 3, 0x8b6b45);
  for (let x = bx + 12; x < bx + bw - 26; x += 17) {
    ctx.fillStyle = rgba(BLACK, 0.5);
    ctx.fillRect(x + 1, cy - 1, 8, 6);
    ctx.fillStyle = block;
    ctx.fillRect(x, cy - 3, 8, 5);
  }
  paintGate(ctx, g.dx + g.ch, by - 5, g.cai, bh + 10);
  for (const y of [by - 7, by + bh + 7]) {
    for (const u of [0.24, 0.5, 0.76]) {
      dot(ctx, bx + bw * u + 1, y + 1.4, 2.4, BLACK, 0.6);
      dot(ctx, bx + bw * u, y, 2.2, 0xaab4be);
    }
  }
}
/** 扉船（渠の口を閉じる鋼の箱） */
function paintGate(ctx: PenCtx, x: number, y: number, w: number, h: number): void {
  const c = 0x8a949e;
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, rgba(mix(c, BLACK, 0.45), 1));
  g.addColorStop(0.28, rgba(mix(c, WORK_LAMP, 0.42), 1));
  g.addColorStop(0.5, rgba(c, 1));
  g.addColorStop(0.85, rgba(mix(c, BLACK, 0.55), 1));
  g.addColorStop(1, rgba(mix(c, COOL_RIM, 0.3), 1));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = rgba(0x10151a, 0.7);
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}
/** ドックの間の起重機の軌条 */
function paintRails(ctx: PenCtx, W: number, g: PortGeo): void {
  const x = g.dx + g.ch + 8;
  const w = W - x - 32;
  for (let i = 0; i < 3; i++) {
    const y = (portRowY(i) + g.rowH + portRowY(i + 1)) / 2;
    for (const d of [-2, 2]) {
      ctx.fillStyle = rgba(0x0b0f14, 0.6);
      ctx.fillRect(x, y + d - 0.4, w, 1.8);
      ctx.fillStyle = rgba(0xaab6c2, 0.5);
      ctx.fillRect(x, y + d - 1, w, 1);
    }
  }
}

/** 魚雷艇の桟橋: 背骨と、2 隊ごとの渡り板（板の目・先の杭） */
function paintPtPier(ctx: PenCtx, g: PortGeo): void {
  const x = g.spineX - SPINE_W / 2;
  const y0 = portRowY(0) - 9; // 上の一言（y 89 まで）に触れない
  const h = g.y1 - portRowY(0) + 17;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = rgba(WOOD, 1);
  ctx.fillRect(x, y0, SPINE_W, h);
  ctx.restore();
  const f = ctx.createLinearGradient(x, 0, x + SPINE_W, 0);
  f.addColorStop(0, rgba(mix(WOOD, WORK_LAMP, 0.35), 1));
  f.addColorStop(1, rgba(mix(WOOD, BLACK, 0.3), 1));
  ctx.fillStyle = f;
  ctx.fillRect(x, y0, SPINE_W, h);
  ctx.fillStyle = rgba(BLACK, 0.28);
  for (let y = y0 + 4; y < y0 + h - 2; y += 5) ctx.fillRect(x, y, SPINE_W, 1);
  for (let i = 0; i <= 4; i++) {
    const y = browY(i);
    for (const s of [-1, 1]) {
      const bx = s < 0 ? x - BROW_L : x + SPINE_W;
      ctx.fillStyle = rgba(BLACK, 0.5);
      ctx.fillRect(bx, y + 3, BROW_L, BROW_H + 1);
      ctx.fillStyle = flatG(ctx, y, y + BROW_H, WOOD);
      ctx.fillRect(bx, y, BROW_L, BROW_H);
      ctx.fillStyle = rgba(BLACK, 0.3);
      for (let q = 0; q < BROW_L; q += 6) ctx.fillRect(bx + q, y, 1, BROW_H);
      dot(ctx, s < 0 ? bx + 2 : bx + BROW_L - 2, y + BROW_H / 2, 3.4, 0x8d7354);
    }
  }
}
/** i 番目の渡り板の上の縁（0 は一番上の隊の上） */
function browY(i: number): number {
  return portRowY(i) - 5 - (i ? 3 : 0);
}
/** 桟橋の灯り 5 つ */
function pierLamps(g: PortGeo): Warm[] {
  return [0, 1, 2, 3, 4].map((i) => [g.spineX, portRowY(0) + (i ? -4 : 2) + i * 0.98 * (g.rowH + g.gap), i ? 120 : 84]);
}

/** 灯りのにじみ（足し算） */
function paintLamps(ctx: PenCtx, g: PortGeo): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r] of pierLamps(g)) {
    glow(ctx, x, y, r * 0.77, LAMP_GLOW, 0.34, r * 0.55);
    glow(ctx, x, y, 11, LAMP_CORE, 0.95);
  }
  for (let i = 0; i < PORT_DOCKS; i++) for (const u of DOCK_LAMPS) dockLamp(ctx, g.basinX + g.basinW * u, portRowY(i) + g.rowH + DOCK_LAMP_DY);
  ctx.restore();
}
function dockLamp(ctx: PenCtx, x: number, y: number): void {
  glow(ctx, x, y, 118, LAMP_GLOW, 0.26, 62);
  glow(ctx, x, y, 8, LAMP_CORE, 0.9);
}

/** 背景を描く仕事の並び（どれも 20 ms まで） */
export function portSteps(ctx: PenCtx, W: number): StoreArtJob[] {
  const g = portGeo(W);
  const r = posterRng(3);
  const warm = pierLamps(g);
  const sea = (): void => streaks(ctx, 0, 0, g.dx + 30, STAGE_H, r, SEA_STREAKS / SEA_CUTS, warm);
  return [
    () => paintWater(ctx, W), // Canvas を作るコマ
    ...Array.from({ length: SEA_CUTS }, () => sea),
    () => { streaks(ctx, g.dx + 30, 0, W, portRowY(0), r, 130, []); paintQuay(ctx, W, g); },
    () => { for (let i = 0; i < PORT_DOCKS; i++) paintDock(ctx, g, i); paintRails(ctx, W, g); paintPtPier(ctx, g); },
    () => paintLamps(ctx, g),
  ];
}
/** 背景 1 枚（tex-store-port。W × 720） */
export function portPiece(scene: Phaser.Scene, W: number): StoreArtPiece {
  return storePiece(scene, 'port', W, STAGE_H, STORE_BG_K, (ctx) => portSteps(ctx, W), PORT_JOBS);
}

/** 水を張った渠（tex-store-wet-<i>。渠の内側の大きさ・左上が portWetRect）。上下の縁の灯りのにじみも入れる（背景の灯りの上に重ねるので） */
export function wetPiece(scene: Phaser.Scene, W: number, i: number): StoreArtPiece {
  const { w, h } = portWetRect(W, i);
  return storePiece(scene, `wet-${i}`, w, h, STORE_BG_K, (ctx) => [() => paintWet(ctx, w, h, i)]);
}
/** i 番目のドックの渠の内側（論理 px） */
export function portWetRect(W: number, i: number): { x: number; y: number; w: number; h: number } {
  const g = portGeo(W);
  return { x: g.basinX, y: portRowY(i) + DOCK_PAD, w: g.basinW, h: g.rowH - 2 * DOCK_PAD };
}
export function paintWet(ctx: PenCtx, w: number, h: number, i: number): void {
  const f = ctx.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, '#071625');
  f.addColorStop(0.4, '#12344e');
  f.addColorStop(1, '#0c2539');
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, w, h);
  streaks(ctx, 0, 0, w, h, posterRng(60 + i), 150, [[w * 0.62, h, 90]]);
  ctx.globalCompositeOperation = 'lighter';
  for (const u of DOCK_LAMPS) {
    dockLamp(ctx, w * u, h + DOCK_PAD + DOCK_LAMP_DY);
    if (i > 0) dockLamp(ctx, w * u, -DOCK_PAD - DOCK_LAMP_DY);
  }
}
