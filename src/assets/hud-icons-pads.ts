// HUD の絵の印 3（v0.13.20）: 右の盤の兵装と技能（機銃・煙幕・見張り・消火・識別・切替）。約束は assets/hud-icons と同じ（48 の升目・白と灰の面・光は後で付く）。
// 小さい画面で見分くための決め: 1 つの印に大きい塊は 2〜3 個・抜きの線は 2.2 より細くしない・光は左上から。魚雷だけは色のある絵（assets/hud-pad-parts）。
import { TONE, cut, disc, line, poly, ring, round, turned, type IconDraw, type Pen2D } from './hud-icons';

/** 1 丁の機銃（銃口が左。原点は機関部の前の端） */
function barrel(c: Pen2D): void {
  round(c, -27, -1.5, 14, 3, 1.4);
  round(c, -28.5, -2.7, 4.4, 5.4, 1.4);
  round(c, -17, -3.4, 18, 6.8, 2.4);
  round(c, 0, -5.2, 17, 10.4, 2);
  round(c, 15, -3.6, 7.5, 2.6, 1.3);
  round(c, 15, 1.2, 7.5, 2.6, 1.3);
  cut(c, () => { for (let i = 0; i < 3; i++) round(c, -14.4 + i * 5.1, -1.3, 3, 2.6, 1.3); });
}
/** 機銃: 左上を向いた連装（奥の 1 丁は暗く）と、銃座の柱 */
const gun: IconDraw = (c) => {
  c.fillStyle = TONE.low;
  poly(c, 0, 5, 9, 5, 13.5, 18, -4.5, 18);
  c.fillStyle = TONE.mid;
  round(c, -11, 17, 31, 5.4, 2.7);
  turned(c, 27, () => {
    c.fillStyle = TONE.low;
    c.save();
    c.translate(3.5, -8.6);
    barrel(c);
    c.restore();
    cut(c, () => { round(c, -30, -5.2, 32, 10.4, 3); round(c, -2, -7.4, 27, 14.8, 3); });
    c.fillStyle = TONE.hi;
    barrel(c);
  }, 2, 1);
};

/** 煙の玉（手前ほど明るい）。まわりを抜いて重なりを分ける */
function puff(c: Pen2D, x: number, y: number, r: number, tone: string): void {
  cut(c, () => disc(c, x, y, r + 1.9));
  c.fillStyle = tone;
  disc(c, x, y, r);
}
/** 煙幕: 海の上を右へふくらんでいく煙（左の端は艇の尾から出る細い所） */
export const smoke: IconDraw = (c) => {
  puff(c, 6, -10, 11.5, TONE.low);
  puff(c, -7.5, -5, 9.5, TONE.mid);
  puff(c, 15.5, -1.5, 8.6, TONE.mid);
  puff(c, 3.5, 2.5, 9.6, TONE.hi);
  puff(c, -16.5, 4.5, 6.2, TONE.hi);
  cut(c, () => round(c, -26, 9.6, 52, 20, 0));
  c.strokeStyle = TONE.hi;
  line(c, 3.6, -20.5, 14, 14, 14);
  c.strokeStyle = TONE.mid;
  line(c, 3.6, -11, 20.4, 20.5, 20.4);
};

/** 見張り: 正面の双眼鏡（大きい玉に光） */
const lookout: IconDraw = (c) => {
  for (const s of [-1, 1]) {
    c.fillStyle = s < 0 ? TONE.hi : TONE.mid;
    c.beginPath();
    c.moveTo(s * 5, -15);
    c.lineTo(s * 13.4, -15);
    c.bezierCurveTo(s * 15, -7, s * 21, -3, s * 22, 6);
    c.lineTo(s * 2.4, 6);
    c.closePath();
    c.fill();
    c.fillStyle = TONE.hi;
    round(c, s * 9.2 - 5.2, -20.5, 10.4, 5.4, 1.8);
  }
  c.fillStyle = TONE.low;
  round(c, -3.4, -7.5, 6.8, 10, 2);
  for (const s of [-1, 1]) {
    cut(c, () => disc(c, s * 12, 8.6, 12.6));
    c.fillStyle = c.strokeStyle = TONE.hi;
    ring(c, s * 12, 8.6, 9.3, 3.4);
    ring(c, s * 12, 8.6, 4.7, 2.6, Math.PI * 1.02, Math.PI * 1.55);
  }
};

