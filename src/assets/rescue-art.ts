// v0.8.5 S2（us_07「D-Day・生存者救助」）の絵: 生存者の群（人数ごとの frame）・機雷（見えた物の絵）・水路のブイ（赤と緑の frame）と、味方のフレッチャー級（フィッチと沈むコリー）。
// CLAUDE.md §2「アート」: コードで描く（Canvas の 2D に 1 回。外部の画像なし）。Boot が救助の任務（v0_1_prototype.rescue）のある時に 1 回だけ（§7）。定数は config/rescue-art-config。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import {
  BUOY_GREEN, BUOY_R, BUOY_RED, BUOY_RIM, BUOY_TEX_UNITS,
  MINE_BALL_COLOR, MINE_BALL_R, MINE_HORNS, MINE_HORN_UNITS, MINE_RIM_COLOR, MINE_RING_ALPHA, MINE_RING_COLOR, MINE_RING_R, MINE_TEX_UNITS,
  RESCUE_SHIP_ENEMY_ID, RESCUE_TEX_ALLY_SHIP, RESCUE_TEX_BUOY, RESCUE_TEX_DENSITY, RESCUE_TEX_MINE, RESCUE_TEX_SURVIVORS,
  SURVIVOR_FOAM_ALPHA, SURVIVOR_FOAM_R, SURVIVOR_HEADS_MAX, SURVIVOR_HEAD_COLOR, SURVIVOR_HEAD_R, SURVIVOR_RAFT_COLOR, SURVIVOR_RAFT_FROM, SURVIVOR_RIPPLE_ALPHA, SURVIVOR_RIPPLE_R,
  SURVIVOR_SKIN_COLOR, SURVIVOR_SPOTS, SURVIVOR_TEX_UNITS, SURVIVOR_TURNS, SURVIVOR_VEST_COLOR, SURVIVOR_VEST_R,
} from '../config/rescue-art-config';
import { paintAllyFletcherTexture } from './destroyer-art';
import { paintCanvas } from './sea-art';

type C = CanvasRenderingContext2D;

function css(c: number, a = 1): string {
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

function disc(ctx: C, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** 1 枚の絵を units × units 単位（frames 枚を縦に）で描く。表示は 1 / (RENDER_SCALE × 密度) */
function paintUnits(scene: Phaser.Scene, key: string, units: number, frames: number, draw: (ctx: C, f: number) => void): void {
  const px = Math.ceil(units * RENDER_SCALE * RESCUE_TEX_DENSITY);
  const s = px / units;
  paintCanvas(scene, key, px, px, (ctx) => {
    for (let f = 0; f < frames; f++) {
      ctx.save();
      ctx.translate(0, f * px);
      ctx.scale(s, s);
      draw(ctx, f);
      ctx.restore();
    }
  }, frames);
}

type Rgb = readonly [number, number, number];
const rgb = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
/** 色を明るく（k > 0 は白へ）・暗く（k < 0 は黒へ） */
function tone(c: number, k: number, a = 1): string {
  const t = k > 0 ? 255 : 0;
  const m = Math.abs(k);
  return `rgba(${rgb(c).map((v) => Math.round(v + (t - v) * m)).join(',')},${a})`;
}

/** やわらかい丸（中 a → 縁 0）: 泡・影・にじみ */
function soft(ctx: C, x: number, y: number, r: number, c: number, a: number, squash = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squash);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(0.55, css(c, a * 0.62));
  g.addColorStop(1, css(c, 0));
  disc(ctx, 0, 0, r, g);
  ctx.restore();
}
/** 左上から光の当たる丸い物（球・頭） */
function ball(ctx: C, x: number, y: number, r: number, c: number, hi = 0.5, lo = 0.55): void {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
  g.addColorStop(0, tone(c, hi));
  g.addColorStop(0.45, tone(c, 0));
  g.addColorStop(1, tone(c, -lo));
  disc(ctx, x, y, r, g);
}

/** 水に浮く人 1 名: 泡・影・肩まで出た救命胴衣（首を囲む馬蹄の形）・頭・上げた片腕 */
function survivor(ctx: C, x: number, y: number, turn: number, wave: boolean): void {
  soft(ctx, x + 1, y + 1.2, SURVIVOR_FOAM_R, 0x0a1826, 0.5, 0.8);
  soft(ctx, x, y, SURVIVOR_FOAM_R, 0xeaf4fa, SURVIVOR_FOAM_ALPHA, 0.84);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((turn * Math.PI) / 180);
  const r = SURVIVOR_VEST_R;
  ctx.lineCap = 'round';
  if (wave) {
    ctx.strokeStyle = css(SURVIVOR_SKIN_COLOR);
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -0.4);
    ctx.lineTo(r * 1.35, -r * 1.05);
    ctx.stroke();
  }
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, tone(SURVIVOR_VEST_COLOR, 0.42));
  g.addColorStop(0.5, tone(SURVIVOR_VEST_COLOR, 0));
  g.addColorStop(1, tone(SURVIVOR_VEST_COLOR, -0.5));
  ctx.strokeStyle = tone(SURVIVOR_VEST_COLOR, -0.72);
  ctx.lineWidth = 0.55;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0.35, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 首の前で割れた胴衣の合わせ目
  ctx.strokeStyle = tone(SURVIVOR_VEST_COLOR, -0.6);
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(0, 0.6);
  ctx.lineTo(0, r * 1.05);
  ctx.stroke();
  ball(ctx, 0, -0.35, SURVIVOR_HEAD_R + 0.28, SURVIVOR_SKIN_COLOR, 0.25, 0.4);
  ball(ctx, 0, -0.6, SURVIVOR_HEAD_R, SURVIVOR_HEAD_COLOR, 0.3, 0.5);
  ctx.restore();
}

