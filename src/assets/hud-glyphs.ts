// HUD の数字と短い語（v0.13.20）: メニューと同じ字（HUD_FONT の太字）を、暗い縁付きの白で 1 字ずつ焼く。色は掛ける＝縁は暗いまま。毎フレーム変わる数を Phaser の Text にしない（字の描き直しと送りが iPhone で重い）。
import { HUD_WORDS, NUM_CHARS, NUM_PX, UNIT_WORDS, type HudWord } from '../config/hud-atlas-config';
import { CARD_WORDS, CARD_WORDS_JA, CARD_WORD_STYLE, type CardWord } from '../config/hud-card-config';
import { CARD_WORDS_EN } from '../i18n/en/hud-card';
import { pick } from '../i18n/lang';
import type { HudPart } from './hud-atlas-build';
import type { Pen2D } from './hud-icons';

export const GLYPH_FONT = 'Menlo, Consolas, monospace';
/** 数字 1 字の送り（px に対する比。Menlo と代わりの等幅はどちらも約 0.602） */
export const NUM_ADVANCE = 0.602;
/** 数字の鍵 */
export const numKey = (size: number, ch: string): string => `n${size}${ch}`;
export const unitKey = (size: number, unit: string): string => `u${size}${unit}`;
export const wordKey = (k: string): string => `w-${k}`;
/** 左上の艇の札の語（config/hud-card-config の CARD_WORDS） */
export const cardKey = (k: CardWord): string => `c-${k}`;

/** maxW（論理 px）より広い語は横だけ縮める（円い盤の弦に収める。字の高さは同じ） */
function rim(c: Pen2D, text: string, px: number, bold: boolean, rimPx: number, maxW = Infinity): void {
  c.save();
  c.scale(Math.min(1, maxW / widthOf(text, px, bold)), 1);
  c.font = `${bold ? 'bold ' : ''}${px}px ${GLYPH_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = rimPx * 2;
  c.strokeStyle = 'rgba(3,8,17,0.9)';
  c.strokeText(text, 0, px * 0.04);
  c.fillStyle = '#fff';
  c.fillText(text, 0, px * 0.04);
  c.restore();
}

/** 字の幅（測るだけの canvas 1 枚） */
let ruler: Pen2D | null = null;
function widthOf(text: string, px: number, bold: boolean): number {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = `${bold ? 'bold ' : ''}${px}px ${GLYPH_FONT}`;
  return ruler.measureText(text).width;
}

export function hudGlyphs(en: boolean): HudPart[] {
  const out: HudPart[] = [];
  NUM_PX.forEach((px, size) => {
    for (const ch of NUM_CHARS) out.push({ name: numKey(size, ch), w: Math.ceil(px * 0.62) + 6, h: Math.ceil(px * 0.98) + 4, draw: (c) => rim(c, ch, px, true, size === 3 ? 2.2 : 2.6) });
    const up = Math.round(px * 0.66);
    for (const u of UNIT_WORDS) out.push({ name: unitKey(size, u), w: Math.ceil(widthOf(u, up, false)) + 7, h: up + 9, draw: (c) => rim(c, u, up, false, 2.2) });
  });
  for (const [key, w] of Object.entries(HUD_WORDS) as [string, HudWord][]) {
    const text = en ? w[1] : w[0];
    if (text === '') continue;
    out.push({ name: wordKey(key), w: Math.ceil(Math.min(w[4] ?? Infinity, widthOf(text, w[2], w[3]))) + 8, h: Math.ceil(w[2] * 1.3) + 5, draw: (c) => rim(c, text, w[2], w[3], w[4] === undefined ? 2.4 : 1.5, w[4]) }); // 盤の語（幅の限りのある語）はガラスの上に乗るので縁を細く
  }
  const card = pick(CARD_WORDS_JA, CARD_WORDS_EN);
  for (const key of Object.keys(CARD_WORDS) as CardWord[]) {
    const [px, bold] = CARD_WORD_STYLE[CARD_WORDS[key]];
    out.push({ name: cardKey(key), w: Math.ceil(widthOf(card[key], px, bold)) + 8, h: Math.ceil(px * 1.3) + 5, draw: (c) => rim(c, card[key], px, bold, px < 18 ? 2 : 2.4) });
  }
  return out;
}
