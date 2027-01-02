// 殴り込みモード（v0.10.0 S0・S0b で全体方針と面と魚雷への射撃）の型: 1 夜の設定（RaidSetup＝data から組んだ値。systems/raid-setup が作る）と世界の状態（RaidWorld。core/raid-world の createRaidWorld が 1 夜に 1 回だけ確保する）。
// 世界は Phaser 非依存で、模擬（core/raid-sim）も後の段の Phaser の世界も同じ stepRaidWorld を固定ステップごとに呼ぶ（jp_03 の core/evac-* と systems/world-evac の形）。
// 単位: 位置 m・針路 0＝北・時計回り・速さ m/s（game の秒）・時計は実秒（運動だけ dt＝実秒 × time_scale）。配列はみな上限の固定長（艇 12・味方の駆逐艦 2・艦は data の隻数）。
import type { BoatInput, BoatParams, BoatState, SeaBounds, SpeedStep } from './boat-motion';
import type { DamageParams, DamageState, GunneryParams, GunneryState, HitOutcome, ShellEvents } from './gunnery';
import type { MagazineLog, MagazinePlan } from './magazine-detonation';
import type { RaidAir, RaidAirSetup } from './raid-air';
import type { RaidRules } from './raid-data';
import type { RaidBlackCatRule } from './raid-refit';
import type { RaidCats } from './raid-blackcat';
import type { RaidRocketFx, RaidRockets } from './raid-rockets';
import type { RaidTierFittings } from './raid-fittings';
import type { RaidSecondBattery } from './raid-second-battery';
import type { TorpedoDefenseParams, TorpedoDefenseState } from './torpedo-defense';
import type { SeededRng } from './rng';
import type { ShipAiParams, ShipAiState } from './ship-ai';
import type { SmokeParams, SmokeState } from './smoke';
import type { TorpedoParams, TorpedoReliability, TorpedoState } from './torpedo';
import type { Circle } from './torpedo-solver';
import type { VisibilityParams } from './visibility';

/** 乱数の系列（出撃の seed に足す。core/night の注の続き: +51〜+58 は殴り込みだけ。魚雷への射撃は core/torpedo-defense の +59） */
export const RAID_SEED_NIGHT = 51;
export const RAID_SEED_LOOKOUT = 52;
export const RAID_SEED_ENEMY_GUN = 53;
export const RAID_SEED_BOAT_HIT = 54;
export const RAID_SEED_TORPEDO = 55;
export const RAID_SEED_POLICY = 56;
export const RAID_SEED_ALLY_GUN = 57;
export const RAID_SEED_MAGAZINE = 58;
/** v0.10.1 IP2: 味方の駆逐艦がいる夜の艦の砲の組（priority・main）の散布（core/raid-enemy-guns）と、護衛の雷撃の狙いのずれと信頼性（core/raid-enemy-torpedoes） */
export const RAID_SEED_SHIP_GUN = 60;
export const RAID_SEED_ENEMY_TORPEDO = 61;
/** v0.10.4 S2: 夜の水上機（水上機のいる面だけ引く＝core/raid-air）の爆弾の狙いの散布（凍結の aimBomb が 1 回 2 回）と艇の被害（火災・機関）・AI の隊の回避（爆撃進路ごとに 1 回） */
export const RAID_SEED_AIR = 62;
export const RAID_SEED_AIR_DODGE = 63;
/** v0.10.4 S2b: 乗っている隊の機銃で水上機を撃つ（撃った 1 発に 1 回。core/raid-air の stepAa） */
export const RAID_SEED_AIR_AA = 64;
/** v0.13.1 S2（ユーザーの決め U-A20）: ブラックキャットの航過の的（水上機母艦のいる夜だけ引く＝core/raid-blackcat） */
export const RAID_SEED_BLACK_CAT = 65;
/** v0.13.9: 重巡の VT 信管（core/raid-ship-aa）と、戦艦の両用砲の別の組の散布（core/raid-second-battery）。買った夜だけ引く */
export const RAID_SEED_ALLY_AA = 66;
export const RAID_SEED_ALLY_BATTERY = 67;

/** 隊の段 */
export const RAID_PH_APPROACH = 0;
export const RAID_PH_RUN_IN = 1;
export const RAID_PH_ORBIT = 2;
export const RAID_PH_ATTACK = 3;
export const RAID_PH_WITHDRAW = 4;
export const RAID_PH_GONE = 5; // 終わり: 海域を出た（離脱）
export const RAID_PH_LOST = 6;

