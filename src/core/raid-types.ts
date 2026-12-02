// 殴り込みモード（v0.10.0 S0）の型: 1 夜の設定（RaidSetup＝data から組んだ値。systems/raid-setup が作る）と世界の状態（RaidWorld。core/raid-world の createRaidWorld が 1 夜に 1 回だけ確保する）。
// 世界は Phaser 非依存で、模擬（core/raid-sim）も後の段の Phaser の世界も同じ stepRaidWorld を固定ステップごとに呼ぶ（jp_03 の core/evac-* と systems/world-evac の形）。
// 単位: 位置 m・針路 0＝北・時計回り・速さ m/s（game の秒）・時計は実秒（運動だけ dt＝実秒 × time_scale）。配列はみな上限の固定長（艇 12・味方の駆逐艦 2・艦は data の隻数）。
import type { BoatInput, BoatParams, BoatState, SeaBounds, SpeedStep } from './boat-motion';
import type { DamageParams, DamageState, GunneryParams, GunneryState, HitOutcome, ShellEvents } from './gunnery';
import type { MagazineLog, MagazinePlan } from './magazine-detonation';
import type { RaidRules } from './raid-data';
import type { SeededRng } from './rng';
import type { ShipAiParams, ShipAiState } from './ship-ai';
import type { SmokeParams, SmokeState } from './smoke';
import type { TorpedoParams, TorpedoReliability, TorpedoState } from './torpedo';
import type { Circle } from './torpedo-solver';
import type { VisibilityParams } from './visibility';

/** 乱数の系列（出撃の seed に足す。core/night の注の続き: +51〜+58 は殴り込みだけ） */
export const RAID_SEED_NIGHT = 51;
export const RAID_SEED_LOOKOUT = 52;
export const RAID_SEED_ENEMY_GUN = 53;
export const RAID_SEED_BOAT_HIT = 54;
export const RAID_SEED_TORPEDO = 55;
export const RAID_SEED_POLICY = 56;
export const RAID_SEED_ALLY_GUN = 57;
export const RAID_SEED_MAGAZINE = 58;

/** 隊の段 */
export const RAID_PH_APPROACH = 0;
export const RAID_PH_RUN_IN = 1;
export const RAID_PH_ORBIT = 2;
export const RAID_PH_ATTACK = 3;
export const RAID_PH_WITHDRAW = 4;
/** 終わり: 海域を出た（離脱）・全滅 */
export const RAID_PH_GONE = 5;
export const RAID_PH_LOST = 6;

/** 夜の結末 */
export const RAID_END_NONE = 0;
export const RAID_END_WIN = 1;
export const RAID_END_DAWN = 2;
/** 撃てる魚雷が無くなった（隊はみな沈むか離脱・走る魚雷なし） */
export const RAID_END_SPENT = 3;
/** 隊がみな沈んだ */
export const RAID_END_WIPED = 4;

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
}

/** 今夜の出撃（編成）: 隊の数・隊ごとの方針（RAID_POLICY_*）・味方の駆逐艦の数 */
export interface RaidForce {
  readonly squads: number;
  readonly policies: readonly number[];
  readonly destroyers: number;
}

/** 1 夜の設定（data から。夜ごとに変わるのは seed と編成だけ） */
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
  readonly salvoIntervalS: number;
  readonly salvoSpacingDeg: number;
  readonly launchOffsetM: number;
  readonly vis: VisibilityParams;
  /** 艦隊の速さ m/s（旗艦の巡航。護衛は位置へ戻る時だけ速い） */
  readonly fleetSpeedMps: number;
  readonly flagship: RaidShipKit;
  readonly escorts: readonly RaidShipKit[];
  /** 味方の駆逐艦（us_destroyer の記録）と、その魚雷 */
  readonly ally: RaidShipKit;
  readonly allyTorpedo: TorpedoParams;
  readonly allyReliability: TorpedoReliability;
  readonly allyErraticBiasDeg: number;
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
  /** 選んだ方針（RAID_POLICY_*）と、今の役（強襲・奇襲・陽動のどれか。自動が選ぶ。ほかの方針は policy と同じ） */
  policy: number;
  role: number;
  /** 人が操縦している（true の間は方針が隊長艇を動かさず manualInput を読む。降りれば方針に戻る。S0 の模擬は立てない） */
  manual: boolean;
  readonly manualInput: BoatInput;
  phase: number;
  /** 隊長艇の slot（浮いていて海域の中の最小。無ければ -1） */
  leader: number;
  /** 奇襲の側（旗艦から見た着く点の方位・度）と見直しの時計・寄り始めたか */
  sideDeg: number;
  sideTimerS: number;
  /** 奇襲の円の上の着く点に着いている（ほかの奇襲の隊を待つ） */
  ready: boolean;
  /** 奇襲が破れた（寄る途中で照らされた） */
  blown: boolean;
  /** 陽動を終えて強襲に変わった（自動はもう役を選び直さない） */
  decoyDone: boolean;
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
}

/** 味方の駆逐艦 1 隻（unit 番号は艇の後ろ） */
export interface RaidAlly {
  readonly unit: number;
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
  sunkAtS: number;
  gunHits: number;
}

/** 見た目と音の口（Phaser の世界が渡す。模擬は null）。呼ばれる所は core/raid-* の出来事の瞬間だけ */
export interface RaidFx {
  onShellFire(x: number, y: number): void;
  onShellImpact(x: number, y: number, hit: boolean): void;
  onTorpedoHit(shipIndex: number, x: number, y: number, dud: boolean): void;
  onShipSinking(shipIndex: number, magazine: boolean): void;
  onUnitSunk(unit: number): void;
  onTorpedoLaunch(unit: number): void;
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
  readonly rng: { readonly lookout: SeededRng; readonly enemyGun: SeededRng; readonly boatHit: SeededRng; readonly torpedo: SeededRng; readonly policy: SeededRng; readonly allyGun: SeededRng; readonly magazine: SeededRng };
  /** 使い回しの作業用（毎ステップ確保しない） */
  readonly scratch: { readonly input: BoatInput; readonly vel: { x: number; y: number }; readonly hit: HitOutcome; readonly far: BoatState };
  /** unit の数（艇 ＋ 味方の駆逐艦） */
  readonly units: number;
  /** 艦隊の之字運動: 今の振りの向き（±1）と次に振るまでの実秒 */
  zigSign: number;
  zigLeftS: number;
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
}

/** 旗艦（0 番） */
export const RAID_FLAGSHIP = 0;
