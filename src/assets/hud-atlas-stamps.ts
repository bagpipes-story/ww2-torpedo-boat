// 命中と撃沈の印・味方の沈没の印と、海の上の山形の絵（v0.13.20。HUD の 1 枚の絵に入る）: 大きい語・相手の名（艦影は assets/hud-silhouettes＝左上の札と同じ絵）。原点は枠の真ん中・1 単位＝論理 1 px。
// v0.13.20 IP1（ユーザーの感想 2026-12-31「命中と表示を出す仕組み自体は良いのですが、フォントが少し世界観と違う感じがします。」）: 斜めの太いゴシック・橙の面・「！」をやめ、直立の明朝（戦時の新聞の見出し・映画の題字）に。
//   敵の撃沈は古い金、味方の沈没は青（別の語・小さめ）。字は端末の書体だけ（外のフォントは使わない）。名は印のたびに Text を描き直さないよう、相手の種類ぶんを焼いておく。
import { isEn, pick } from '../i18n/lang';
import { STAMP_EN } from '../i18n/en/stamp';
import type { HudPart } from './hud-atlas-build';
import type { Pen2D } from './hud-icons';

export const STAMP_HIT_JA = '命中';
export const STAMP_SUNK_JA = '撃沈';
export const STAMP_KILL_JA = '撃破';
export const STAMP_LOST_JA = '沈没';
/** 名の頭: 敵と味方 */
export const STAMP_FOE_JA = '敵';
export const STAMP_OWN_JA = '味方';
/** 相手の名（core/hud-telemetry の TARGET_* の順。米PT は任務ごとに名が違うので出さない）と、味方の僚艇の名 */
export const STAMP_TARGET_JA: readonly string[] = ['駆逐艦', '輸送船', '戦艦', '重巡', '軽巡', '水上機母艦', '大発', '旗艦'];
export const STAMP_ESCORT_JA = '僚艇';
/** 大きい語の書体（iPhone に入っているヒラギノ明朝 W6。英語は同じ太さのセリフ） */
const FONT_JA = '"Hiragino Mincho ProN", "Hiragino Mincho Pro", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", serif';
const FONT_EN = 'Georgia, "Times New Roman", serif';
const NAME_FONT = 'Menlo, Consolas, monospace';
/** 名の頭（敵・味方）と名の枠を重ねる px（どちらも両脇が 6 px 空いている。英語は間に空白） */
export const nameIn = (): number => (isEn() ? -1 : 11);
/** 字の間（字の大きさの割合。題字らしく空ける） */
const TRACK_JA = 0.1;
const TRACK_EN = 0.06;

/** 字の幅（測るだけの canvas 1 枚） */
let ruler: Pen2D | null = null;
const wordFont = (px: number): string => `bold ${px}px ${isEn() ? FONT_EN : FONT_JA}`;
/** 1 字ずつの幅と、字の間を入れた全部の幅 */
function measure(text: string, px: number): { ws: number[]; wide: number } {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = wordFont(px);
  const ws = [...text].map((ch) => ruler!.measureText(ch).width);
  return { ws, wide: ws.reduce((a, b) => a + b, 0) + (isEn() ? TRACK_EN : TRACK_JA) * px * (ws.length - 1) };
}

/** 大きい語: 濃い縁の上に、上から下へ少し沈む面。画数の多い「撃」が潰れないよう縁は細く・面を髪の毛ほど太らせる */
function word(name: string, text: string, px: number, top: string, bottom: string): HudPart {
  const { ws, wide } = measure(text, px);
  const track = (isEn() ? TRACK_EN : TRACK_JA) * px;
  return {
    name, w: Math.ceil(wide + px * 0.3 + 18), h: Math.ceil(px * 1.36),
    draw: (c) => {
      c.save();
      c.font = wordFont(px);
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      const y = px * 0.03;
      const each = (f: (ch: string, x: number) => void): void => {
        let x = -wide / 2;
        [...text].forEach((ch, i) => {
          f(ch, x);
          x += ws[i]! + track;
        });
      };
      c.shadowColor = 'rgba(0,3,10,0.85)';
      c.shadowBlur = 8;
      c.shadowOffsetY = 2;
      c.strokeStyle = 'rgba(3,8,17,0.92)';
      c.lineWidth = px * 0.12;
      each((ch, x) => c.strokeText(ch, x, y));
      c.shadowColor = 'rgba(0,0,0,0)';
      const g = c.createLinearGradient(0, -px * 0.5, 0, px * 0.5);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      c.fillStyle = c.strokeStyle = g;
      c.lineWidth = px * 0.02;
      each((ch, x) => {
        c.fillText(ch, x, y);
        c.strokeText(ch, x, y);
      });
      c.restore();
    },
  };
}
function nameOf(name: string, text: string): HudPart {
  const px = 24;
  const font = `bold ${px}px ${NAME_FONT}`;
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = font;
  return {
    name, w: Math.ceil(ruler.measureText(text).width) + 12, h: 36,
    draw: (c) => {
      c.font = font;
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
    word('st-hit', pick(STAMP_HIT_JA, STAMP_EN.hit), 58, '#fff6dc', '#e6bd68'), word('st-sunk', pick(STAMP_SUNK_JA, STAMP_EN.sunk), 78, '#fff3d2', '#e6a94a'), word('st-kill', pick(STAMP_KILL_JA, STAMP_EN.kill), 42, '#fff6dc', '#e6bd68'),
    word('st-lost', pick(STAMP_LOST_JA, STAMP_EN.lost), 50, '#eaf4fd', '#86b4e2'),
    ...names.map((s, i) => nameOf(`st-name${i}`, s)), nameOf('st-escort', pick(STAMP_ESCORT_JA, STAMP_EN.escort)), nameOf('st-foe', pick(STAMP_FOE_JA, STAMP_EN.foe)), nameOf('st-own', pick(STAMP_OWN_JA, STAMP_EN.own)),
    { name: 'chev', w: 40, h: 34, draw: chev },
  ];
}
