// HUD の 1 枚の絵（v0.13.20。assets/hud-atlas）の鍵・詰め方・数字の大きさ・焼いておく短い語。鍵は TEXTURE_KEYS に入れない（決まった数の固定の表＝assets/view-art と同じ作法）。何も import しない。
export const HUD_ATLAS_KEY = 'tex-hud-instruments';
export const HUD_ATLAS_W = 2048;
export const HUD_ATLAS_GAP = 3;
/** 数字の大きさ（論理 px）: 大（一斉の本数・命中まで）・中（時計・HP・燃料＝一時停止の升の数と同じ 32）・小（端の印・残りの秒）・細（目盛りの脇）・主役（左上の札の見つかる距離と速さ） */
export const NUM_XL = 0;
export const NUM_L = 1;
export const NUM_M = 2;
export const NUM_S = 3;
export const NUM_H = 4;
export const NUM_PX: readonly number[] = [46, 32, 21, 17, 38];
export const NUM_CHARS = '0123456789:+-×/%';
/** 焼いておく単位（数字の後に付く小さい字）: [数字の大きさ, 字] */
export const UNITS: readonly (readonly [number, string])[] = [[NUM_L, 'm'], [NUM_L, 'kt'], [NUM_L, 's'], [NUM_M, 'm']];
/** 焼いておく短い語の字: 鍵 → [px, 太字, 幅の限り（円い盤の語だけ。越えれば横を縮める）]。出来事や任務の文は焼かない（Phaser の Text） */
export type HudWordStyle = readonly [number, boolean, number?];
export const HUD_WORDS = {
  fire: [23, true],
  bTorp: [20, true, 74],
  bGun: [19, true, 64],
  bSmoke: [18, true, 58],
  bDouse: [18, true, 58],
  bLook: [18, true, 58],
  bId: [18, true, 58],
  bSwitch: [18, true, 58],
  bAuto: [18, true, 58],
  bZoom: [16, true, 40],
  bSilent: [16, true, 40],
  bFast: [16, true, 40],
  bPano: [16, true, 40],
  noShot: [24, true],
  shots: [22, true],
} as const satisfies Readonly<Record<string, HudWordStyle>>;
export type HudWordKey = keyof typeof HUD_WORDS;
/** 日本語（英語は i18n/en/hud-words。空の字は焼かない） */
export const HUD_WORDS_JA: Readonly<Record<HudWordKey, string>> = {
  fire: '火災！', bTorp: '魚雷', bGun: '機銃', bSmoke: '煙幕', bDouse: '消火', bLook: '見張り', bId: '識別', bSwitch: '切替', bAuto: '自動へ', bZoom: '拡大', bSilent: '静音',
  bFast: '倍速', bPano: '全景', noShot: '発射やめ', shots: '本',
};
