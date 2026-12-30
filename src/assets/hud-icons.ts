// HUD の絵の印 1（v0.13.20）: 右の兵装と技能・左の丸。48 の升目の真ん中を原点に、白で形だけを描く（色は掛ける・陰は assets/hud-atlas が左上からの光で付ける）。
// Phaser に依らない（道具 scripts の見本の頁でも描ける）。線の太さは 3.4 にそろえ、抜きは cut（その形だけ透かす）。
export type Pen2D = CanvasRenderingContext2D;
export type IconDraw = (c: Pen2D) => void;
export const STROKE = 3.4;

/** 線（端は丸い） */
export function line(c: Pen2D, w: number, ...p: readonly number[]): void {
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.stroke();
}
export function poly(c: Pen2D, ...p: readonly number[]): void {
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.closePath();
  c.fill();
}
export function disc(c: Pen2D, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
export function ring(c: Pen2D, x: number, y: number, r: number, w: number, a0 = 0, a1 = Math.PI * 2): void {
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x, y, r, a0, a1);
  c.stroke();
}
export function round(c: Pen2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
/** f が描いた形を抜く */
export function cut(c: Pen2D, f: () => void): void {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  f();
  c.restore();
}
export function turned(c: Pen2D, deg: number, f: () => void, x = 0, y = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate((deg * Math.PI) / 180);
  f();
  c.restore();
}

/** 連装の機銃: 銃架の輪の上の 2 本の銃身（右上へ） */
const gun: IconDraw = (c) => {
  turned(c, -38, () => {
    for (const y of [-6.2, 3.2]) {
      round(c, -6, y - 1.6, 28, 4.4, 1.6); // 銃身の覆い
      round(c, 20, y - 0.5, 7, 2.2, 1); // 銃口
      round(c, -20, y - 2.8, 16, 6.6, 1.6); // 機関部
      cut(c, () => { for (let i = 0; i < 4; i++) disc(c, 1 + i * 5, y + 0.6, 1.05); });
    }
    round(c, -24, -5.4, 5, 11, 2); // 握り
  }, 2, -5);
  poly(c, -5, 4, 3, 4, 7, 17, -9, 17);
  round(c, -15, 17.5, 28, 5, 2.5);
};

/** 煙幕: 右から左へ太くなる煙 */
const smoke: IconDraw = (c) => {
  disc(c, -7, -5, 11.5);
  disc(c, 8, -4, 9);
  disc(c, 16, 3.5, 6.5);
  disc(c, -16, 4, 7);
  round(c, -22, 0, 44, 11, 5.5);
  cut(c, () => {
    ring(c, -7, -4.5, 6, 2.4, Math.PI * 0.72, Math.PI * 1.62);
    ring(c, 9, -2.5, 4.4, 2.2, Math.PI * 1.02, Math.PI * 1.95);
  });
  line(c, 3.2, -16, 16.6, 4, 16.6);
  line(c, 3.2, 10.5, 16.6, 16, 16.6);
};

/** 見張り: 正面の双眼鏡 */
const lookout: IconDraw = (c) => {
  for (const s of [-1, 1]) {
    poly(c, s * 4, -14, s * 13, -14, s * 20, 4, s * 2.5, 4);
    disc(c, s * 11.2, 7, 9.8);
    round(c, s * 8.6 - 5.2, -18.5, 10.4, 6, 2);
    cut(c, () => ring(c, s * 11.2, 7, 6, 2));
    cut(c, () => ring(c, s * 11.2, 7, 2.6, 1.8, Math.PI * 1.05, Math.PI * 1.6));
  }
  round(c, -4, -7, 8, 9, 2);
};

/** 消火: 消火器と吹き出し */
const douse: IconDraw = (c) => {
  round(c, -5, -7, 16, 28, 5);
  round(c, -1, -13, 8, 7, 2);
  line(c, 3.2, -4, -16.5, 13, -19);
  line(c, 3, 1, -13, -8, -13);
  line(c, 3, -8, -13, -13.5, -8.5, -13.5, -4);
  poly(c, -16, -5, -11, -5, -10, 1, -17, 1);
  cut(c, () => round(c, -1.5, 0, 9, 9, 1.6));
  disc(c, -17.5, 6, 1.9);
  disc(c, -12.5, 7.5, 1.9);
  disc(c, -20, 12, 1.9);
  disc(c, -14.5, 13.5, 1.9);
};

/** 識別: 発光信号の灯 */
const identify: IconDraw = (c) => {
  poly(c, -19, -9, -5, -13, -5, 13, -19, 9);
  round(c, -4, -14.5, 5, 29, 2);
  line(c, 3.4, -14, 11, -14, 20);
  line(c, 3.4, -20, 20, -8, 20);
  cut(c, () => { for (const y of [-6, 0, 6]) line(c, 1.8, -16, y, -8.5, y); });
  line(c, STROKE, 7, 0, 20, 0);
  line(c, STROKE, 6.5, -8, 17.5, -14);
  line(c, STROKE, 6.5, 8, 17.5, 14);
};

/** 切替: 回る 2 本の矢印（真ん中に番号） */
const swap: IconDraw = (c) => {
  for (const s of [0, 180]) {
    turned(c, s, () => {
      ring(c, 0, 0, 18.5, 3.2, Math.PI * 1.08, Math.PI * 1.78);
      turned(c, 48, () => poly(c, 0, -7, 11, 0, 0, 7), 13.4, -13.2);
    });
  }
};

/** 拡大: 虫めがねに＋ */
const zoom: IconDraw = (c) => {
  ring(c, -4, -4, 13, 4);
  line(c, 6.4, 7.5, 7.5, 17.5, 17.5);
  line(c, 3.4, -10, -4, 2, -4);
  line(c, 3.4, -4, -10, -4, 2);
};

/** 静音: 三つ羽根のスクリューと、静かな波 */
const silent: IconDraw = (c) => {
  for (const a of [0, 120, 240]) {
    turned(c, a, () => {
      c.beginPath();
      c.moveTo(0, -2);
      c.bezierCurveTo(-9, -5, -10, -17, 0, -19);
      c.bezierCurveTo(8, -18, 7, -8, 0, -2);
      c.fill();
    }, 0, -4);
  }
  cut(c, () => ring(c, 0, -4, 5, 1.8));
  disc(c, 0, -4, 3.6);
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-17, 18);
  c.bezierCurveTo(-11, 14.5, -6, 14.5, 0, 18);
  c.bezierCurveTo(6, 21.5, 11, 21.5, 17, 18);
  c.stroke();
};