/** 夜の結末 */
export const RAID_END_NONE = 0;
export const RAID_END_WIN = 1;
export const RAID_END_DAWN = 2;
export const RAID_END_SPENT = 3; // 撃てる魚雷が無くなった（隊はみな沈むか離脱・走る魚雷なし）
export const RAID_END_WIPED = 4; // 隊がみな沈んだ

/** 艦 1 種の値（systems/destroyer-setup の DestroyerSetup から。hullHp は味方の駆逐艦の砲への耐久＝enemies.json の hull_hp） */
export interface RaidShipKit {
  readonly enemyId: string;
  readonly lengthM: number;
  readonly beamM: number;
  readonly hullCircles: number;
  readonly hitsToSink: number;
  readonly hitScale: number;
  readonly boundsMarginM: number;
  readonly ai: ShipAiParams;
  readonly gunnery: GunneryParams;
  readonly passRadius2: number;
  readonly baseDetectM: number;
  readonly hullHp: number;
  readonly magazine: MagazinePlan | null;
  /** v0.10.4 S0: 艦種の番号（core/raid-events の RAID_SHIP_CLASS_IDS。護衛の知らせ「護衛の戦艦に命中」の名詞だけが読む） */
  readonly classCode: number;
  /**
   * v0.10.1 IP2（味方の駆逐艦がいる夜だけ使う）: 砲の組。light＝今の目標（照らした艇か艦）を撃つ砲・priority＝見えている味方の駆逐艦を先に撃つ砲（data の enemy.ship_fire.priority_gun_ids。
   * 無ければ null）・main＝記録の ship_guns（主砲。味方の駆逐艦だけを撃つ。無ければ null）。味方の駆逐艦のいない夜は gunnery（記録の全部の砲）のまま
   */
  readonly lightGunnery: GunneryParams;
  readonly priorityGunnery: GunneryParams | null;
  readonly mainGunnery: GunneryParams | null;
  /** v0.10.1 IP2: 雷撃の本数（護衛の駆逐艦は data の enemy.torpedo_attack.torpedoes・味方の駆逐艦は allies.torpedoes・ほかは 0）と発射管の位置（船体の中心から艦首へ m。当たりの船体の長さで） */
  readonly torpedoTubes: number;
  readonly tubeOffsetsM: readonly number[];
}

/** 今夜の出撃（編成）: 隊の数・艦隊の全体方針（RAID_DOCTRINE_*。夜の間に raidSetDoctrine で替えられる）・味方の駆逐艦の数 */
export interface RaidForce {
  readonly squads: number;
  readonly doctrine: number;
  readonly destroyers: number;
  /**
   * v0.13.1 S1: 味方の艦ごとのドックの番号（1 から。並びは艦の順＝出発点は今までどおり艦の順の data の start_x_m）。無ければ 1, 2, …（今までの夜と 1 ビットも同じ）。
   * 世界は知らせの番号に使うだけ（ユーザーの要望「4隻を1隻ずつスロットで管理」）
   */
  readonly docks?: readonly number[];
  /**
   * v0.13.1 S2: 味方の艦ごとの段（core/raid-refit の RAID_TIER_*。並びは艦の順＝docks と同じ）。無ければみな駆逐艦（今までの夜と 1 ビットも同じ）。
   * ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」
   */
  readonly tiers?: readonly number[];
}

