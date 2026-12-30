// HUD の絵の印 3（v0.13.20）: 右の盤の兵装と技能（機銃・煙幕・見張り・消火・識別・切替）。約束は assets/hud-icons と同じ（48 の升目・白と灰の面・光は後で付く）。
// 小さい画面で見分くための決め: 1 つの印に大きい塊は 2〜3 個・抜きの線は 2.2 より細くしない・光は左上から。魚雷だけは色のある絵（assets/hud-pad-parts）。
import { TONE, cut, disc, line, poly, ring, round, turned, type IconDraw, type Pen2D } from './hud-icons';

/** 1 丁の機銃（銃口が左・軸が y）: 真っ直ぐな細い銃身・後ろ半分だけの短い放熱筒（縦の細い窓 4 つ）・四角い機関部・握り */
function barrel(c: Pen2D, y: number, tone: string): void {
  c.fillStyle = tone;
  round(c, -28, y - 1.9, 24, 3.8, 0.8);
  round(c, -13.6, y - 3.4, 17, 6.8, 1.2);
  round(c, 2.4, y - 5.2, 14.6, 10.4, 1.1);
  round(c, 16, y - 1.4, 4.4, 2.8, 0.6);
  round(c, 19, y - 4.4, 2.8, 8.8, 1.1);
  cut(c, () => { for (let i = 0; i < 4; i++) round(c, -11.2 + i * 3.6, y - 1.8, 1.8, 3.6, 0.7); });
}
/** 奥の 1 丁の色（手前の半分ほどに沈めて、形は 1 つに見せる） */
const GUN_BACK = '#77868f';
/** 機銃: 左上を向いた連装（奥の 1 丁は沈める）・小さい防盾・弾薬箱・細い柱 */
const gun: IconDraw = (c) => {
  c.fillStyle = TONE.low;
  round(c, 3.2, 6, 5.4, 12.6, 0.8);
  c.fillStyle = TONE.mid;
  round(c, -4.6, 17.6, 21, 4, 1.6);
  turned(c, 25, () => {
    cut(c, () => round(c, 1, 9, 13, 7, 0)); // 柱と弾薬箱の境
    barrel(c, -7.6, GUN_BACK);
    cut(c, () => round(c, -30, -2, 54, 13.6, 1)); // 手前の 1 丁との境
    c.fillStyle = TONE.low;
    round(c, -1.6, -3.4, 3.2, 16.4, 1); // 防盾（横から見た 1 枚。銃の奥）
    round(c, 4.6, 10.6, 9.6, 6.4, 1); // 弾薬箱
    cut(c, () => round(c, -30, 2, 30, 6, 0));
    barrel(c, 5, TONE.hi);
  }, 2.6, -3);
};

/** 煙の玉: 左上が明るく右下へ沈む。奥の玉との境は柔らかい影 */
function puff(c: Pen2D, x: number, y: number, r: number, tone: string): void {
  const k = c.getTransform().a;
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, tone);
  g.addColorStop(1, TONE.low);
  c.save();
  c.shadowColor = 'rgba(8,22,36,0.75)';
  c.shadowBlur = 2.6 * k;
  c.fillStyle = g;
  disc(c, x, y, r);
  c.restore();
}
/** 煙幕: 海の上を右へふくらんでいく煙（左の端は艇の尾から出る細い所） */
export const smoke: IconDraw = (c) => {
  for (const [x, y, r, tone] of [
    [8.5, -9.6, 11.6, TONE.mid], [-4.6, -7, 9.6, TONE.mid], [18, -0.6, 7.6, TONE.mid], [-13.6, 1, 8, TONE.hi], [9.4, 3.6, 9.6, TONE.hi], [-2, 5, 9, TONE.hi], [-20.4, 7.6, 4.6, TONE.hi], [19.4, 8.4, 4.6, TONE.hi],
  ] as const) puff(c, x, y, r, tone);
  cut(c, () => round(c, -28, 12.6, 56, 20, 0));
  c.strokeStyle = TONE.hi;
  line(c, 3.8, -20.6, 17.8, 8.6, 17.8);
  line(c, 3.8, 16.4, 17.8, 20.6, 17.8);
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
    ring(c, s * 12, 8.6, 9.2, 3.8);
    ring(c, s * 12, 8.6, 4.2, 2.8, Math.PI * 1.05, Math.PI * 1.5);
  }
};

/** 消火: 消火器（胴に 1 本の帯）と、左下へ吹く泡 */
const douse: IconDraw = (c) => {
  c.fillStyle = TONE.hi;
  c.beginPath();
  c.moveTo(-4, 21.5);
  c.lineTo(-4, -1.6);
  c.quadraticCurveTo(-4, -8.6, 2.6, -9.6);
  c.lineTo(9.4, -9.6);
  c.quadraticCurveTo(16, -8.6, 16, -1.6);
  c.lineTo(16, 21.5);
  c.quadraticCurveTo(16, 23, 14.5, 23);
  c.lineTo(-2.5, 23);
  c.quadraticCurveTo(-4, 23, -4, 21.5);
  c.fill();
  cut(c, () => round(c, -4.4, 3, 20.8, 7.4, 0));
  c.fillStyle = TONE.low;
  round(c, -4, 5, 20, 3.4, 0);
  c.fillStyle = TONE.hi;
  round(c, 2.6, -15, 6.8, 7.2, 1.4);
  c.strokeStyle = TONE.hi;
  line(c, 3.8, 1.6, -17, 17.4, -21.6);
  c.strokeStyle = TONE.mid;
  c.lineWidth = 3.8;
  c.beginPath();
  c.moveTo(3, -13);
  c.lineTo(-6, -13);
  c.quadraticCurveTo(-13.4, -13, -13.6, -5);
  c.stroke();
  c.fillStyle = TONE.hi;
  poly(c, -17.2, -5.4, -10, -5.4, -7.8, 3.6, -19.4, 3.6);
  for (const [x, y, r] of [[-13.8, 9.6, 2.9], [-20.4, 13.6, 2.9], [-12.6, 17.6, 2.9]] as const) disc(c, x, y, r);
};

/** 識別: 手持ちの発光信号灯を斜め前から（丸い前面によろい戸 5 枚・下の受け金・引き金の付いたピストルの握り・右へ 2 本の光） */
const identify: IconDraw = (c) => {
  const [x, y] = [-3.4, -8.4];
  c.fillStyle = TONE.low;
  disc(c, x - 4.6, y + 0.8, 13); // 胴の奥行き
  c.fillStyle = TONE.mid;
  poly(c, x - 3.4, 8, x + 5, 8, x + 2, 23, x - 7.4, 23); // 握り
  round(c, x + 3.4, 10.4, 5.4, 3, 1.4); // 引き金
  c.strokeStyle = TONE.mid;
  ring(c, x, y, 16.2, 3.4, Math.PI * 0.1, Math.PI * 0.9);
  cut(c, () => disc(c, x, y, 14));
  c.strokeStyle = TONE.hi;
  ring(c, x, y, 11.3, 3.6);
  c.save();
  c.beginPath();
  c.arc(x, y, 8.6, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = TONE.hi;
  for (let i = -2; i <= 2; i++) round(c, x - 9, y + i * 3.7 - 1.05, 18, 2.1, 0.3);
  c.restore();
  c.strokeStyle = TONE.hi;
  line(c, 3.8, 14.6, -13, 21.4, -16.8);
  line(c, 3.8, 16.2, -5.4, 23.4, -5.4);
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
