// Title（任務の選択画面）の置き場（v0.13.3）: 論理幅 W と任務の数 n から全部の四角を出す純粋な関数と、札の題の折り返し・初めに選ぶ任務の決め。Phaser・DOM なし（tests/title-layout）。
import {
  TITLE_ACTION_GAP, TITLE_ACTION_H, TITLE_ACTION_Y, TITLE_BAR_H, TITLE_CARD_GAP, TITLE_CARD_H, TITLE_CARD_Y, TITLE_CTA_W, TITLE_DOOR_W, TITLE_LANG_W, TITLE_M, TITLE_MUSIC_W, TITLE_NAV_Y, TITLE_SOUND_W, TITLE_TAB_GAP,
  TITLE_TAB_W, TITLE_TOP_GAP, TITLE_TOP_Y,
} from '../config/title-layout-config';

export interface TitleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TitleLayout {
  music: TitleRect;
  sound: TitleRect;
  lang: TitleRect;
  tabs: TitleRect[];
  /** ストアと殴り込み（右から詰める。片方だけなら右端） */
  doors: (count: number) => TitleRect[];
  /** 難易度・史実モード・見越し点マーカー */
  toggles: [TitleRect, TitleRect, TitleRect];
  cta: TitleRect;
  cards: TitleRect[];
}

export function titleLayout(W: number, n: number, tabs = 2): TitleLayout {
  const right = W - TITLE_M;
  const top = (x: number, w: number): TitleRect => ({ x, y: TITLE_TOP_Y, w, h: TITLE_BAR_H });
  const lang = top(right - TITLE_LANG_W, TITLE_LANG_W);
  const sound = top(lang.x - TITLE_TOP_GAP - TITLE_SOUND_W, TITLE_SOUND_W);
  const music = top(sound.x - TITLE_TOP_GAP - TITLE_MUSIC_W, TITLE_MUSIC_W);
  const cta: TitleRect = { x: right - TITLE_CTA_W, y: TITLE_ACTION_Y, w: TITLE_CTA_W, h: TITLE_ACTION_H };
  const tw = (cta.x - TITLE_M - 3 * TITLE_ACTION_GAP) / 3;
  const tog = (i: number): TitleRect => ({ x: TITLE_M + i * (tw + TITLE_ACTION_GAP), y: TITLE_ACTION_Y, w: tw, h: TITLE_ACTION_H });
  const cw = (W - 2 * TITLE_M - (n - 1) * TITLE_CARD_GAP) / Math.max(1, n);
  return {
    music,
    sound,
    lang,
    tabs: Array.from({ length: tabs }, (_, i) => ({ x: TITLE_M + i * (TITLE_TAB_W + TITLE_TAB_GAP), y: TITLE_NAV_Y, w: TITLE_TAB_W, h: TITLE_BAR_H })),
    doors: (count) => Array.from({ length: count }, (_, i) => ({ x: right - (count - i) * TITLE_DOOR_W - (count - 1 - i) * TITLE_TAB_GAP, y: TITLE_NAV_Y, w: TITLE_DOOR_W, h: TITLE_BAR_H })),
    toggles: [tog(0), tog(1), tog(2)],
    cta,
    cards: Array.from({ length: n }, (_, i) => ({ x: TITLE_M + i * (cw + TITLE_CARD_GAP), y: TITLE_CARD_Y, w: cw, h: TITLE_CARD_H })),
  };
}

/** 字の幅の見積もり（em。半角 0.602・全角 1） */
export function titleEm(text: string): number {
  let w = 0;
  for (const ch of text) w += ch.charCodeAt(0) < 0x2000 ? 0.602 : 1;
  return w;
}

/** 字の種類（日本語の割る所の良し悪しに使う） */
function kindOf(ch: string): 'kata' | 'hira' | 'kanji' | 'other' {
  if (/[\u30a1-\u30fa\u30fc]/.test(ch)) return 'kata';
  if (/[\u3041-\u3096]/.test(ch)) return 'hira';
  return /[\u4e00-\u9fff]/.test(ch) ? 'kanji' : 'other';
}