/** 面の敵（data/raid.json の stages か、6 面からの伸び。systems/raid-setup が記録から組む）: 0 番が旗艦・その後ろが護衛 */
export interface RaidStageSetup {
  readonly n: number;
  /** 夜明けまでの実秒 */
  readonly durationS: number;
  readonly kits: readonly RaidShipKit[];
  /** 護衛の位置（kits と同じ並び。旗艦は 0・0） */
  readonly stationBearingDeg: readonly number[];
  readonly stationRangeM: readonly number[];
  /** 艦隊の速さ m/s（旗艦の巡航。護衛は位置へ戻る時だけ速い）と之字運動・見張りの倍率・目標を持つ艦の見張りの倍率 */
  readonly fleetSpeedMps: number;
  readonly zigzagDeg: number;
  readonly zigzagS: number;
  readonly detectionMultiplier: number;
  readonly engagedLookoutFactor: number;
  /** レーダーの見張り艦（艦の番号と射程 m）。無ければ -1 */
  readonly radarShip: number;
  readonly radarRangeM: number;
  /** 魚雷への射撃（面の倍率を掛けた値）と、艦ごとの同時に撃てる口の数 */
  readonly defense: TorpedoDefenseParams;
  readonly engagements: readonly number[];
  /** v0.10.3 IP3: 味方の駆逐艦の砲が撃つ艦（kits と同じ並び。data の allies.gun_target_ids の艦だけ真・旗艦はいつも偽＝core/raid-ally） */
  readonly allyGunTargets: readonly boolean[];
  /**
   * v0.13.1 S2（ユーザーの決め U-A19「口径で広がる・戦艦は旗艦にも」）: 艦ごとに、撃ってよい味方の段のビット（1 << 段。駆逐艦のビットは allyGunTargets と同じ・
   * 軽巡から上は raid.json の allies.refits の gun_target_classes の艦種の艦＝旗艦も艦種で決まる）
   */
  readonly allyTargetMask: readonly number[];
  /** v0.13.1 S2: 旗艦への砲の被害のうち魚雷 1 本ぶん（旗艦の記録の hull_hp ÷ torpedo_hits_to_sink × allies.refits.flagship_gun_factor） */
  readonly flagGunPerTorpedo: number;
}

/** v0.13.1 S2: 味方の艦の段ごとの値（段の番号で引く。駆逐艦の段は allies の今の値＝1 ビットも同じ夜） */
export interface RaidAllyTier {
  readonly holdRangeM: number;
  readonly gunRangeM: number;
  readonly sightM: number;
  readonly detectFactor: number;
  readonly shellPool: number;
  /** 魚雷の本数（駆逐艦の段は allies.torpedoes・軽巡と重巡は allies.refits の torpedoes〔v0.13.1 IP1〕・戦艦と水上機母艦は 0） */
  readonly torpedoes: number;
  /** 護衛の九三式で沈む本数 */
  readonly torpedoHitsToSink: number;
  /** 撃たずに友軍の後ろに着いていく（水上機母艦＝ユーザーの決め U-A20・v0.13.1 IP5＝core/raid-tender。友軍艦が尽きれば輪・砲の距離・見る距離のこの段の値で撃ちに行く） */
  readonly stayBack: boolean;
  /** 走る速さ（記録の最大速力の倍。水上機母艦だけ 1 未満） */
  readonly speedFactor: number;
  /** 縁を避ける余白 m（0＝避けない＝駆逐艦の段。v0.13.1 IP1） */
  readonly edgeMarginM: number;
  /** 魚雷を撃つ距離 m（駆逐艦の段は allies.torpedo_range_m＝照らされていれば lit_torpedo_range_m・軽巡と重巡は allies.refits の torpedo_range_m。v0.13.1 IP1） */
  readonly torpedoRangeM: number;
  /** ブラックキャットの数（水上機母艦の段だけ。ほかは 0） */
  readonly blackCats: number;
  /** 敵が目標を選ぶ時にこの段の艦を何倍の距離として比べるか（1 未満は選ばれやすい＝砲火を引きつける。駆逐艦の段は 1） */
  readonly targetBias: number;
  /** v0.13.9: 追加装備の値・傷みの速さと砲の時計の倍率（応急電源を込めた 3 段）・両用砲の別の組（無ければ null）と、その散布の写し
   * （core/raid-second-battery の raidBatteryLit の番号＝そのまま・観測・星弾・星弾と観測。主砲と同じだけ締まる＝「照らされた艦を撃つ友軍艦はみな」。組が無ければ空） */
  readonly fit: RaidTierFittings;
  readonly damageSpeed: readonly number[];
  readonly damageGunRate: readonly number[];
  readonly battery: GunneryParams | null;
  readonly batteryLit: readonly GunneryParams[];
}