/** カーリー筏: 丸みのある長い輪と、中の格子 */
function raft(ctx: C, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.42);
  soft(ctx, 0.8, 1, 9.5, 0x0a1826, 0.5, 0.72);
  soft(ctx, 0, 0, 10, 0xeaf4fa, 0.34, 0.72);
  const ring = (w: number, c: string, dx: number, dy: number): void => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.ellipse(dx, dy, 6.4, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  };
  ctx.fillStyle = tone(SURVIVOR_RAFT_COLOR, -0.62);
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ring(2.9, tone(SURVIVOR_RAFT_COLOR, -0.55), 0, 0);
  ring(2.1, tone(SURVIVOR_RAFT_COLOR, -0.05), -0.1, -0.15);
  ring(0.8, tone(SURVIVOR_RAFT_COLOR, 0.5), -0.35, -0.5);
  ctx.restore();
}

/** 生存者の群: frame pN は N+1 名（やわらかい波立ち・泡・救命胴衣の橙・頭。人数が多い群は筏につかまる） */
function paintSurvivors(scene: Phaser.Scene): void {
  const c = SURVIVOR_TEX_UNITS / 2;
  paintUnits(scene, RESCUE_TEX_SURVIVORS, SURVIVOR_TEX_UNITS, SURVIVOR_HEADS_MAX, (ctx, f) => {
    soft(ctx, c, c, SURVIVOR_RIPPLE_R, 0xdff0fa, SURVIVOR_RIPPLE_ALPHA, 0.9);
    const n = f + 1;
    if (n >= SURVIVOR_RAFT_FROM) raft(ctx, c, c);
    for (let i = 0; i < n; i++) {
      const [dx, dy] = SURVIVOR_SPOTS[i]!;
      survivor(ctx, c + dx, c + dy, SURVIVOR_TURNS[i]!, i % 3 === 1);
    }
  });
}