/** 消火: 消火器と、左へ吹く泡 */
const douse: IconDraw = (c) => {
  c.fillStyle = TONE.hi;
  c.beginPath();
  c.moveTo(-5, 21.5);
  c.lineTo(-5, -1);
  c.quadraticCurveTo(-5, -8.5, 1.5, -9.5);
  c.lineTo(8.5, -9.5);
  c.quadraticCurveTo(15, -8.5, 15, -1);
  c.lineTo(15, 21.5);
  c.quadraticCurveTo(15, 22.8, 13.7, 22.8);
  c.lineTo(-3.7, 22.8);
  c.quadraticCurveTo(-5, 22.8, -5, 21.5);
  c.fill();
  cut(c, () => round(c, -5.4, 2.4, 20.8, 2.6, 0));
  cut(c, () => round(c, -5.4, 12.6, 20.8, 2.6, 0));
  round(c, 1.6, -15, 6.8, 7.4, 1.6);
  c.strokeStyle = TONE.hi;
  line(c, 3.6, 1, -16.6, 17, -21.4);
  c.strokeStyle = TONE.mid;
  line(c, 3.2, 6.5, -13.6, 17.4, -14.2);
  line(c, 3.4, 1.4, -13, -7.5, -13.4, -12.4, -10.6, -13.8, -5);
  c.fillStyle = TONE.hi;
  poly(c, -17, -5.6, -10.4, -5.6, -8.6, 2.6, -18.8, 2.6);
  for (const [x, y, r] of [[-17.6, 8.6, 2.7], [-10.8, 9.4, 2.7], [-21, 15.4, 2.7], [-13.8, 16.6, 2.7]] as const) disc(c, x, y, r);
};

/** 識別: 発光信号の灯（よろい戸の付いた胴・前の枠・左へ 3 本の光） */
const identify: IconDraw = (c) => {
  c.fillStyle = TONE.low;
  round(c, 6.6, 10, 5.4, 9, 1);
  c.fillStyle = TONE.mid;
  round(c, -2, 17.4, 22.6, 4.8, 2.2);
  c.beginPath();
  c.moveTo(-1.4, -14.4);
  c.lineTo(8, -13.4);
  c.quadraticCurveTo(20.6, -10.4, 20.6, 0);
  c.quadraticCurveTo(20.6, 10.4, 8, 13.4);
  c.lineTo(-1.4, 14.4);
  c.fill();
  cut(c, () => { for (const x of [4.4, 10.2]) round(c, x, -7.4, 2.4, 14.8, 1.2); });
  c.fillStyle = TONE.hi;
  round(c, -7.4, -17, 6, 34, 2.4);
  c.strokeStyle = TONE.hi;
  line(c, 3.8, -13, 0, -21.4, 0);
  line(c, 3.8, -13, -9.6, -20.8, -13.6);
  line(c, 3.8, -13, 9.6, -20.8, 13.6);
};

/** 切替: 回る 2 本の矢印（真ん中に次の隊の番号） */
const swap: IconDraw = (c) => {
  for (const s of [0, 180]) {
    turned(c, s, () => {
      ring(c, 0, 0, 18.4, 4, Math.PI * 1.06, Math.PI * 1.72);
      cut(c, () => turned(c, 46, () => round(c, -1.4, -9, 12, 18, 0), 12.4, -13.4));
      turned(c, 46, () => poly(c, -0.6, -8, 11, 0, -0.6, 8), 12.4, -13.4);
    });
  }
};

/** 自動へ: 切替の真ん中に置く艇（方針に任せる） */
const auto: IconDraw = (c) => {
  c.beginPath();
  c.moveTo(0, -20);
  c.bezierCurveTo(9.5, -9, 11, 2, 9.5, 19);
  c.lineTo(-9.5, 19);
  c.bezierCurveTo(-11, 2, -9.5, -9, 0, -20);
  c.fill();
  cut(c, () => round(c, -4.4, -2, 8.8, 11, 2));
};

export const SKILL_ICONS: Readonly<Record<string, IconDraw>> = { gun, smoke, lookout, douse, identify, swap, auto };