/** 1 夜の設定（data と面から。夜ごとに変わるのは seed と編成だけ） */
export interface RaidSetup {
  readonly rules: RaidRules;
  readonly bounds: SeaBounds;
  readonly timeScale: number;
  readonly stepS: number;
  readonly boat: BoatParams;
  readonly boatHalfLengthM: number;
  readonly boatHalfBeamM: number;
  readonly boatMarginM: number;
  readonly damage: DamageParams;
  readonly smoke: SmokeParams;
  readonly torpedoCount: number;
  readonly torpedo: TorpedoParams;
  readonly reliability: TorpedoReliability;
  readonly erraticBiasDeg: number;
  /** 雷跡が見える魚雷か（torpedoes.json の wake_visible。艇の魚雷・味方の駆逐艦の魚雷） */
  readonly torpedoWakeVisible: boolean;
  readonly allyTorpedoWakeVisible: boolean;
  readonly salvoIntervalS: number;
  readonly salvoSpacingDeg: number;
  readonly launchOffsetM: number;
  readonly vis: VisibilityParams;
  readonly stage: RaidStageSetup;
  /** 味方の駆逐艦（us_destroyer の記録）と、その魚雷 */
  readonly ally: RaidShipKit;
  /** v0.13.1 S2: 段ごとの味方の艦の記録の値（段の番号で引く。0 は ally と同じ物）と段の値・ブラックキャットの散布の写し（観測の倍率を掛けた砲） */
  readonly allyKits: readonly RaidShipKit[];
  readonly allyTiers: readonly RaidAllyTier[];
  readonly allySpotted: readonly GunneryParams[];
  /** v0.13.9: 星弾に照らされた艦へ撃つ砲の写し（段ごと。星弾を買っていなければ記録の砲・観測の写しと同じ物） */
  readonly allyStarred: readonly GunneryParams[];
  readonly allyStarredSpotted: readonly GunneryParams[];
  readonly blackCat: RaidBlackCatRule;
  readonly allyTorpedo: TorpedoParams;
  readonly allyReliability: TorpedoReliability;
  readonly allyErraticBiasDeg: number;
  /** v0.10.1 IP2: 護衛の雷撃の魚雷（data の enemy.torpedo_attack.torpedo_id＝九三式） */
  readonly enemyTorpedo: TorpedoParams;
  readonly enemyReliability: TorpedoReliability;
  readonly enemyErraticBiasDeg: number;
  /** v0.10.4 S2（ユーザーの決め U-A12）: 夜の水上機（面の floatplanes。無い面は null＝今の世界のまま） */
  readonly air: RaidAirSetup | null;
}

/** 艇 1 隻（隊 squad の slot 番目。unit 番号は squad × 隊の隻数 + slot） */
export interface RaidBoat {
  readonly unit: number;
  readonly squad: number;
  readonly slot: number;
  readonly state: BoatState;
  readonly damage: DamageState;
  band: SpeedStep;
  afloat: boolean;
  /** 海域を出た（離脱。沈んではいない） */
  gone: boolean;
  torpedoesLeft: number;
  /** 斉射の残りの本数・次の 1 本までの実秒・斉射の中心の針路・狙いのずれ（度。隊が撃つ段に入る時に引く） */
  salvoLeft: number;
  salvoCount: number;
  salvoTimerS: number;
  salvoHeadingDeg: number;
  aimErrDeg: number;
  /** 機銃の閃光の残り実秒（陽動） */
  flashLeftS: number;
  /** 火災が点いてからの実秒（ai_extinguish_s で消す） */
  fireForS: number;
  /** このステップに敵の光の中にいる */
  lit: boolean;
  sunkAtS: number;
}