/** 倍速: 右向きの三角 2 つ */
const fast: IconDraw = (c) => {
  for (const x of [-15, 3]) {
    c.beginPath();
    c.moveTo(x + 1.5, -13);
    c.lineTo(x + 15.5, -1.4);
    c.quadraticCurveTo(x + 17, 0, x + 15.5, 1.4);
    c.lineTo(x + 1.5, 13);
    c.quadraticCurveTo(x, 14, x, 12);
    c.lineTo(x, -12);
    c.quadraticCurveTo(x, -14, x + 1.5, -13);
    c.fill();
  }
};

/** 全景: 四隅の枠と、真ん中の自艇 */
const pano: IconDraw = (c) => {
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) line(c, 3.8, sx * 18, sy * 6.5, sx * 18, sy * 14, sx * 9.5, sy * 14);
  poly(c, 0, -7.5, 4.4, 1, 4, 7, -4, 7, -4.4, 1);
};

const pause: IconDraw = (c) => {
  round(c, -11.5, -14, 8, 28, 2);
  round(c, 3.5, -14, 8, 28, 2);
};
const lock: IconDraw = (c) => {
  ring(c, 0, -6, 7.5, 4, Math.PI, Math.PI * 2);
  round(c, -12, -5, 24, 20, 3);
  cut(c, () => { disc(c, 0, 3.4, 2.8); line(c, 2.6, 0, 4, 0, 9); });
};

export const PAD_ICONS: Readonly<Record<string, IconDraw>> = { gun, smoke, lookout, douse, identify, swap, zoom, silent, fast, pano, pause, lock };
