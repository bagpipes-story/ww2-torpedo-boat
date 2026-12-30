// 命中と撃沈の印と、海の上の山形の絵（v0.13.20。HUD の 1 枚の絵に入る）: 斜めの太い金の字（命中＝明るい金・撃沈＝大きく、下へ赤みの橙）・相手の艦の横から見た影・名。原点は枠の真ん中・1 単位＝論理 1 px。
// 字は端末の太いゴシック（外のフォントは使わない）。名は印のたびに Text を描き直さないよう、相手の種類ぶん（8 つ）を焼いておく。
import { pick } from '../i18n/lang';
import { STAMP_EN } from '../i18n/en/stamp';
import type { HudPart } from './hud-atlas-build';
import type { Pen2D } from './hud-icons';

export const STAMP_HIT_JA = '命中！';
export const STAMP_SUNK_JA = '撃沈！';
export const STAMP_KILL_JA = '撃破！';
/** 相手の名（core/hud-telemetry の TARGET_* の順。米PT は任務ごとに名が違うので出さない） */
export const STAMP_TARGET_JA: readonly string[] = ['駆逐艦', '輸送船', '戦艦', '重巡', '軽巡', '水上機母艦', '大発', '旗艦'];
const FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", Menlo, Consolas, monospace';
const NAME_FONT = 'Menlo, Consolas, monospace';

const em = (s: string): number => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2000 ? 1 : 0.68), 0);