/** 隊 */
export interface RaidSquad {
  readonly index: number;
  readonly boats: readonly RaidBoat[];
  readonly smoke: SmokeState;
  /** 今の役（RAID_ROLE_*。艦隊の全体方針が割り振る＝core/raid-doctrine。寄り始めた隊は方針が替わっても役を替えない） */
  role: number;
  /** 人が操縦している（true の間は方針が隊長艇を動かさず manualInput を読む。降りれば方針に戻る。S0 の模擬は立てない） */
  manual: boolean;
  readonly manualInput: BoatInput;
  phase: number;
  /** 隊長艇の slot（浮いていて海域の中の最小。無ければ -1） */
  leader: number;
  /** 着く側（旗艦から見た正横の点の方位・度。NaN は未定。奇襲は core/raid-station が選び、側面の役は core/raid-doctrine が割り振る）と、奇襲の側を替える前の
   *  「探照灯が今の側へ向いている」続きの実秒（v0.10.1 IP1）・円を回る向き（+1＝方位が増える・−1＝減る・0＝未定。真反対の点で揺れないよう保つ） */
  sideDeg: number;
  sideTimerS: number;
  circleSign: number;
  /** v0.10.3 IP2: 筋のずれ（側の点からの度。core/raid-station の raidLaneDeg が書く。NaN は未定）。寄り始めた隊はこの値のまま同じ側の筋に数える＝残りの隊の筋が詰め直されない */
  laneDeg: number;
  /** 奇襲の円の上の着く点に着いている（ほかの奇襲の隊を待つ） */
  ready: boolean;
  /**
   * v0.10.3 IP3: 待ち伏せ（着いた点より前で止まって旗艦へ艇首を向ける）を最後にした世界の秒（NaN は待っていない）。doctrines.stealth.hold_regrip_s の内なら、旗艦の今の艦首から
   * hold_keep_deg の内にいる間は待ち続ける（core/raid-station。hold_ahead_m で離すと、艦隊と並んで走るために艇首を 150° 返した＝謎の U ターン）
   */
  holdAtS: number;
  /** 奇襲が破れた（寄る途中で照らされた） */
  blown: boolean;
  /** 陽動を終えて強襲に変わった（方針はもう陽動に戻さない） */
  decoyDone: boolean;
  /** 側面の役: 割り当てられた正横の印（割り振った時の旗艦の哨戒の針路から ±1 × 90°。左右の数を数える。着く点は sideDeg）と、寄ってよい合図が出たか */
  flankSign: number;
  released: boolean;
  /** v0.13.13: 波状攻撃の波の番号（0 が前の波・-1 は未定。core/raid-waves が割り振る。released は波の合図も兼ねる・sideDeg は寄る方位） */
  wave: number;
  /** 寄っている間に見つかっている続きの実秒（自動が方針を替える判断） */
  detectedForS: number;
  /** 煙の玉が残っている（煙幕の遮りの走査を飛ばす旗） */
  smokeLive: boolean;
  /** 陽動の振りの向き（±1）と時計・輪を回る向き（±1） */
  zigSign: number;
  zigTimerS: number;
  orbitSign: number;
  /** 撃つ段の残りの実秒 */
  attackLeftS: number;
  /** このステップにどれかの艦が隊の艇を見つけている・照らしている */
  detected: boolean;
  lit: boolean;
  /** 記録: 撃った本数・命中・撃ち始めた秒と旗艦までの距離・撃つ前に見つかったか・沈んだ隻数 */
  fired: number;
  hits: number;
  firstFireS: number;
  firstFireRangeM: number;
  detectedBeforeFire: boolean;
  sunk: number;
}

/** 敵の艦 1 隻（0 番が旗艦） */
export interface RaidShip {
  readonly index: number;
  readonly kit: RaidShipKit;
  readonly ai: ShipAiParams;
  readonly state: BoatState;
  readonly aiState: ShipAiState;
  readonly gunnery: GunneryState;
  readonly circles: Circle[];
  readonly stationBearingDeg: number;
  readonly stationRangeM: number;
  /** unit ごとの「見えている」残りの実秒（0 以下は見えていない。長さは unit の数） */
  readonly seenLeftS: Float32Array;
  readonly events: ShellEvents;
  /** 照らして撃つ目標の unit（無ければ -1） */
  target: number;
  hitsTaken: number;
  hullHp: number;
  sinking: boolean;
  sinkStartS: number;
  /** このステップに撃った（味方の駆逐艦が閃光で見つける） */
  firedS: number;
  /** gunnery の砲（味方の駆逐艦のいない夜は kit.gunnery＝記録の全部の砲・いる夜は kit.lightGunnery） */
  readonly gunParams: GunneryParams;
  /** v0.10.1 IP2: 味方の駆逐艦がいる夜だけの砲の組（kit に無い艦・いない夜は null） */
  readonly priority: RaidGunGroup | null;
  readonly main: RaidGunGroup | null;
  /** v0.10.1 IP2: 雷撃の残りの本数（味方の駆逐艦のいない夜は 0）と次の斉射までの実秒・撃った斉射の数（発射管を交互に） */
  torpedoesLeft: number;
  torpedoGapS: number;
  salvosFired: number;
  /** v0.13.1 S2: 味方の艦の砲が旗艦に与えた被害のうち、まだ魚雷 1 本ぶんに満たない分（旗艦だけ使う）・ブラックキャットの嫌がらせで見張りが落ちている／照明弾の光の中の終わりの秒 */
  gunTorpedoAcc: number;
  distractUntilS: number;
  flareUntilS: number;
  /** v0.13.9: 軽巡の星弾の光の中の終わりの秒・大型弾頭の端数と、余計に数えた本数 */
  starUntilS: number;
  warheadAcc: number;
  warheadExtra: number;
}

