// 戦闘の画面が描く値の 1 個の入れ物（v0.13.20）: 任務（ui/hud-view-mission）と殴り込み（ui/hud-view-raid）が毎フレーム書き、計器（ui/helm-face・boat-card・pad-faces）は中身だけを読む。
// 同じ計器を 2 つの場面で使うための境目。型と作り方だけ（Phaser 非依存・確保は作る時の 1 回）。
/** 見つかり方（右ほど危ない）: 狙う艦がもういない・見つかっていない・見えている敵が距離のそば・煙幕の中・見つかった・照らされている・照明弾・空から見えている */
export const STEALTH_CLEAR = 0;
export const STEALTH_SAFE = 1;
export const STEALTH_NEAR = 2;
export const STEALTH_SMOKE = 3;
export const STEALTH_SEEN = 4;
export const STEALTH_LIT = 5;
export const STEALTH_FLARE = 6;
export const STEALTH_AIR = 7;
type StealthState = number;
/** 見えている敵がこの倍の距離まで来たら「そば」 */
export const STEALTH_NEAR_RATIO = 1.3;
/** 見つかって撃たれる側の段か（赤い輪） */
export const stealthHot = (s: StealthState): boolean => s === STEALTH_SEEN || s === STEALTH_LIT || s === STEALTH_FLARE || s === STEALTH_AIR;

/** 曲がれの合図: なし・どちらへでも・左・右・その方位へ・用意（投下を待つ＝両側に、動かず薄く） */
export const TURN_NONE = 0;
export const TURN_ANY = 1;
export const TURN_LEFT = 2;
export const TURN_RIGHT = 3;
export const TURN_TO = 4;
export const TURN_READY = 5;

/** 時計の種類（左上）: 夜明けまで・夜明けの後・空襲（jp_03）・救助（us_07） */
export const CLOCK_DAWN = 0;
export const CLOCK_RAID = 1;
export const CLOCK_RESCUE = 2;

/** 揚陸（jp_04）: 無い・揚陸中・完了・沈んだ */
export const LAND_NONE = 0;
export const LAND_GOING = 1;
export const LAND_DONE = 2;
export const LAND_LOST = 3;

/** 空からの見え方（jp_02 だけ。ほかの任務は AIR_NONE）: 航跡が見える・動く船体が見える・止まっていて見えない・レーダーに映っている・追われている */
export const AIR_NONE = 0;
export const AIR_WAKE = 1;
export const AIR_HULL = 2;
export const AIR_HIDDEN = 3;
export const AIR_RADAR = 4;
export const AIR_SORTIE = 5;

/** 左上の札の右の列: なし・沈める相手（任務）・護衛（殴り込み） */
export const TALLY_NONE = 0;
export const TALLY_SHIPS = 1;
export const TALLY_ESCORTS = 2;

/** 次の波（jp_03）の段: この任務に無い・数えている・もう波は無い・決着 */
export const WAVE_OFF = 0;
export const WAVE_NEXT = 1;
export const WAVE_NONE = 2;
export const WAVE_DONE = 3;

/** 乗っている隊が今している事（殴り込みだけ）: 無し・人が舵を取っている・役（強襲・奇襲・陽動・側面・波状）・雷撃・離脱。札の語は ui/boat-card-tiles */
export const DOING_NONE = 0;
export const DOING_MANUAL = 1;
export const DOING_ASSAULT = 2;
export const DOING_STEALTH = 3;
export const DOING_DECOY = 4;
export const DOING_FLANK = 5;
export const DOING_WAVE = 6;
export const DOING_ATTACK = 7;
export const DOING_WITHDRAW = 8;

/** ［切替］の先: 隊の番号（0 始まり）・自動へ・無い */
export const SWITCH_AUTO = 100;
export const SWITCH_NONE = -1;

