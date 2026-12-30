// HUD の 1 枚の絵（v0.13.20。assets/hud-atlas）の鍵・詰め方・数字の大きさ・焼いておく短い語。鍵は TEXTURE_KEYS に入れない（44 個の固定の表＝assets/view-art と同じ作法）。何も import しない。
export const HUD_ATLAS_KEY = 'tex-hud-instruments';
export const HUD_ATLAS_W = 2048;
export const HUD_ATLAS_GAP = 3;
/** 数字の大きさ（論理 px）: 大（一斉の本数・命中まで）・中（時計・HP・見つかる距離・速さ）・小（端の印・残りの秒）・細（目盛りの脇） */
export const NUM_XL = 0;
export const NUM_L = 1;
export const NUM_M = 2;
export const NUM_S = 3;
export const NUM_PX: readonly number[] = [46, 30, 21, 17];
export const NUM_CHARS = '0123456789:+-×/.%';
/** 単位（数字の後に付く小さい字）。大きさは中・小の 2 つ */
export const UNIT_WORDS: readonly string[] = ['m', 'kt', 's'];
/** 焼いておく短い語（日本語・英語）: 鍵 → [日本語, 英語, px, 太字, 幅の限り（円い盤の語だけ。越えれば横を縮める）]。出来事や任務の文は焼かない（Phaser の Text） */
export type HudWord = readonly [string, string, number, boolean, number?];
export const HUD_WORDS = {
  stop: ['停止', 'Stop', 24, true],
  silent: ['静音', 'Quiet', 24, true],
  cruise: ['巡航', 'Cruise', 24, true],
  full: ['全速', 'Full', 24, true],
  range: ['見つかる距離', 'Seen at', 16, false],
  speed: ['速力', 'Speed', 16, false],
  seen: ['発見された！', 'Seen!', 25, true],
  lit: ['照射中！', 'Searchlight!', 25, true],
  flare: ['照明弾！', 'Flare!', 25, true],
  hidden: ['煙幕の中', 'In smoke', 21, true],
  rain: ['雨', 'Rain', 16, false],
  wave: ['次の波', 'Next wave', 16, false],
  hp: ['艇 HP', 'Boat HP', 16, false],
  fuel: ['燃料', 'Fuel', 16, false],
  dawn: ['夜明け', 'Dawn', 16, false],
  raid: ['空襲', 'Raid', 16, false],
  rescue: ['救助', 'Rescue', 16, false],
  crew: ['乗員', 'Crew', 16, false],
  heat: ['機関', 'Engine', 16, false],
  land: ['揚陸', 'Unload', 16, false],
  landDone: ['完了', 'Done', 22, true],
  landLost: ['沈没', 'Lost', 22, true],
  flagHp: ['旗艦', 'Flagship', 16, false],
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