/** 機雷: やわらかい赤い警告の光・波に洗われる暗い鉄の球と角 */
function paintMine(scene: Phaser.Scene): void {
  const c = MINE_TEX_UNITS / 2;
  paintUnits(scene, RESCUE_TEX_MINE, MINE_TEX_UNITS, 1, (ctx) => {
    // 警告の光: 輪の半径で一番濃く、内と外へ溶ける（細い線の輪にしない）
    const g = ctx.createRadialGradient(c, c, MINE_BALL_R, c, c, c - 0.5);
    const q = (MINE_RING_R - MINE_BALL_R) / (c - 0.5 - MINE_BALL_R);
    g.addColorStop(0, css(MINE_RING_COLOR, 0.12));
    g.addColorStop(q * 0.72, css(MINE_RING_COLOR, MINE_RING_ALPHA * 0.34));
    g.addColorStop(q, css(MINE_RING_COLOR, MINE_RING_ALPHA));
    g.addColorStop(1, css(MINE_RING_COLOR, 0));
    disc(ctx, c, c, c - 0.5, g);
    soft(ctx, c + 1.6, c + 2, MINE_BALL_R * 1.7, 0x06101a, 0.62);
    soft(ctx, c, c, MINE_BALL_R * 1.55, 0xeaf4fa, 0.5);
    for (let i = 0; i < MINE_HORNS; i++) {
      const a = (i / MINE_HORNS) * Math.PI * 2 - Math.PI / 2 + 0.3;
      const [x, y] = [c + Math.cos(a) * (MINE_BALL_R + MINE_HORN_UNITS * 0.34), c + Math.sin(a) * (MINE_BALL_R + MINE_HORN_UNITS * 0.34)];
      ball(ctx, x, y, MINE_HORN_UNITS * 0.56, MINE_RIM_COLOR, 0.55, 0.5);
    }
    disc(ctx, c, c, MINE_BALL_R + 0.45, tone(MINE_BALL_COLOR, -0.6));
    ball(ctx, c, c, MINE_BALL_R, MINE_BALL_COLOR, 0.62, 0.62);
    // 溶接の帯と、球の上の角
    ctx.strokeStyle = tone(MINE_BALL_COLOR, -0.5, 0.8);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.ellipse(c, c, MINE_BALL_R * 0.98, MINE_BALL_R * 0.4, -0.5, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [[0.1, -0.1], [-0.52, 0.3], [0.5, 0.42]] as const) ball(ctx, c + dx * MINE_BALL_R, c + dy * MINE_BALL_R, MINE_HORN_UNITS * 0.5, MINE_RIM_COLOR, 0.7, 0.45);
  });
}

/** 水路のブイ: p0 赤（左舷）・p1 緑（右舷）。白い太い輪と色の円（引いた画面でも、どちらの舷か一目で分かる）に、丸みの光と陰・頂の暗い灯の籠・海に落ちる影 */
function paintBuoy(scene: Phaser.Scene): void {
  const c = BUOY_TEX_UNITS / 2;
  const R = BUOY_R + BUOY_RIM;
  paintUnits(scene, RESCUE_TEX_BUOY, BUOY_TEX_UNITS, 2, (ctx, f) => {
    const col = f === 0 ? BUOY_RED : BUOY_GREEN;
    soft(ctx, c + 0.9, c + 1.1, R * 1.1, 0x06101a, 0.75);
    disc(ctx, c, c, R, css(0xf8fbfd));
    disc(ctx, c, c, BUOY_R + 0.12, tone(col, -0.35));
    disc(ctx, c, c, BUOY_R - 0.25, css(col));
    // 左上の光と右下の陰（色の円は塗りつぶしのまま＝赤と緑が濁らない）
    const g = ctx.createRadialGradient(c - 2.4, c - 2.8, 0.4, c, c, BUOY_R);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.42, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.3)');
    disc(ctx, c, c, BUOY_R - 0.25, g);
    ball(ctx, c, c, BUOY_R * 0.32, 0x23262a, 0.5, 0.5);
  });
}

/** Boot で 1 回（救助の任務がある時だけ呼ぶ）: 生存者・機雷・ブイと味方のフレッチャー級（寸法は RESCUE_SHIP_ENEMY_ID の記録 × sprite_scale） */
export function generateRescueTextures(scene: Phaser.Scene, data: GameData, spriteScale: number): void {
  paintSurvivors(scene);
  paintMine(scene);
  paintBuoy(scene);
  const r = getEnemyRecord(data, RESCUE_SHIP_ENEMY_ID);
  paintAllyFletcherTexture(scene, { lengthUnits: r.length_m * spriteScale, beamUnits: r.beam_m * spriteScale }, RESCUE_TEX_ALLY_SHIP);
}

/** 艇・艦と同じ表示の倍率（1 / (RENDER_SCALE × 密度)） */
export function rescueArtScale(): number {
  return 1 / RENDER_SCALE / RESCUE_TEX_DENSITY;
}