export interface HudView {
  // 舵輪
  headingDeg: number; speedKt: number; silentKt: number; cruiseKt: number; maxKt: number; band: number; silentOn: boolean;
  /** 今守る速さの上限 kt（暴風・浅瀬・機の目・機関。無ければ NaN）と、曲がれの合図 */
  limitKt: number; turn: number; turnDeg: number;
  /** その上限を超えている（浅瀬の中だけは 1 kt 手前から＝超えた瞬間に座礁するので、気づける間を置く）と、今まさに超えている上限 kt（無ければ NaN。艇首がもうそれた浅瀬の、覚えだけの上限は数えない） */
  over: boolean; overKt: number;
  /** 命じている速さ（0〜1。静音の間はいっぱい＝静音の上限）と、方針（自動）が舵を取っている（殴り込みの、まだ手を触れていない隊） */
  order01: number; autoHelm: boolean;
  /** 倒したまま乗り換えた＝一度離すまで舵が効かない（jp_03。まだ回る分の弧と針を出さず、つまみを薄く） */
  helmDead: boolean;
  /** 縁の輪の印の方位（度。出さなければ NaN）: 帰投・見えている敵・レーダー・機・照らす光 */
  homeDeg: number; enemyDeg: number; radarDeg: number; planeDeg: number; litDeg: number;
  // 見つかり方
  stealth: StealthState; detectM: number; rain: boolean; hold01: number;
  /** 一番近い艦との線が煙で遮られている（見つかったままの間も真＝札は赤い字のまま、印だけ雲に替わる） */
  smoked: boolean;
  /** 次の波まで秒と段（jp_03 だけ）・空からの見え方（jp_02 だけ） */
  waveS: number; waveState: number; air: number;
  // 左上の札
  clockKind: number; clockS: number; clockPast: boolean; clock01: number; clockHot: boolean;
  hp: number; hpMax: number; crew: number; fire: boolean; engine: boolean; fuel01: number; fuelNeed01: number; fuelWarn: boolean; hasFuel: boolean;
  /** 機関の熱 0〜1（NaN は無い）と、熱い段（1 過熱・2 限界・3 不調） */
  heat01: number; heatStage: number;
  /** 揚陸の段・割合 0〜1・残りの秒 */
  land: number; land01: number; landS: number;
  /** 不調の残りの秒（段 3 だけ） */
  limpS: number;
  /** 沈める相手: 種類・艦の数・沈めた数・輸送船（0 いない・1 いる・2 沈めた）・もう狙えない（退いた） */
  tally: number; tallyOf: number; tallySunk: number; tallyTransport: number; tallyGone: boolean;
  /** 隊の 3 隻の HP（jp_03 だけ。沈んだ艇は −1。隊の無い任務は hasSquadHp が偽） */
  hasSquadHp: boolean; readonly squadHp: Float64Array;
  // 右の盤
  tubes: number; aboard: number; torpOk: boolean;
  /** 魚雷の盤の金（今撃て）の濃さ 0〜1（ui/battle-hud が ui/pad-cues から写す）: 金の間はほかの琥珀の輪を沈める */
  gold01: number;
  gunOk: boolean; magLeft: number; magMax: number; reload01: number; reloadN: number; firing: boolean;
  smokeLeftS: number; smokeTotalS: number; smokeCoolS: number; smokeCoolTotalS: number;
  douse01: number; identifyOn: boolean; identifyLeftS: number; identifyTotalS: number; nextSquad: number;
  /** 帰る段（呼びかけが立った） */
  goHome: boolean;
  /** 自艇のそばに出ている命令の板の側: −1 上・1 下・0 無し（家への山形が板の裏を流れない） */
  plateV: number;
  /** 赤い命令の板が出ている（赤く叫ぶのは一度に 1 つ＝舵輪の赤い輪は細く引く） */
  plateRed: boolean;
  /** 「撃沈！」の印が出た回の通し番号（ui/battle-hud が印から写す。増えた時に札の艦影へ金の線を引く）。NaN なら待たずに引く */
  strikeBeat: number;
  // 殴り込みだけ（任務は 0・−1）
  /** 乗っている艇が替わった印（切替・交代で値が変わる。HP・乗員の減りを前の艇と比べない） */
  seat: number;
  /** 乗れる隊がもう無い（味方の艦がまだ戦っている夜）: 札の HP と速さは「—」、舵輪は艇首と輪を出さない、煙幕の盤は眠る */
  noBoat: boolean;
  /** 乗っている隊が今している事（DOING_*） */
  doing: number;
  squadBoats: number; squadMax: number; squadNo: number; flagHits: number; flagOf: number;
}

export function createHudView(): HudView {
  return {
    headingDeg: 0, speedKt: 0, silentKt: 18, cruiseKt: 30, maxKt: 39, band: 0, silentOn: false, limitKt: NaN, over: false, overKt: NaN, turn: TURN_NONE, turnDeg: 0, order01: 0, autoHelm: false, helmDead: false,
    homeDeg: NaN, enemyDeg: NaN, radarDeg: NaN, planeDeg: NaN, litDeg: NaN, stealth: STEALTH_SAFE, detectM: 0, rain: false, hold01: 0, smoked: false, waveS: NaN, waveState: WAVE_OFF, air: AIR_NONE,
    clockKind: CLOCK_DAWN, clockS: 0, clockPast: false, clock01: 0, clockHot: false, hp: 0, hpMax: 1, crew: 0, fire: false, engine: false, fuel01: 1, fuelNeed01: 0, fuelWarn: false, hasFuel: true,
    heat01: NaN, heatStage: 0, land: LAND_NONE, land01: 0, landS: 0, limpS: 0, tally: TALLY_NONE, tallyOf: 0, tallySunk: 0, tallyTransport: 0, tallyGone: false, hasSquadHp: false, squadHp: new Float64Array(3), tubes: 0, aboard: 0, torpOk: false, gold01: 0, gunOk: true, magLeft: 0, magMax: 0, reload01: NaN, reloadN: 0, firing: false,
    smokeLeftS: 0, smokeTotalS: 1, smokeCoolS: 0, smokeCoolTotalS: 1, douse01: 0, identifyOn: false, identifyLeftS: 0, identifyTotalS: 5, nextSquad: SWITCH_NONE,
    goHome: false, plateV: 0, plateRed: false, strikeBeat: NaN, seat: 0, noBoat: false, doing: DOING_NONE, squadBoats: 0, squadMax: 0, squadNo: -1, flagHits: 0, flagOf: 0,
  };
}

/** つまみの半径（0〜1）と速さ kt の対応（core/input-state の stickToCommand の逆。静音の間はいっぱい＝静音の上限） */
export function ktToRing01(kt: number, maxKt: number, deadZone: number): number {
  const v = Math.max(0, Math.min(1, kt / maxKt));
  return v <= 0 ? 0 : deadZone + (1 - deadZone) * v;
}

/** 押したまま: 一斉の本数の段（1 本目はすぐ・2 本目から長押しの秒）ごとの満ち方 0〜1 */
export function salvoStep01(holdS: number, i: number, holdStartS: number, countStepS: number): number {
  if (i <= 0) return 1;
  const from = i === 1 ? 0 : holdStartS + (i - 2) * countStepS;
  const len = i === 1 ? holdStartS : countStepS;
  return Math.max(0, Math.min(1, (holdS - from) / len));
}
