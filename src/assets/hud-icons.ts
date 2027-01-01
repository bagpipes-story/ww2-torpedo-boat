// HUD の絵の印 1（v0.13.20）: 描く道具と、左の丸（拡大・静音・倍速・全景・一時停止・錠）。右の兵装と技能の印は assets/hud-icons-pads。48 の升目の真ん中を原点に、白と灰の面で形だけを描く（色は使う所で掛ける・
// 光と角の丸みは assets/hud-pad-parts が付ける）。Phaser に依らない（道具の見本の頁でも描ける）。線の太さは 3.4 にそろえ、抜きは cut（その形だけ透かす）。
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
/** 角の丸い四角の道（Canvas の roundRect は iOS 16 から＝使わない。tests/ios-floor） */
export function roundPath(c: Pen2D, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
}
export function round(c: Pen2D, x: number, y: number, w: number, h: number, r: number): void {
  roundPath(c, x, y, w, h, r);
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

/** 面の明るさ 3 段（手前・中・奥）。小さくても塊が分かれて見える */
export const TONE = { hi: '#ffffff', mid: '#d9dfdb', low: '#a3b1b4' } as const;

/** 拡大: 虫めがねに＋（丸の印は小さく出るので線を太く） */
const zoom: IconDraw = (c) => {
  ring(c, -4.5, -4.5, 14, 5.2);
  line(c, 8.6, 9.6, 9.6, 17.4, 17.4);
  line(c, 4.4, -11, -4.5, 2, -4.5);
  line(c, 4.4, -4.5, -11, -4.5, 2);
};

/** 静音: 三つ羽根のスクリュー */
const silent: IconDraw = (c) => {
  for (const a of [0, 120, 240]) {
    turned(c, a, () => {
      c.beginPath();
      c.moveTo(-1.4, -4);
      c.bezierCurveTo(-15, -8, -13.4, -25, 1.8, -24);
      c.bezierCurveTo(13, -22.4, 10.6, -10, 1.4, -4);
      c.closePath();
      c.fill();
    }, 0, 3);
  }
  cut(c, () => ring(c, 0, 3, 6.7, 3.6));
  disc(c, 0, 3, 5);
};

/** 倍速: 右向きの三角 2 つ */
const fast: IconDraw = (c) => {
  for (const x of [-20, 1.5]) {
    c.beginPath();
    c.moveTo(x + 2.4, -15);
    c.lineTo(x + 18.6, -2);
    c.quadraticCurveTo(x + 21, 0, x + 18.6, 2);
    c.lineTo(x + 2.4, 15);
    c.quadraticCurveTo(x, 16.6, x, 13.6);
    c.lineTo(x, -13.6);
    c.quadraticCurveTo(x, -16.6, x + 2.4, -15);
    c.fill();
  }
};

/** 全景: 3 つに折った海図（真ん中に自艇） */
const pano: IconDraw = (c) => {
  c.fillStyle = TONE.hi;
  poly(c, -23.5, -18.5, -8.4, -12.5, -8.4, 20, -23.5, 14);
  poly(c, 8.4, -18.5, 23.5, -12.5, 23.5, 20, 8.4, 14);
  c.fillStyle = TONE.mid;
  poly(c, -5.8, -12.5, 5.8, -18.5, 5.8, 14, -5.8, 20);
  cut(c, () => {
    c.beginPath();
    c.moveTo(0, -9.5);
    c.quadraticCurveTo(3.8, -3, 3.4, 8);
    c.lineTo(-3.4, 8);
    c.quadraticCurveTo(-3.8, -3, 0, -9.5);
    c.fill();
  });
};

const pause: IconDraw = (c) => {
  round(c, -14, -17, 10, 34, 2.6);
  round(c, 4, -17, 10, 34, 2.6);
};
const lock: IconDraw = (c) => {
  ring(c, 0, -6, 9, 5.4, Math.PI, Math.PI * 2);
  round(c, -15, -6, 30, 26, 4);
  cut(c, () => { disc(c, 0, 4, 4); line(c, 3.8, 0, 5, 0, 12); });
};

export const RING_ICONS: Readonly<Record<string, IconDraw>> = { zoom, silent, fast, pano, pause, lock };