/** 日本語を i の前で割る悪さ（em）: 片仮名の語の途中・漢字の語の途中・行の頭の平仮名（助詞・送り仮名）は避ける */
function cutCost(title: string, i: number): number {
  const a = kindOf(title[i - 1]!);
  const b = kindOf(title[i]!);
  if (a === 'kata' && b === 'kata') return 20;
  return b === 'hira' ? 8 : a === b ? 6 : 0;
}

/**
 * 札の題を 1〜2 行に: 1 行に入ればそのまま。区切り（「・」か ': '）の後で割って両方入ればそこで。ほかは英語は語の間・日本語は語の切れ目
 * （片仮名と漢字の境・助詞の後）を選び、上下の長さを釣り合わせる。両方入る割り方が無ければ入る所まで上の行に詰める
 */
export function titleCardLines(title: string, px: number, maxW: number): string[] {
  const fits = (s: string): boolean => titleEm(s) * px <= maxW;
  if (fits(title)) return [title];
  const at = /\u30fb|: /.exec(title);
  if (at) {
    const k = at.index + at[0].length;
    const a = title.slice(0, k).trimEnd();
    const b = title.slice(k);
    if (b !== '' && fits(a) && fits(b)) return [a, b];
  }
  const en = title.includes(' ');
  let best = -1;
  let bestCost = Infinity;
  let last = 1;
  for (let c = 1; c < title.length; c++) {
    if (en && title[c] !== ' ') continue;
    const a = title.slice(0, c);
    const b = title.slice(c).trimStart();
    if (fits(a)) last = c;
    const cost = Math.abs(titleEm(a) - titleEm(b)) + (en ? 0 : cutCost(title, c));
    if (fits(a) && fits(b) && cost < bestCost) { best = c; bestCost = cost; }
  }
  const c = best >= 0 ? best : last;
  return [title.slice(0, c), title.slice(c).trimStart()];
}

/** 操作の一言を 1〜2 行に: 1 行に入ればそのまま。区切り（' ・ ' か ' · '）のうち、長い方の行が一番短くなる所で割る（語の途中では割らない） */
export function titleHintLines(text: string, px: number, maxW: number): string[] {
  if (titleEm(text) * px <= maxW) return [text];
  const sep = / [\u30fb\u00b7] /.exec(text)?.[0] ?? ' ';
  const parts = text.split(sep);
  let best: string[] = [text];
  let bestW = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const a = parts.slice(0, i).join(sep);
    const b = parts.slice(i).join(sep);
    const w = Math.max(titleEm(a), titleEm(b)) * px;
    if (w < bestW) { best = [a, b]; bestW = w; }
  }
  return best;
}

/** 前に選んでいた任務（achieved = その時に達成していたか） */
export interface TitlePick {
  id: string;
  achieved: boolean;
}

/**
 * 初めに選ぶ任務の番号: 前に選んでいた任務。その任務を出撃で新しく達成していたら次のまだの任務へ進む。覚えが無ければまだの一番早い任務、みな達成していれば先頭
 */
export function titleInitialIndex(ids: readonly string[], isAchieved: (id: string) => boolean, want: TitlePick | null): number {
  const next = titleNextIndex(ids, isAchieved);
  const i = want ? ids.indexOf(want.id) : -1;
  if (i < 0) return Math.max(0, next);
  if (want && !want.achieved && isAchieved(want.id)) {
    for (let k = 1; k < ids.length; k++) {
      const j = (i + k) % ids.length;
      if (!isAchieved(ids[j]!)) return j;
    }
  }
  return i;
}

/** まだ達成していない一番早い任務（無ければ -1）。札に「次」を付ける */
export function titleNextIndex(ids: readonly string[], isAchieved: (id: string) => boolean): number {
  return ids.findIndex((id) => !isAchieved(id));
}
