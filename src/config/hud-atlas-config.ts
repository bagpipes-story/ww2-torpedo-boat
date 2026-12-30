// HUD の 1 枚の絵（v0.13.20。assets/hud-atlas）の鍵・詰め方・数字の大きさ・焼いておく短い語。鍵は TEXTURE_KEYS に入れない（44 個の固定の表＝assets/view-art と同じ作法）。何も import しない。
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
export const NUM_CHARS = '0123456789:+-×/.%';
/** 単位（数字の後に付く小さい字）。大きさは中・小の 2 つ */
export const UNIT_WORDS: readonly string[] = ['m', 'kt', 's'];
/** 焼いておく短い語（日本語・英語）: 鍵 → [日本語, 英語, px, 太字, 幅の限り（円い盤の語だけ。越えれば横を縮める）]。出来事や任務の文は焼かない（Phaser の Text） */
export type HudWord = readonly [string, string, number, boolean, number?];
export const HUD_WORDS = {
  seen: ['発見された！', 'Seen!', 25, true],
  lit: ['照射中！', 'Searchlight!', 25, true],
  flare: ['照明弾！', 'Flare!', 25, true],
  fire: ['火災！', 'Fire!', 23, true],
  bTorp: ['魚雷', 'Torpedo', 20, true, 74],
  bGun: ['機銃', 'Gun', 19, true, 64],
  bSmoke: ['煙幕', 'Smoke', 18, true, 58],
  bDouse: ['消火', 'Douse', 18, true, 58],
  bLook: ['見張り', 'Lookout', 18, true, 58],
  bId: ['識別', 'ID', 18, true, 58],
  bSwitch: ['切替', 'Switch', 18, true, 58],
  bAuto: ['自動へ', 'To auto', 18, true, 58],
  bZoom: ['拡大', 'Zoom', 16, true, 40],
  bSilent: ['静音', 'Quiet', 16, true, 40],
  bFast: ['倍速', 'Fast', 16, true, 40],
  bPano: ['全景', 'Map', 16, true, 40],
  noShot: ['発射やめ', 'No shot', 24, true],
  shots: ['本', '', 22, true],
  flag: ['旗艦', 'Flagship', 17, true],
  squad: ['隊', 'Sq', 16, false],
} as const satisfies Readonly<Record<string, HudWord>>;
export type HudWordKey = keyof typeof HUD_WORDS;
