// 出撃準備の暗がりと地（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: 一枚絵の上で字を読ませる暗がり（左の列・上の段・右の柱の後ろ・計器・杯の文の後ろ）、計器の上の線、板の地、「出撃」の灯り。
import { BRF_AMBER, BRF_HOME } from '../config/briefing-layout-config';
import { rgba } from './poster-scene';

type Ctx = CanvasRenderingContext2D;
const INK = '3,7,14';

export interface ScrimLayout {
  W: number;
  H: number;
  /** 左の列の幅・計器の線の y・右の柱の左端 */
  L: number;
  hairY: number;
  railX: number;
  /** 昼の一枚絵は少し濃く */
  day: boolean;
  /** 金の杯の文（無ければ null） */
  cup: { x: number; w: number } | null;
  /** 題か杯の字の後ろに来る月（欠けた月が字の脇に染みのように残らないように沈める。無ければ null） */
  moon: { x: number; y: number; r: number } | null;
}

/** 論理 px で描く（呼ぶ側が小さい Canvas に縮めて貼る） */
export function paintScrim(ctx: Ctx, q: ScrimLayout): void {
  const k = q.day ? 1.06 : 1;
  const band = (x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, number])[], r: readonly [number, number, number, number]): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [t, a] of stops) g.addColorStop(t, `rgba(${INK},${Math.min(1, a)})`);
    ctx.fillStyle = g;
    ctx.fillRect(...r);
  };
  const left = q.L + 170;
  band(0, 0, left, 0, [[0, 0.84 * k], [0.55, 0.72 * k], [0.8, 0.42 * k], [1, 0]], [0, 0, left, q.H]);
  band(0, 0, 0, 150, [[0, 0.62], [0.5, 0.36], [1, 0]], [0, 0, q.W, 150]);
  if (q.cup) {
    // 杯の文の後ろ（星弾の光に重なっても読める）
    ctx.save();
    ctx.translate(q.cup.x + q.cup.w / 2, 102);
    ctx.scale((q.cup.w / 2 + 30) / 60, 0.62);
    const g = ctx.createRadialGradient(0, 0, 18, 0, 0, 60);
    g.addColorStop(0, `rgba(${INK},0.62)`);
    g.addColorStop(1, `rgba(${INK},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-60, -60, 120, 120);
    ctx.restore();
  }
  if (q.moon) {
    const { x, y, r } = q.moon;
    const w = r * 4.6; // 月の周りの明るみまで、なだらかに
    const g = ctx.createRadialGradient(x, y, 0, x, y, w);
    for (const [t, a] of [[0, 0.8], [0.24, 0.78], [0.5, 0.5], [0.75, 0.18], [1, 0]] as const) g.addColorStop(t, `rgba(${INK},${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(x - w, y - w, w * 2, w * 2);
  }
  band(q.railX - 70, 0, q.W, 0, [[0, 0], [0.3, 0.34], [1, 0.62]], [q.railX - 70, 0, q.W - q.railX + 70, q.H]);
  band(0, q.hairY - 46, 0, q.H, [[0, 0], [46 / (q.H - q.hairY + 46), 0.74], [0.42, 0.88], [1, 0.97]], [0, q.hairY - 46, q.W, q.H]);
}

/** 計器の上の線（幅 w）: 左が琥珀、右の柱の手前で消える */
export function paintHairline(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, rgba(BRF_AMBER, 0.75));
  g.addColorStop(0.4, rgba(BRF_HOME, 0.42));
  g.addColorStop(1, rgba(BRF_HOME, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/** 板の地（上から下へ）。alarm = 警報の札 */
export function paintPanel(ctx: Ctx, w: number, h: number, alarm: boolean): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, alarm ? 'rgba(66,14,10,0.94)' : 'rgba(8,20,34,0.94)');
  g.addColorStop(1, alarm ? 'rgba(26,8,8,0.94)' : 'rgba(5,12,22,0.94)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/** 「出撃」の灯り（足し算で貼る丸い光。直径 d） */
export function paintGoldGlow(ctx: Ctx, d: number): void {
  const g = ctx.createRadialGradient(d / 2, d / 2, d * 0.04, d / 2, d / 2, d / 2);
  g.addColorStop(0, rgba(0xf2b04c, 0.42));
  g.addColorStop(1, rgba(0xf2b04c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, d, d);
}

/** 距離の棒の中身（左 0.35 → 右 0.95） */
export function paintBarFill(ctx: Ctx, w: number, h: number, color: number): void {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, rgba(color, 0.35));
  g.addColorStop(1, rgba(color, 0.95));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
