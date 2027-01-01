// 左上の艇の札（v0.13.20。ui/boat-card*）の置き方と日本語の語。一時停止の画面の「今の状態」の升（config/pause-config の PAUSE_CELL）と同じ字の大きさ・同じ帯・同じ色＝止めても数が跳ばない。
// 上の段＝主役（見つかり方と速さ。大きい字）、下の段＝残り（時計・HP・燃料）、右の列＝その任務の相手（沈める艦影・護衛 n/N・機関の熱・揚陸）。何も import しない。
/** 札: 左上・幅・高さ。rowB は下の段の上端、colW は右の列の幅（ある任務だけ） */
export const CARD = { x: 20, y: 12, w: 330, h: 137, rowB: 77, colW: 88 } as const;
/** 上の段: 目の真ん中・字の左端・見つかり方と速さの境・速さの字の左端・題と数の真ん中の高さ・見失われる帯 */
export const HERO = { eyeX: 49, eyeY: 44, x: 81, split: 218, speedX: 232, capY: 26.5, numY: 56.5, barY: 72.2, barW: 126, barH: 3.6, rainX: 206 } as const;
/** 下の段の升: 字の左端 3 つ・題と数の真ん中の高さ・帯（上端・幅・高さ）・火災と機関の印（左端から）・失った乗員の右端（左端から）・帯の下の印の高さ（隊の艇） */
export const TILE = { x: [32, 142, 252], capY: 89.5, numY: 114, barY: 129.5, barW: 88, barH: 5, signX: 79, sign2X: 55, right: 92, underY: 141.6 } as const;
/** 右の列: 字の左端と真ん中・艦影の真ん中の高さ（数の時） */
export const SIDE = { x: 361, w: 68, cx: 394, topY: 46 } as const;
/** 史実・カスタムの小さい札（札の下の縁に付く） */
export const CARD_BADGE = { x: 32, h: 20 } as const;
/** ふだんの数の濃さ・変わってから明るい秒・見つかってから赤く塗る秒と引く秒 */
export const CARD_QUIET = 0.8;
export const CARD_BRIGHT_S = 2.5;
export const CARD_RED_S = 2.4;
export const CARD_RED_FADE_S = 0.6;
/** 見失われた時に赤い板が消えるまでの秒 */
export const CARD_RED_OFF_S = 0.15;
/** 艦影を並べる限り（多ければ艦影 1 つと n/N） */
export const CARD_TALLY_MAX = 4;

/** 焼いておく語の作り: 字の大きさ px・太字 */
export const CARD_WORD_STYLE = {
  cap: [16, false], state: [20.5, true], tag: [15, true], big: [24, true], knob: [19, true],
} as const satisfies Readonly<Record<string, readonly [number, boolean]>>;
type CardWordStyle = keyof typeof CARD_WORD_STYLE;
/** 語の鍵 → 作り（語そのものは下の CARD_WORDS_JA と i18n/en/hud-card の CARD_WORDS_EN） */
export const CARD_WORDS = {
  stop: 'state', silent: 'state', cruise: 'state', full: 'state', seen: 'state', lit: 'state', flare: 'state', hidden: 'state',
  range: 'cap', noShips: 'cap', wave: 'cap', waveNone: 'state', air: 'cap', airRadar: 'big',
  hp: 'cap', hpShort: 'cap', fuel: 'cap', fuelTight: 'tag', fuelSlow: 'tag', fuelOut: 'tag', dawn: 'cap', raid: 'cap', rescue: 'cap',
  heat: 'cap', heatWarn: 'big', heatFinal: 'big', limp: 'cap', land: 'cap', landDone: 'big', landLost: 'big', flagHp: 'cap', escorts: 'cap',
  doManual: 'cap', doAssault: 'cap', doStealth: 'cap', doDecoy: 'cap', doFlank: 'cap', doWave: 'cap', doAttack: 'cap', doLeave: 'cap',
  hist: 'tag', custom: 'tag', histCustom: 'tag', auto: 'knob',
} as const satisfies Readonly<Record<string, CardWordStyle>>;
export type CardWord = keyof typeof CARD_WORDS;
export const CARD_WORDS_JA: Readonly<Record<CardWord, string>> = {
  stop: '停止', silent: '静音', cruise: '巡航', full: '全速', seen: '発見された！', lit: '照射中！', flare: '照明弾！', hidden: '煙幕の中',
  range: '見つかる距離', noShips: '狙う艦なし', wave: '次の波', waveNone: '波なし', air: '空から見える', airRadar: 'レーダー',
  hp: '艇 HP', hpShort: 'HP', fuel: '燃料', fuelTight: '帰投ぎりぎり', fuelSlow: '減速で帰投', fuelOut: '燃料切れ', dawn: '夜明け', raid: '空襲', rescue: '救助',
  heat: '機関の熱', heatWarn: '過熱', heatFinal: '限界', limp: '不調', land: '揚陸', landDone: '完了', landLost: '沈没', flagHp: '旗艦', escorts: '護衛',
  doManual: '操縦中', doAssault: '強襲', doStealth: '奇襲', doDecoy: '陽動', doFlank: '側面', doWave: '波状', doAttack: '雷撃', doLeave: '離脱',
  hist: '史実', custom: 'カスタム', histCustom: '史実・カスタム', auto: '自動',
};
