// 命中と撃沈の印と、海の上の山形の絵（v0.13.20。HUD の 1 枚の絵に入る）: 斜めの太い金の字（命中＝明るい金・撃沈＝大きく、下へ赤みの橙）・相手の名（艦影は assets/hud-silhouettes＝左上の札と同じ絵）。原点は枠の真ん中・1 単位＝論理 1 px。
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

/** 全角の「！」は枠の両脇が空いていて、字から離れて見える: 前の字へこの em だけ寄せる */
const BANG_IN = 0.3;
/** 終わりが全角の感嘆符（U+FF01）か 0・1 */
const bang = (s: string): number => (s.charCodeAt(s.length - 1) === 0xff01 ? 1 : 0);

/** 斜めの太い字。hot は撃沈（大きく熱い色） */
function word(name: string, text: string, px: number, hot: boolean): HudPart {
  const main = text.slice(0, text.length - bang(text));
  return {
    name, w: Math.ceil((em(text) - bang(text) * BANG_IN) * px * 1.04 + px * 0.5 + 18), h: Math.ceil(px * 1.42),
    draw: (c) => {
      c.save();
      c.transform(1, 0, -0.14, 1, 0, 0);
      c.font = `900 ${px}px ${FONT}`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      const y = px * 0.03;
      const wide = c.measureText(main).width;
      const x = -(wide + bang(text) * (1 - BANG_IN) * px) / 2;
      /** 字と「！」を同じ仕方で（縁 → 面の順に両方。「！」の縁が前の字の面に乗らない） */
      const both = (f: (s: string, x: number) => void): void => {
        f(main, x);
        if (bang(text)) f(text.slice(main.length), x + wide - BANG_IN * px);
      };
      c.shadowColor = 'rgba(0,3,10,0.64)';
      c.shadowBlur = 7;
      c.shadowOffsetY = 3;
      c.strokeStyle = '#1c0f02';
      c.lineWidth = px * 0.17;
      both((s, at) => c.strokeText(s, at, y));
      c.shadowColor = 'rgba(0,0,0,0)';
      c.strokeStyle = hot ? '#fff1cf' : '#ffe9bd';
      c.lineWidth = px * 0.05; // 画数の多い「撃」がつぶれない太さ
      both((s, at) => c.strokeText(s, at, y));
      const g = c.createLinearGradient(0, -px * 0.5, 0, px * 0.5);
      const stops = hot ? ([[0, '#fff0bd'], [0.42, '#ffc546'], [0.58, '#ff9d26'], [1, '#e2601a']] as const) : ([[0, '#fff8df'], [0.45, '#ffd667'], [1, '#eea233']] as const);
      for (const [t, v] of stops) g.addColorStop(t, v);
      c.fillStyle = g;
      both((s, at) => c.fillText(s, at, y));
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
  ];
}
