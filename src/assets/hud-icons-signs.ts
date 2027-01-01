// HUD の絵の印 2（v0.13.20）: 見つかり方の目・艇の具合・時計・画面の端の印。描き方の約束は assets/hud-icons と同じ（48 の升目・白・左上からの光は後で付く）。
import { STROKE, cut, disc, line, poly, ring, round, turned, type IconDraw, type Pen2D } from './hud-icons';

/** 目の輪郭（上のまぶたの高さ up・下のまぶたの高さ down） */
function almond(c: Pen2D, up: number, down: number, w = 21): void {
  c.beginPath();
  c.moveTo(-w, 0);
  c.bezierCurveTo(-w * 0.5, -up * 1.32, w * 0.5, -up * 1.32, w, 0);
  c.bezierCurveTo(w * 0.5, down * 1.32, -w * 0.5, down * 1.32, -w, 0);
  c.closePath();
}

/** 閉じた目＝見つかっていない */
const eyeShut: IconDraw = (c) => {
  c.lineWidth = 3.8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-20, -5);
  c.quadraticCurveTo(0, 13, 20, -5);
  c.stroke();
  line(c, 3.2, -14.5, 2, -18.5, 8.5);
  line(c, 3.2, -5.5, 5.5, -7.5, 13);
  line(c, 3.2, 5.5, 5.5, 7.5, 13);
  line(c, 3.2, 14.5, 2, 18.5, 8.5);
};
/** 細く開いた目＝見つかる距離のすぐそば */
const eyeHalf: IconDraw = (c) => {
  c.lineWidth = 3.6;
  c.lineJoin = 'round';
  almond(c, 4, 13, 20);
  c.stroke();
  disc(c, 0, 2.4, 6.4);
  cut(c, () => { disc(c, 0, 2.4, 2.4); round(c, -12, -9, 24, 5.6, 0); });
  c.lineWidth = 4.4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-21, -1);
  c.quadraticCurveTo(0, -8, 21, -1);
  c.stroke();
};
/** 見開いた目＝見つかった */
const eyeOpen: IconDraw = (c) => {
  almond(c, 17.5, 16, 23);
  c.fill();
  cut(c, () => disc(c, 0, 0, 9.4));
  disc(c, 0, 0, 7);
  cut(c, () => disc(c, 0, 0, 3));
};
/** 探照灯に照らされている: 灯と光の筋 */
const beam: IconDraw = (c) => {
  poly(c, -21, -8, -12, -10, -12, 10, -21, 8);
  round(c, -11, -12, 5.4, 24, 2);
  line(c, 3, -16.5, 10, -16.5, 17);
  line(c, 3, -22, 17.5, -11, 17.5);
  c.save();
  c.globalAlpha = 0.95;
  poly(c, -3, -8.5, 22, -17.5, 22, -8.5, -3, -3.6);
  poly(c, -3, -2.4, 22, -4.8, 22, 4.8, -3, 2.4);
  poly(c, -3, 3.6, 22, 8.5, 22, 17.5, -3, 8.5);
  c.restore();
};
/** 照明弾: 落下傘と光の玉 */
const flare: IconDraw = (c) => {
  c.beginPath();
  c.arc(0, -7, 15, Math.PI, Math.PI * 2);
  c.quadraticCurveTo(11.5, -10, 7.5, -7);
  c.quadraticCurveTo(3.7, -10, 0, -7);
  c.quadraticCurveTo(-3.7, -10, -7.5, -7);
  c.quadraticCurveTo(-11.5, -10, -15, -7);
  c.fill();
  line(c, 1.8, -13, -6, 0, 7);
  line(c, 1.8, 13, -6, 0, 7);
  disc(c, 0, 11.5, 5);
  for (const a of [35, 90, 145]) turned(c, a, () => line(c, 2.6, 8.4, 0, 12, 0), 0, 11.5);
  for (const a of [180, 0]) turned(c, a, () => line(c, 2.6, 8.4, 0, 12, 0), 0, 11.5);
};
const flame: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(2, -21);
  c.bezierCurveTo(4, -12, 15, -7, 15, 6);
  c.bezierCurveTo(15, 15, 8, 21, 0, 21);
  c.bezierCurveTo(-8, 21, -15, 15, -15, 6);
  c.bezierCurveTo(-15, 0, -11.5, -4, -9.5, -8);
  c.bezierCurveTo(-8.5, -4, -7, -3, -5, -2);
  c.bezierCurveTo(-6, -10, -3, -16, 2, -21);
  c.fill();
  cut(c, () => {
    c.beginPath();
    c.moveTo(1, 2);
    c.bezierCurveTo(2, 7, 7, 8, 7, 13);
    c.bezierCurveTo(7, 17, 4, 19, 0.5, 19);
    c.bezierCurveTo(-4, 19, -6.5, 16, -6.5, 12.5);
    c.bezierCurveTo(-6.5, 8, -1, 7, 1, 2);
    c.fill();
  });
};
/** 機関の故障: 割れた歯車 */
const engine: IconDraw = (c) => {
  for (let i = 0; i < 8; i++) turned(c, i * 45 + 22.5, () => round(c, -3.8, -19, 7.6, 9, 1.6));
  disc(c, 0, 0, 13.6);
  cut(c, () => disc(c, 0, 0, 5.4));
  cut(c, () => line(c, 3, 1, -20, -3.5, -12, 2.5, -7, -1, 0));
};
/** 月（新しい月の形）と、水平線の上の日 */
const moon: IconDraw = (c) => {
  disc(c, -1, 0, 15);
  cut(c, () => disc(c, 7, -4.5, 12.6));
};
const sun: IconDraw = (c) => {
  c.beginPath();
  c.arc(0, 8, 9.6, Math.PI, Math.PI * 2);
  c.fill();
  line(c, 3, -20, 11.5, 20, 11.5);
  for (const a of [-160, -125, -90, -55, -20]) turned(c, a, () => line(c, 3, 14, 0, 19, 0), 0, 8);
};
/** 雨（見る線が暴風にかかる＝見つかる距離が縮んでいる）: 斜めの雨脚 */
const rain: IconDraw = (c) => {
  for (const [x, y, l] of [[-11, -14, 13], [3, -20, 16], [16, -12, 13], [-6, 5, 12], [10, 6, 12]] as const) line(c, 5, x, y, x - l * 0.38, y + l);
};
/** 帰投: 家 */
const home: IconDraw = (c) => {
  poly(c, 0, -17, 20, 1, 15, 3.4, 0, -10, -15, 3.4, -20, 1);
  c.beginPath();
  c.moveTo(0, -7);
  c.lineTo(13, 4.4);
  c.lineTo(13, 17);
  c.lineTo(4.4, 17);
  c.lineTo(4.4, 7);
  c.lineTo(-4.4, 7);
  c.lineTo(-4.4, 17);
  c.lineTo(-13, 17);
  c.lineTo(-13, 4.4);
  c.closePath();
  c.fill();
};
/** 上から見た艦（長い船体と砲塔）・小さい艇・機 */
const ship: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(0, -22);
  c.bezierCurveTo(5, -15, 6.4, -8, 6.4, 2);
  c.lineTo(5.6, 18);
  c.quadraticCurveTo(0, 23, -5.6, 18);
  c.lineTo(-6.4, 2);
  c.bezierCurveTo(-6.4, -8, -5, -15, 0, -22);
  c.fill();
  cut(c, () => { disc(c, 0, -10, 2.3); round(c, -2.2, -4.5, 4.4, 9, 1.2); disc(c, 0, 11.5, 2.3); });
};
const boat: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(0, -18);
  c.bezierCurveTo(6.5, -10, 8, -3, 8, 5);
  c.lineTo(7, 16);
  c.lineTo(-7, 16);
  c.lineTo(-8, 5);
  c.bezierCurveTo(-8, -3, -6.5, -10, 0, -18);
  c.fill();
  cut(c, () => round(c, -3.2, -3, 6.4, 9, 1.6));
};
/** 大発: 先の四角い上陸用の艇（前の板・開いた船倉・後ろの操舵の所） */
const barge: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(-9.8, -16.6);
  c.lineTo(9.8, -16.6);
  c.lineTo(9.8, 9.6);
  c.quadraticCurveTo(9.4, 17.4, 3.6, 18.4);
  c.lineTo(-3.6, 18.4);
  c.quadraticCurveTo(-9.4, 17.4, -9.8, 9.6);
  c.closePath();
  c.fill();
  cut(c, () => { round(c, -6.2, -12.4, 12.4, 8.6, 0.8); round(c, -6.2, -1.4, 12.4, 8.6, 0.8); });
};
const plane: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(0, -20);
  c.quadraticCurveTo(3.4, -18, 3.4, -10);
  c.lineTo(21, 0);
  c.lineTo(21, 5);
  c.lineTo(3.2, 1.6);
  c.lineTo(2.4, 13);
  c.lineTo(8, 17);
  c.lineTo(8, 20);
  c.lineTo(0, 18);
  c.lineTo(-8, 20);
  c.lineTo(-8, 17);
  c.lineTo(-2.4, 13);
  c.lineTo(-3.2, 1.6);
  c.lineTo(-21, 5);
  c.lineTo(-21, 0);
  c.lineTo(-3.4, -10);
  c.quadraticCurveTo(-3.4, -18, 0, -20);
  c.fill();
};
/** 沿岸砲・レーダー・生存者の浮き輪・旗艦の星・隠れ場所・中継の無線・燃料・岸 */
const battery: IconDraw = (c) => {
  turned(c, -24, () => { round(c, -4, -3.4, 26, 6.8, 2); round(c, 18, -4.6, 5, 9.2, 1.4); }, -2, -3);
  c.beginPath();
  c.arc(-4, 9, 12, Math.PI, Math.PI * 2);
  c.fill();
  round(c, -21, 9.5, 36, 6, 2);
};
const radar: IconDraw = (c) => {
  disc(c, -10, 12, 4.4);
  for (const r of [12, 20.5, 29]) ring(c, -10, 12, r, 3.2, -Math.PI * 0.47, -Math.PI * 0.03);
};
const buoy: IconDraw = (c) => {
  ring(c, 0, 0, 13, 8.4);
  cut(c, () => { for (const a of [45, 135, 225, 315]) turned(c, a, () => round(c, 7, -2, 12, 4, 0)); });
  for (const a of [45, 135, 225, 315]) turned(c, a, () => round(c, 9.4, -0.9, 7.4, 1.8, 0));
};
const star: IconDraw = (c) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 8.4 : 20;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r + 1.5);
  }
  c.closePath();
  c.fill();
};
const cave: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(-21, 16);
  c.lineTo(-17, -4);
  c.lineTo(-8, -15);
  c.lineTo(7, -16);
  c.lineTo(17, -5);
  c.lineTo(21, 16);
  c.lineTo(11, 16);
  c.arc(0, 9, 11, 0.4, Math.PI - 0.4, true);
  c.lineTo(-11, 16);
  c.closePath();
  c.fill();
};
const relay: IconDraw = (c) => {
  line(c, STROKE, 0, -6, -8, 19);
  line(c, STROKE, 0, -6, 8, 19);
  line(c, 2.6, -5, 10, 5, 10);
  disc(c, 0, -9, 4);
  for (const s of [0, Math.PI]) for (const r of [10, 17]) ring(c, 0, -9, r, 3, s - 0.62, s + 0.62);
};
const coast: IconDraw = (c) => {
  poly(c, -21, 6, -10, -10, -3, -2, 6, -15, 21, 6);
  for (const y of [12, 18]) line(c, 2.8, -18, y, -9, y - 2, 0, y, 9, y - 2, 18, y);
};
/** 曲がれ: 太い矢印（右へ。左は返して使う）・内へ＝落とせ・命中の散り */
const turn: IconDraw = (c) => {
  c.lineWidth = 7;
  c.lineCap = 'butt';
  c.beginPath();
  c.arc(-10, 14, 21, -Math.PI * 0.62, -Math.PI * 0.12);
  c.stroke();
  turned(c, 62, () => poly(c, -2, -12.5, 14, 0, -2, 12.5), 9.6, 5);
};

export const SIGN_ICONS: Readonly<Record<string, IconDraw>> = {
  eyeShut, eyeHalf, eyeOpen, beam, flare, flame, engine, moon, sun, home, ship, boat, barge, plane, battery, radar, buoy, star, cave, relay, coast, turn, rain,
};