/** v0.10.1 IP2: 味方の駆逐艦がいる夜の艦の砲の組 1 つ（params の砲だけの弾のプール・出来事・目標。core/raid-enemy-guns） */
export interface RaidGunGroup {
  readonly params: GunneryParams;
  readonly state: GunneryState;
  readonly events: ShellEvents;
  /** 組の砲の夜の有効射程の最大（m） */
  readonly reachM: number;
  /** 見えている味方の駆逐艦がいなければ今の目標（照らした艇か艦）を撃つ（priority）・味方の駆逐艦だけ（main） */
  readonly fallback: boolean;
  /** 撃っている unit（無ければ -1） */
  target: number;
}

/** 味方の駆逐艦 1 隻（unit 番号は艇の後ろ） */
export interface RaidAlly {
  readonly unit: number;
  /** v0.13.1 S1: ドックの番号（1 から。知らせの「N 番艦」。世界の動きは読まない） */
  readonly dock: number;
  readonly state: BoatState;
  readonly gunnery: GunneryState;
  readonly events: ShellEvents;
  hp: number;
  afloat: boolean;
  torpedoesLeft: number;
  salvoLeft: number;
  salvoCount: number;
  salvoTimerS: number;
  salvoHeadingDeg: number;
  aimErrDeg: number;
  /** 砲で撃つ艦（無ければ -1）と輪を回る向き */
  target: number;
  orbitSign: number;
  /**
   * v0.13.1 IP5: 水上機母艦（core/raid-tender）の向かう点（NaN はまだ選んでいない）・次に点を選び直す秒（w.nowS）・
   * 友軍艦が尽きて砲撃に向かった（一度立てば戻らない。core/raid-ally が駆逐艦と同じ輪と砲の段を走らせる）
   */
  tenderGoalX: number;
  tenderGoalY: number;
  tenderPlanS: number;
  tenderAttack: boolean;
  /** v0.13.1 IP5: 今いる所が危うい（点の選びの時の、とどまった時の余裕が負）＝点へ全速で向かう */
  tenderHurry: boolean;
  sunkAtS: number;
  gunHits: number;
  /** v0.10.1 IP2: 斉射を撃つ舷（+1 右舷・−1 左舷。発射管を向けた側）と、受けた敵の魚雷の命中 */
  salvoSide: number;
  torpedoHitsTaken: number;
  /** v0.10.1 IP2: 魚雷を撃ち終えて離脱し、海域を出た（沈んではいない。敵はもう見ない・撃たない）。v0.10.3 IP1 から撃ち終えても離脱しないので立たない（読み手は残す） */
  gone: boolean;
  /** v0.10.1 IP2: このステップにどれかの艦の光（探照灯か星弾）の中にいる（照らした的は見えて届く艦がみな撃つ＝core/raid-enemy-guns） */
  lit: boolean;
  /** v0.13.1 S2: 段（core/raid-refit の RAID_TIER_*）・記録の値・満ちた船体（主砲のほかの砲が削れる下限はこの割合） */
  readonly tier: number;
  readonly kit: RaidShipKit;
  readonly maxHp: number;
  /** v0.13.9: 水中聴音の転舵の針路と終わりの秒・次の星弾までの実秒・両用砲の別の組（無ければ null） */
  sonarHeadingDeg: number;
  sonarUntilS: number;
  starGapS: number;
  readonly battery: RaidSecondBattery | null;
}

