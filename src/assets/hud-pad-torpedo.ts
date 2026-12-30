// 魚雷の絵（v0.13.20。右下の盤の真ん中）: 頭を左上へ向けた 45°。長い真鍮の胴・弾頭の境・後ろへ絞る尾・十字の舵・二枚羽根の推進器。dark は金の面の上に置く暗い影絵（撃てる時）。
// 胴は x の負の側が頭。光は胴の右上の側（回す前の y の負の側）に筋で付ける。原点は胴の真ん中・1 単位＝論理 1 px。
import { turned, type Pen2D } from './hud-icons';

/** 胴の半径・頭の先・頭の丸みの終わり・絞りの始まり・尾の終わり */
const R = 9.6;
const NOSE = -43;
const HEAD = -29;
const TAPER = 14;
const TAIL = 33;

interface Ink { readonly body: readonly string[]; readonly fin: readonly string[]; readonly finTop: string; readonly prop: readonly string[]; readonly cut: string; readonly line: string }
/** 真鍮: 胴の筋（上の縁 → 光 → 地 → 陰 → 照り返し）・舵・推進器・溝 */
const BRASS: Ink = {
  body: ['#a8772c', '#fff3cf', '#efb756', '#9a6420', '#5e3a10', '#8a5a1e'], fin: ['#ffdf9a', '#a56f26'], finTop: '#6e4514', prop: ['#f2f6f8', '#7f919f'], cut: 'rgba(58,32,6,0.86)', line: 'rgba(255,240,200,0.55)',
};
const DARK: Ink = {
  body: ['#3a2708', '#5b3f12', '#2b1c06', '#1d1204', '#150d02', '#2b1c06'], fin: ['#38260a', '#1b1104'], finTop: '#5b3f12', prop: ['#3a2a0e', '#1b1104'], cut: 'rgba(240,180,84,0.95)', line: 'rgba(0,0,0,0)',
};
const STOPS = [0, 0.2, 0.44, 0.74, 0.92, 1] as const;

function across(c: Pen2D, r: number, colors: readonly string[], stops: readonly number[]): CanvasGradient {
  const g = c.createLinearGradient(0, -r, 0, r);
  stops.forEach((s, i) => g.addColorStop(s, colors[i]!));
  return g;
}
/** 胴の輪郭 */
function hull(c: Pen2D): void {
  c.beginPath();
  c.moveTo(NOSE, 0);
  c.bezierCurveTo(NOSE, -R * 0.62, HEAD - 6, -R, HEAD, -R);
  c.lineTo(TAPER, -R);
  c.bezierCurveTo(TAPER + 10, -R, TAIL - 7, -4.4, TAIL, -3);
  c.lineTo(TAIL, 3);
  c.bezierCurveTo(TAIL - 7, 4.4, TAPER + 10, R, TAPER, R);
  c.lineTo(HEAD, R);
  c.bezierCurveTo(HEAD - 6, R, NOSE, R * 0.62, NOSE, 0);
  c.closePath();
}

export function torpedoArt(c: Pen2D, dark: boolean): void {
  const ink = dark ? DARK : BRASS;
  const k = c.getTransform().a;
  turned(c, 45, () => {
    c.save();
    if (!dark) {
      c.shadowColor = 'rgba(0,3,10,0.85)';
      c.shadowBlur = 4 * k;
      c.shadowOffsetX = 0.6 * k;
      c.shadowOffsetY = 2.2 * k;
    }
    // 推進器（二枚羽根）と軸
    c.fillStyle = across(c, 11, ink.prop, [0, 1]);
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(TAIL + 5.4, s * 6.4, 3.2, 6.6, s * -0.3, 0, Math.PI * 2);
      c.fill();
    }
    // 横の舵（上下に出る 2 枚）
    c.fillStyle = across(c, 15, ink.fin, [0, 1]);
    c.beginPath();
    c.moveTo(TAPER + 4, -6);
    c.lineTo(TAIL - 8, -15.4);
    c.quadraticCurveTo(TAIL - 0.5, -16.6, TAIL + 0.6, -13);
    c.lineTo(TAIL + 0.6, 13);
    c.quadraticCurveTo(TAIL - 0.5, 16.6, TAIL - 8, 15.4);
    c.lineTo(TAPER + 4, 6);
    c.closePath();
    c.fill();
    c.fillStyle = across(c, R, ink.body, STOPS);
    hull(c);
    c.fill();
    c.restore();
    c.save();
    hull(c);
    c.clip();
    // 弾頭の境（太い溝と光る縁）と、胴の継ぎ目
    c.lineCap = 'butt';
    for (const [x, w] of [[-20, 2.8], [6, 1.8]] as const) {
      c.lineWidth = w;
      c.strokeStyle = ink.cut;
      c.beginPath();
      c.moveTo(x, -R);
      c.quadraticCurveTo(x - 2.6, 0, x, R);
      c.stroke();
      c.lineWidth = 1;
      c.strokeStyle = ink.line;
      c.beginPath();
      c.moveTo(x + w * 0.5 + 0.6, -R);
      c.quadraticCurveTo(x - 2.6 + w * 0.5 + 0.6, 0, x + w * 0.5 + 0.6, R);
      c.stroke();
    }
    c.restore();
    // 手前の舵（こちらへ立つ 1 枚＝細い三角）
    c.fillStyle = ink.finTop;
    c.beginPath();
    c.moveTo(TAPER + 2, 0);
    c.lineTo(TAIL + 1, -2.1);
    c.lineTo(TAIL + 1, 2.1);
    c.closePath();
    c.fill();
  });
}
