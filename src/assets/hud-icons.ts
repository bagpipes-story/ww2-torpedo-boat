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

/** 面の明るさ 3 段（手前・中・奥）。小さくても塊が分かれて見える */
export const TONE = { hi: '#ffffff', mid: '#d3dad6', low: '#9aa9ad' } as const;

/** 拡大: 虫めがねに＋（丸の印は小さく出るので線を太く） */
const zoom: IconDraw = (c) => {
  ring(c, -4.5, -4.5, 14, 5.2);
  line(c, 8.6, 9.6, 9.6, 17.4, 17.4);
  line(c, 4.4, -11, -4.5, 2, -4.5);
  line(c, 4.4, -4.5, -11, -4.5, 2);
};

/** 静音: 三つ羽根のスクリューと、立たない波 */
const silent: IconDraw = (c) => {
  for (const a of [0, 120, 240]) {
    turned(c, a, () => {
      c.beginPath();
      c.moveTo(-1.5, -4);
      c.bezierCurveTo(-13, -8, -11, -21, 1.5, -20.5);
      c.bezierCurveTo(11, -19, 9, -9, 1.5, -4);
      c.closePath();
      c.fill();
    }, 0, -4);
  }
  cut(c, () => ring(c, 0, -4, 6.2, 2));
  disc(c, 0, -4, 4.4);
  c.lineWidth = 4.2;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-18, 19.5);
  c.quadraticCurveTo(-9, 14.5, 0, 19.5);
  c.quadraticCurveTo(9, 24.5, 18, 19.5);
  c.stroke();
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
  poly(c, -21, -13, -8, -18, -8, 13, -21, 18);
  poly(c, 8, -18, 21, -13, 21, 18, 8, 13);
  c.fillStyle = TONE.mid;
  poly(c, -6, -18, 6, -18, 6, 13, -6, 13);
  cut(c, () => {
    poly(c, 0, -9, 3.4, -1, 3, 5, -3, 5, -3.4, -1);
    for (const [x, y] of [[-14.5, 8], [14.5, -6]] as const) disc(c, x, y, 2.3);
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