/** 斜めの太い字。hot は撃沈（大きく熱い色） */
function word(name: string, text: string, px: number, hot: boolean): HudPart {
  return {
    name, w: Math.ceil(em(text) * px * 1.04 + px * 0.5 + 18), h: Math.ceil(px * 1.42),
    draw: (c) => {
      c.save();
      c.transform(1, 0, -0.14, 1, 0, 0);
      c.font = `900 ${px}px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.shadowColor = 'rgba(0,3,10,0.64)';
      c.shadowBlur = 7;
      c.shadowOffsetY = 3;
      c.strokeStyle = '#1c0f02';
      c.lineWidth = px * 0.17;
      c.strokeText(text, 0, px * 0.03);
      c.shadowColor = 'rgba(0,0,0,0)';
      c.strokeStyle = hot ? '#fff1cf' : '#ffe9bd';
      c.lineWidth = px * 0.05; // 画数の多い「撃」がつぶれない太さ
      c.strokeText(text, 0, px * 0.03);
      const g = c.createLinearGradient(0, -px * 0.5, 0, px * 0.5);
      const stops = hot ? ([[0, '#fff0bd'], [0.42, '#ffc546'], [0.58, '#ff9d26'], [1, '#e2601a']] as const) : ([[0, '#fff8df'], [0.45, '#ffd667'], [1, '#eea233']] as const);
      for (const [t, v] of stops) g.addColorStop(t, v);
      c.fillStyle = g;
      c.fillText(text, 0, px * 0.03);
      c.restore();
    },
  };
}
function nameOf(i: number, text: string): HudPart {
  const px = 24;
  return {
    name: `st-name${i}`, w: Math.ceil(em(text) * px) + 12, h: 36,
    draw: (c) => {
      c.font = `bold ${px}px ${NAME_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 6;
      c.strokeStyle = 'rgba(3,8,17,0.9)';
      c.strokeText(text, 0, 1);
      c.fillStyle = '#fff';
      c.fillText(text, 0, 1);
    },
  };
}

/** 横から見た艦の影（甲板の線の下の船体と、上の物の多角形）。白＝色は掛ける */
type Poly = readonly number[];
const HULL: Poly = [-30, 3, 30, 0, 25, 11, -26, 11];
const DD: readonly Poly[] = [HULL, [3, 2, 3, -5, 7, -5, 8, -13, 10, -13, 11.6, -4, 14, 2], [-5, 3, -4.4, -6, 0, -6, 0, 2.6], [-14, 3, -13.4, -5, -9, -5, -9, 2.8], [17, 1.6, 17, -2, 24, -2.6, 24, 1.4], [-25, 3, -25, -1, -18, -1.2, -18, 3]];
const AP: readonly Poly[] = [HULL, [-26, 3, -26, -3, -10, -3, -10, 3], [-10, 3, -10, -7, 8, -7, 8, 2.4], [-4, -7, -3.2, -14, 2, -14, 2, -7], [13, 1.8, 13, -11, 15.4, -11, 15.4, 1.8], [-20, -2, -20, -12, -17.8, -12, -17.8, -2]];
const BB: readonly Poly[] = [HULL, [-5, 2.6, -4, -11, 0, -15, 4, -15, 6.6, -9, 9, 2.6], [-13, 2.8, -13, -8, -8, -8, -8, 2.6], [10, 2, 10, -4.4, 18, -4.4, 25, -6, 25, -4, 18, -0.8, 18, 1.8], [-15, 3, -15, -4, -22, -4, -28, -5.6, -28, -3.6, -22, -0.6, -22, 3]];
const BARGE: readonly Poly[] = [[-22, 0, 22, -2, 22, 5, 17, 10, -20, 10], [-18, 1, -18, -8, -8, -8, -8, 1]];
/** 艦の影の鍵（TARGET_* → 絵） */
export const SILHOUETTE: readonly string[] = ['sil-dd', 'sil-ap', 'sil-bb', 'sil-ca', 'sil-ca', 'sil-ap', 'sil-barge', 'sil-bb', 'sil-barge'];
function silhouette(name: string, polys: readonly Poly[]): HudPart {
  return {
    name, w: 70, h: 36,
    draw: (c: Pen2D) => {
      c.shadowColor = 'rgba(0,3,10,0.85)';
      c.shadowBlur = 3;
      c.fillStyle = '#fff';
      c.beginPath();
      for (const p of polys) {
        c.moveTo(p[0]!, p[1]!);
        for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
        c.closePath();
      }
      c.fill('nonzero');
    },
  };
}
const CA: readonly Poly[] = [HULL, [0, 2.6, 1, -8, 4, -12, 7, -12, 9.4, -5, 12, 2.4], [-9, 2.8, -8, -7, -4, -7, -4, 2.6], [14, 2, 14, -3.4, 21, -3.8, 27, -4.6, 27, -3, 21, -0.6, 21, 1.6], [-13, 3, -13, -3, -20, -3, -26, -4.2, -26, -2.6, -20, 0, -20, 3]];

/** 上へ向く山形（帰る段と「その方位へ」） */
function chev(c: Pen2D): void {
  c.shadowColor = 'rgba(0,3,10,0.9)';
  c.shadowBlur = 3;
  c.fillStyle = '#fff';
  c.beginPath();
  [[0, -10], [15, 5], [15, 12], [0, -1.5], [-15, 12], [-15, 5]].forEach(([x, y], i) => (i === 0 ? c.moveTo(x!, y!) : c.lineTo(x!, y!)));
  c.closePath();
  c.fill();
}

export function hudStampParts(): HudPart[] {
  const names: readonly string[] = pick(STAMP_TARGET_JA, STAMP_EN.target);
  return [
    word('st-hit', pick(STAMP_HIT_JA, STAMP_EN.hit), 62, false), word('st-sunk', pick(STAMP_SUNK_JA, STAMP_EN.sunk), 78, true), word('st-kill', pick(STAMP_KILL_JA, STAMP_EN.kill), 42, false),
    ...names.map((s, i) => nameOf(i, s)),
    { name: 'chev', w: 40, h: 34, draw: chev },
    silhouette('sil-dd', DD), silhouette('sil-ap', AP), silhouette('sil-bb', BB), silhouette('sil-ca', CA), silhouette('sil-barge', BARGE),
  ];
}