/** 見た目と音の口（Phaser の世界が渡す。模擬は null）。呼ばれる所は core/raid-* の出来事の瞬間だけ */
export interface RaidFx extends RaidRocketFx {
  onShellFire(x: number, y: number): void;
  onShellImpact(x: number, y: number, hit: boolean): void;
  /** v0.13.9: hits＝この 1 本で旗艦・護衛に数える本数（ふだん 1）・power＝大型弾頭の倍率（水柱の大きさ。ふだん 1） */
  onTorpedoHit(shipIndex: number, x: number, y: number, dud: boolean, hits?: number, power?: number): void;
  onShipSinking(shipIndex: number, magazine: boolean): void;
  onUnitSunk(unit: number): void;
  onTorpedoLaunch(unit: number): void;
  /** 魚雷への射撃で魚雷が壊れた（core/torpedo-defense の TorpedoDefenseFx と同じ形。撃っている艦と魚雷は world.defense.target を読む） */
  onTorpedoShotDown(ship: number, torpedo: number, x: number, y: number): void;
  /** v0.10.1 IP2: 味方の駆逐艦がいる夜の砲の組（group 1＝priority・2＝main）の発射（ship は艦の番号・x, y は艦の中心）と着弾（IP3: gunIndex は組の砲の番号＝絵が砲で水柱を選ぶ） */
  onGroupFire(ship: number, group: number, x: number, y: number): void;
  onGroupImpact(ship: number, group: number, gunIndex: number, x: number, y: number, hit: boolean): void;
  /** v0.10.1 IP2: 護衛が味方の駆逐艦へ斉射した（ship は艦の番号）・敵の魚雷が味方の駆逐艦に当たった（ally は味方の駆逐艦の番号。dud は不発） */
  onEnemyTorpedoLaunch(ship: number): void;
  onAllyTorpedoed(ally: number, x: number, y: number, dud: boolean): void;
  /** v0.13.1 S2（ユーザーの決め U-A20）: ブラックキャットが飛び立った・輪に着いた・航過で照明弾と爆弾を落とした（cat は機の番号・ship は的の艦）。無くてもよい（模擬と tests） */
  onCatLaunch?(cat: number): void;
  onCatArrive?(cat: number): void;
  /** v0.13.1 IP4: 母艦が沈んで、飛んでいたブラックキャットが基地へ帰り始めた（機ごとに 1 回） */
  onCatRecall?(cat: number): void;
  /** v0.13.1 IP5: 友軍艦が尽きて、水上機母艦 ally（味方の艦の番号）が砲撃に向かった（母艦ごとに 1 回） */
  onTenderAttack?(ally: number): void;
  onCatDrop?(cat: number, ship: number, x: number, y: number): void;
  /** v0.13.1 IP2: ブラックキャットの爆弾 k が着いた（hit＝的の艦に当たった） */
  onCatBomb?(cat: number, ship: number, bomb: number, hit: boolean): void;
  /** v0.13.9: 水中聴音で転舵を始めた・軽巡が星弾で ship を照らした・戦艦の両用砲の別の組が撃った・ブラックキャットが呼ばれて旗艦を照らした */
  onSonarTurn?(ally: number): void;
  onStarShell?(ally: number, ship: number): void;
  onAllyBatteryFire?(ally: number, x: number, y: number): void;
  onFlagCall?(cat: number): void;
}

export interface RaidWorld {
  readonly setup: RaidSetup;
  readonly force: RaidForce;
  readonly fx: RaidFx | null;
  readonly squads: readonly RaidSquad[];
  /** 全部の艇（隊の順。長さ＝隊の数 × 隊の隻数） */
  readonly boats: readonly RaidBoat[];
  readonly allies: readonly RaidAlly[];
  readonly ships: readonly RaidShip[];
  /** 魚雷のプール（艇の本数 × 艇 ＋ 味方の駆逐艦の本数）と、撃った unit */
  readonly torpedoes: TorpedoState[];
  readonly torpedoOwner: Int16Array;
  readonly magazine: MagazineLog;
  /** 魚雷への射撃の状態（艦 × 口 → 撃っている魚雷。core/torpedo-defense） */
  readonly defense: TorpedoDefenseState;
  /** レーダーの見張り艦に映っている unit（0/1。長さは unit の数。レーダーの無い面は使わない） */
  readonly radarSeen: Uint8Array;
  readonly rng: {
    readonly lookout: SeededRng; readonly enemyGun: SeededRng; readonly boatHit: SeededRng; readonly torpedo: SeededRng; readonly policy: SeededRng; readonly allyGun: SeededRng; readonly magazine: SeededRng; readonly defense: SeededRng;
    /** v0.10.1 IP2（味方の駆逐艦がいる夜だけ引く） */
    readonly shipGun: SeededRng; readonly enemyTorpedo: SeededRng;
    /** v0.13.9（買った夜だけ引く） */
    readonly allyAa: SeededRng; readonly allyBattery: SeededRng;
  };
  /** v0.10.1 IP2: 味方の駆逐艦がいる夜（艦の砲を組に分け、護衛が雷撃する。いない夜は今の世界のまま＝1 ビットも同じ） */
  readonly split: boolean;
  /** v0.10.1 IP2: 護衛の魚雷のプール（いない夜は 0 本）と撃った艦の番号 */
  readonly enemyTorpedoes: TorpedoState[];
  readonly enemyTorpedoOwner: Int16Array;
  /** 使い回しの作業用（毎ステップ確保しない） */
  readonly scratch: {
    readonly input: BoatInput; readonly vel: { x: number; y: number }; readonly hit: HitOutcome; readonly far: BoatState; readonly pt: { x: number; y: number };
    /**
     * v0.13.1 IP5: 水上機母艦の点の選びの作業用（艦ごとに世界の速度 x・y と砲の輪・雷撃の輪の 4 つ・味方の艦ごとに位置と世界の速度の 4 つ。core/raid-tender。母艦のいない夜も数で作る）と
     * 友軍の錨・望む点（錨の斜め後ろの左右 2 つの x・y）
     */
    readonly tenderShips: Float64Array; readonly tenderAllies: Float64Array; readonly tenderAnchor: { x: number; y: number }; readonly tenderWant: Float64Array; readonly tenderRisk: { min: number; exposure: number };
    /** v0.13.1 IP4 の見直し: 水上機母艦の向かう針路と速さ（core/raid-tender の raidTenderCommand の出口） */
    readonly tenderCmd: { headingDeg: number; speedMps: number };
  };
  /** unit の数（艇 ＋ 味方の駆逐艦） */
  readonly units: number;
  /** 艦隊の之字運動: 今の振りの向き（±1）と次に振るまでの実秒 */
  zigSign: number;
  zigLeftS: number;
  /** 艦隊の全体方針（RAID_DOCTRINE_*。raidSetDoctrine が書く）と、自動が今選んでいる方針・包囲連携の最初の隊が着いた秒・波状攻撃の波が最後に撃ち始めた秒 */
  doctrine: number;
  autoPick: number;
  flankReadyS: number;
  waveLastS: number;
  /** v0.13.13: 波状攻撃の軸（旗艦から見た味方の側の方位。NaN は未定）と、前の波が撃った後に横切る向き（±1。0 は未定。波のみなが同じ向き） */
  waveAxisDeg: number;
  waveTurnSign: number;
  /** v0.10.3 IP2: 夜明けの締め切りで初めて隊を突撃させた秒（NaN はまだ。core/raid-deadline。systems/raid-battle が出来事の行で 1 回知らせる） */
  dawnRushS: number;
  nowS: number;
  steps: number;
  dawn: boolean;
  end: number;
  endS: number;
  /** 記録 */
  torpedoesFired: number;
  torpedoHits: number;
  flagshipHits: number;
  escortsSunk: number;
  magazineBoom: boolean;
  torpedoesShotDown: number;
  /** v0.10.1 IP2: 護衛が撃った魚雷の本数と、味方の駆逐艦に当たった本数（不発を除く） */
  enemyTorpedoesFired: number;
  allyTorpedoHits: number;
  /** v0.10.4 S2: 夜の水上機（setup.air のある面だけ。無い面は null＝新しい乱数 +62・+63 を引かない） */
  readonly air: RaidAir | null;
  /** v0.13.1 S2（ユーザーの決め U-A20）: ブラックキャット（水上機母艦のいる夜だけ。無い夜は null＝新しい乱数 +65 を引かない）・v0.14.0: 魚雷艇のロケット弾（買った夜だけ。+68） */
  readonly cats: RaidCats | null; readonly rockets: RaidRockets | null;
  /** v0.13.1 S2（U-A19）: 味方の艦の砲が旗艦へ与えた魚雷の本数ぶん（旗艦の沈む本数に数えた分） */
  flagGunTorpedoes: number;
  /** v0.13.9 の記録: 水中聴音の転舵・星弾・重巡が落とした水上機・大型弾頭で旗艦に余計に数えた本数 */
  sonarTurns: number; starShells: number;
  shipAaDowned: number;
  flagWarheadExtra: number;
}
/** 旗艦（0 番） */
export const RAID_FLAGSHIP = 0;
