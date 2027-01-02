// 殴り込みモード（v0.10.0 S0・S0b で全体方針と面。data/raid.json。CLAUDE.md §2「殴り込みモード」）の data の形の検査（V-G1）と読み出し。Phaser 非依存・起動時に 1 回だけ。
// 名前の注: core/sortie の RaidParams・RAID_* は「港内空襲」（v0.4.0）。殴り込みの型はこのファイルと core/raid-*.ts の Raid〜（RaidRules・RaidSetup・RaidWorld…）で、sortie の物は読まない。
// ほかの記録（艇・魚雷・艦）との突き合わせ（V-G2〜V-G6）は config/raid-data。例外は鍵を名指す日本語（ほかの *-data と同じ作法）。
import { RAID_AIR_SORTIES_MAX, raidAirRuleFromData, raidFloatplanesFromData, raidFloatplanesGrow, type RaidAirRule, type RaidDataReader, type RaidFloatplaneGrowth, type RaidFloatplaneRule } from './raid-air-data';
import { RAID_ENDLESS_SHIP_KEYS, raidEndlessEscorts, raidEndlessHitsAdd, raidEndlessNameJa, raidEndlessShipsFromData, raidEndlessSimFromData, raidEndlessTailK, type RaidEndlessShips, type RaidEndlessSim } from './raid-endless';
import { raidDamageFromData, type RaidDamageRules } from './raid-damage';
import { raidFittingsFromData, type RaidFittings } from './raid-fittings';
import { raidRefitsFromData, type RaidRefitRules } from './raid-refit';
import { raidRocketRuleFromData, type RaidRocketRule } from './raid-rockets';
import { isMoonPhase, type MoonPhase } from './visibility';

/**
 * 艦隊の全体方針（v0.10.0 S0b。ユーザーの決め U-A3: 方針は隊ごとでなく艦隊に 1 つ。どの隊がどの役かは方針が割り振る＝core/raid-doctrine）の番号（data の doctrines.enabled の語と同じ順）:
 * 強襲（全隊）・陽動＋奇襲（1 隊が陽動・ほかは奇襲）・包囲連携（両方の正横へ分かれてそろって撃つ）・波状攻撃（味方の側から横に並んだ波が前後に重なって寄る＝core/raid-waves。v0.13.13）・自動（戦力と状況で選ぶ）
 */
export const RAID_DOCTRINE_ASSAULT = 0;
export const RAID_DOCTRINE_DECOY_STEALTH = 1;
export const RAID_DOCTRINE_ENVELOP = 2;
export const RAID_DOCTRINE_WAVES = 3;
export const RAID_DOCTRINE_AUTO = 4;
export const RAID_DOCTRINE_IDS = ['assault', 'decoy_stealth', 'envelop', 'waves', 'auto'] as const;
export type RaidDoctrineId = (typeof RAID_DOCTRINE_IDS)[number];
/** 隊の役（方針が割り振る内側の値。人は選ばない）: 強襲・奇襲・陽動・側面（包囲連携の隊＝割り当てられた正横へ静かに回り、合図で全速で寄って撃つ）・波（波状攻撃の隊＝core/raid-waves） */
export const RAID_ROLE_ASSAULT = 0;
export const RAID_ROLE_STEALTH = 1;
export const RAID_ROLE_DECOY = 2;
export const RAID_ROLE_FLANK = 3;
export const RAID_ROLE_WAVE = 4;

export interface RaidStation { readonly bearingDeg: number; readonly rangeM: number }
export interface RaidEscortRule { readonly enemyId: string; readonly station: RaidStation }
export interface RaidBand { readonly id: string; readonly squads: number; readonly destroyers: number; readonly winMinPct: number; readonly winMaxPct: number }

/** 面（v0.10.0 S0b。ユーザーの決め U-A4）の敵: 旗艦・護衛の陣形・速さ・之字運動・見張り・レーダーの見張り艦・魚雷への射撃の倍率。winMin/Max は全戦力の一番良い方針の勝ちの狙い（1 面は sim.bands） */
export interface RaidStageRule {
  readonly id: number;
  readonly nameJa: string;
  readonly flagship: { readonly enemyId: string; readonly hitsToSink: number | null };
  readonly escorts: readonly RaidEscortRule[];
  readonly fleetSpeedKt: number;
  readonly zigzagDeg: number;
  readonly zigzagS: number;
  readonly detectionMultiplier: number;
  readonly engagedLookoutFactor: number;
  /** レーダーを積む艦（escort は 0＝旗艦・1〜＝護衛の番号。その艦から range_m の内の艇・艦は速さ・月・煙幕に依らず全艦に見える。その艦が沈めば消える）。無ければ null */
  readonly radarPicket: { readonly escort: number; readonly rangeM: number } | null;
  /** 夜明けまでの実秒（null は sea.duration_s） */
  readonly durationS: number | null;
  readonly defenseFactor: number;
  readonly winMinPct: number | null;
  readonly winMaxPct: number | null;
  /** v0.10.4 S2（ユーザーの決め U-A12）: 夜の水上機（積む艦と発進の数。無い面は null＝今の世界のまま。6 面からの伸びは最後の手作りの面の写し） */
  readonly floatplanes: RaidFloatplaneRule | null;
}

/** data/raid.json の値（単位は data のまま: m・度・実秒・kt）。艇・魚雷・艦の値は入っていない（config/raid-data と systems/raid-setup が記録から足す） */
export interface RaidRules {
  readonly sea: { readonly widthM: number; readonly heightM: number; readonly moon: MoonPhase; readonly durationS: number; readonly exitMarginM: number; readonly sinkS: number };
  readonly player: {
    readonly boatId: string; readonly torpedoId: string; readonly squadsMax: number; readonly boatsPerSquad: number; readonly squadsStart: number;
    readonly startXM: readonly number[]; readonly startYM: number; readonly startHeadingDeg: number; readonly columnGapM: number; readonly followGainPerS: number; readonly followSlackM: number;
    readonly fireAlignDeg: number; readonly aiExtinguishS: number; readonly smokePool: number; readonly rockets: RaidRocketRule;
  };
  readonly doctrines: {
    readonly enabled: readonly RaidDoctrineId[]; readonly withdrawSpeed01: number; readonly attackWindowS: number; readonly aimErrorFullDeg: number; readonly aimErrorSilentDeg: number;
    readonly assault: { readonly fireRangeM: number };
    readonly stealth: {
      readonly standoffM: number; readonly arcStepDeg: number; readonly arriveDeg: number; readonly arriveBandM: number; readonly quietM: number; readonly silentSpeedFrac: number; readonly fireRangeM: number; readonly blownFireRangeM: number;
      readonly arriveAheadDeg: number; readonly holdAheadM: number; readonly holdKeepDeg: number; readonly holdRegripS: number; readonly sideFlipCos: number; readonly sideFlipHoldS: number; readonly circleKeepDeg: number; readonly holdGainPerS: number; readonly runInTurnDeg: number; readonly waveSize: number;
      /** v0.10.3 IP2: 奇襲の波の数の上限（隊が多ければ 1 波を大きく）と、同じ側で待つ隊の筋の間（円の上の m。側面の役も同じ） */
      readonly wavesMax: number; readonly laneSpacingM: number;
      /** v0.10.3 IP2: 筋で待つ・筋へ向かう隊どうしが近づいた時に離れる距離と、重なった時の離れる速さ（世界の m/秒。距離が 0 から separationM まで直線に 0 へ） */
      readonly separationM: number; readonly separationMps: number;
    };
    readonly decoy: { readonly orbitM: number; readonly orbitBandM: number; readonly orbitCorrectDeg: number; readonly loiterArcDeg: number; readonly zigzagDeg: number; readonly zigzagS: number; readonly flashRevealM: number; readonly flashHoldS: number; readonly attackWhenAlone: boolean; readonly minBoats: number };
    readonly flank: { readonly standoffM: number; readonly fireRangeM: number; readonly envelopWaitMaxS: number };
    /** v0.13.13: 波状攻撃（縦深の波）の値（core/raid-waves の頭） */
    readonly waves: { readonly waveSize: number; readonly standoffM: number; readonly frontFireRangeM: number; readonly fireRangeM: number; readonly intervalS: number; readonly frontLaneDeg: number; readonly spreadDeg: number; readonly crossDeg: number; readonly screenSmokeM: number; readonly keepDeg: number; readonly aimInsideFrac: number; readonly minClosingFrac: number };
    readonly auto: { readonly decoyMinSquads: number; readonly assaultBelowS: number; readonly envelopMinEscorts: number; readonly wavesMinSquads: number; readonly wavesMinFleetKt: number; readonly wavesMaxEscorts: number; readonly wavesCruiserFrom: number; readonly wavesCruiserMaxEscorts: number; readonly wavesMinLeftS: number; readonly switchDetectedS: number; readonly switchTo: RaidDoctrineId };
    /** v0.10.3 IP2: 夜明けの締め切り（寄る前の隊が、全速で撃つ距離まで寄る秒 × approachFactor ＋ 魚雷の走る秒 ＋ marginS を夜明けまでの残りが切れば突撃。core/raid-deadline） */
    readonly deadline: { readonly approachFactor: number; readonly marginS: number };
  };
  readonly enemy: {
    readonly start: { readonly x: number; readonly y: number; readonly headingDeg: number };
    readonly jitter: { readonly xM: number; readonly yM: number; readonly mirrorChance: number };
    readonly stationGainPerS: number; readonly stationSlackM: number; readonly retargetRatio: number; readonly turnAwayM: number; readonly shellPool: number;
    /** v0.13.1 IP4-4（ユーザーの答え 2026-12-20「開戦7秒は撃たないに変更してください。」の後の「やっぱり開戦6秒は撃たないで進めてください」＝6）: 夜の始まりから敵の艦も味方の艦も撃たない実秒（w.nowS と比べる。0 なら前の夜のまま） */
    readonly openFireS: number;
    /** v0.10.1 IP2: 味方の駆逐艦がいる夜の砲の組（主砲は記録の ship_guns・priority_gun_ids の砲は味方の駆逐艦を先に撃つ。core/raid-enemy-guns） */
    readonly shipFire: {
      readonly priorityGunIds: readonly string[]; readonly shellPool: number;
      /**
       * v0.10.3 IP3（ユーザーの要望 2026-12-08「味方の駆逐艦が敵の主砲1発で沈むのが理不尽なので2,3発で沈むようにしてください」）: 主砲（記録の ship_guns＝main の組）のほかの砲
       * （light・priority の組＝副砲・高角砲・護衛の主砲・機銃）は、味方の駆逐艦の HP を船体（記録の hull_hp）× allyFloorRatio より下へ削れない（沈めるのは主砲と魚雷。core/raid-enemy）。
       * allyMainHits は主砲 1 門の命中で沈むまでの [最少, 最多]（下限まで削れた船体と満ちた船体。config/raid-data の V-G8 が面の艦の主砲の damage と補強の無い船体で確かめる）
       */
      readonly allyFloorRatio: number; readonly allyMainHits: readonly [number, number];
    };
    /** v0.10.1 IP2: 護衛の駆逐艦が味方の駆逐艦へ撃つ魚雷（core/raid-enemy-torpedoes）。tubeArcDeg は艦首から舷へ測った [下, 上] の度・tubePositions は発射管の位置（艦首 0・艦尾 1） */
    readonly torpedoAttack: {
      readonly shipIds: readonly string[]; readonly torpedoId: string; readonly torpedoes: number; readonly salvo: number; readonly salvoGapS: number; readonly fireRangeM: number;
      readonly spreadDeg: number; readonly aimErrorDeg: number; readonly tubeArcDeg: readonly [number, number]; readonly tubePositions: readonly number[]; readonly hitsToSinkAlly: number;
    };
    /** v0.10.4 S2: 夜の水上機の規則（全部の面で同じ。面ごとの発進は stages[].floatplanes。core/raid-air） */
    readonly air: RaidAirRule;
  };
  readonly stages: readonly RaidStageRule[];
  readonly endless: {
    readonly detectionMultiplierAdd: number; readonly detectionMultiplierMax: number; readonly fleetSpeedAddKt: number; readonly fleetSpeedMaxKt: number;
    readonly zigzagSFactor: number; readonly zigzagSMin: number; readonly defenseFactorAdd: number; readonly defenseFactorMax: number; readonly hitsAdd: number;
    /** v0.10.4 S2b: 11 面からの水上機の伸び（core/raid-air-data の raidFloatplanesGrow） */
    readonly floatplanes: RaidFloatplaneGrowth;
    /** v0.10.4 S3: 11 面からの艦隊の変化（steps）と上限（core/raid-endless） */
    readonly ships: RaidEndlessShips;
  };
  readonly allies: {
    readonly destroyersMax: number; readonly enemyId: string; readonly torpedoId: string; readonly torpedoes: number; readonly torpedoRangeM: number; readonly torpedoSpreadDeg: number;
    /** v0.10.3 IP1: 照らされている時の撃つ距離（補強「遠距離雷撃」がこれを延ばす。買っていない夜は torpedo_range_m と同じ＝今の世界のまま） */
    readonly litTorpedoRangeM: number;
    readonly gunRangeM: number; readonly sightM: number; readonly holdRangeM: number; readonly detectFactor: number; readonly startXM: readonly number[]; readonly startYM: number; readonly shellPool: number; readonly aimErrorDeg: number;
    /** v0.10.1 IP2: 発射管の射界（艦首から左右どちらかの舷へ測った [下, 上] の度）と発射管の位置（艦首 0・艦尾 1。2 基を交互に） */
    readonly tubeArcDeg: readonly [number, number]; readonly tubePositions: readonly number[];
    /** v0.10.3 IP3（ユーザーの要望 2026-12-08「主砲での攻撃対象は敵駆逐艦（旗艦以外）としてください」）: 砲で撃つ艦の記録の id（旗艦は id に依らず撃たない。core/raid-ally） */
    readonly gunTargetIds: readonly string[];
    /** v0.13.1 S2: 友軍艦の改装の段（軽巡・重巡・戦艦・水上機母艦とブラックキャット。core/raid-refit。駆逐艦の段は上の値のまま） */
    readonly refits: RaidRefitRules;
    /** v0.13.9: 追加装備の値（買っていない値。買えば写しが替わる） */
    readonly fittings: RaidFittings;
  };
  /** v0.13.1 IP7-2: 中破・大破の艦の速さと砲の発射の速さの倍率（敵の艦と味方の艦。core/raid-damage。8 つとも 1 なら効かない） */
  readonly damage: RaidDamageRules;
  readonly bands: readonly RaidBand[];
  /**
   * v0.10.3（ユーザーの決め U-A10）: 帯と面の狙いを測る時に殴り込みの艇が持っている前提の補強（品の id。v0.14.0 から魚雷艇の補強。config/raid-loadout の raidSimData が写しに当てる。
   * 補強でない id は raidSimGear が止める＝tests/raid-loadout）。ゲームの世界は読まない（夜は持っている補強がみな効く）
   */
  readonly simGear: readonly string[];
  /** v0.10.4 S3: 11 面からの曲線を測る編成と帯（標準の戦力は 10 面から 0%＝買い足した戦力で測る。systems/raid-calibration の raidEndlessChecks） */
  readonly simEndless: RaidEndlessSim;
}

type Rec = Record<string, unknown>;
const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 鍵の表（V-G1: ちょうどこれ。source は design で始まる文） */
const KEYS = {
  root: ['$schema_note', 'version', 'sea', 'player', 'doctrines', 'enemy', 'stages', 'endless', 'allies', 'damage', 'sim'],
  sea: ['width_m', 'height_m', 'moon', 'duration_s', 'exit_margin_m', 'sink_s', 'source'],
  player: ['boat_id', 'torpedo_id', 'squads_max', 'boats_per_squad', 'squads_start', 'start_x_m', 'start_y_m', 'start_heading_deg', 'column_gap_m', 'follow_gain_per_s', 'follow_slack_m', 'fire_align_deg', 'ai_extinguish_s', 'smoke_pool', 'rockets', 'source'],
  doctrines: ['enabled', 'withdraw_speed01', 'attack_window_s', 'aim_error_full_deg', 'aim_error_silent_deg', 'assault', 'stealth', 'decoy', 'flank', 'waves', 'auto', 'deadline', 'source'],
  assault: ['fire_range_m', 'source'],
  stealth: ['standoff_m', 'arc_step_deg', 'arrive_deg', 'arrive_ahead_deg', 'arrive_band_m', 'quiet_m', 'silent_speed_frac', 'fire_range_m', 'blown_fire_range_m', 'side_flip_cos', 'side_flip_hold_s', 'circle_keep_deg', 'hold_gain_per_s', 'hold_ahead_m', 'hold_keep_deg', 'hold_regrip_s', 'run_in_turn_deg', 'wave_size', 'waves_max', 'lane_spacing_m', 'separation_m', 'separation_mps', 'source'],
  decoy: ['orbit_m', 'orbit_band_m', 'orbit_correct_deg', 'loiter_arc_deg', 'zigzag_deg', 'zigzag_s', 'flash_reveal_m', 'flash_hold_s', 'attack_when_alone', 'min_boats', 'source'],
  flank: ['standoff_m', 'fire_range_m', 'envelop_wait_max_s', 'source'],
  waves: ['wave_size', 'standoff_m', 'front_fire_range_m', 'fire_range_m', 'interval_s', 'front_lane_deg', 'spread_deg', 'cross_deg', 'screen_smoke_m', 'keep_deg', 'aim_inside_frac', 'min_closing_frac', 'source'],
  deadline: ['approach_factor', 'margin_s', 'source'],
  auto: ['decoy_min_squads', 'assault_below_s', 'envelop_min_escorts', 'waves_min_squads', 'waves_min_fleet_kt', 'waves_max_escorts', 'waves_cruiser_from', 'waves_cruiser_max_escorts', 'waves_min_left_s', 'switch_detected_s', 'switch_to', 'source'],
  enemy: ['start', 'jitter', 'station_gain_per_s', 'station_slack_m', 'retarget_ratio', 'turn_away_m', 'shell_pool', 'open_fire_s', 'ship_fire', 'torpedo_attack', 'air', 'source'],
  shipFire: ['priority_gun_ids', 'shell_pool', 'ally_floor_ratio', 'ally_main_hits', 'source'],
  torpedoAttack: ['ship_ids', 'torpedo_id', 'torpedoes', 'salvo', 'salvo_gap_s', 'fire_range_m', 'spread_deg', 'aim_error_deg', 'tube_arc_deg', 'tube_positions', 'hits_to_sink_ally', 'source'],
  stage: ['id', 'name_ja', 'flagship', 'escorts', 'fleet_speed_kt', 'zigzag_deg', 'zigzag_s', 'detection_multiplier', 'engaged_lookout_factor', 'radar_picket', 'duration_s', 'torpedo_defense_factor', 'target_win_pct', 'floatplanes', 'source'],
  endless: ['detection_multiplier_add', 'detection_multiplier_max', 'fleet_speed_add_kt', 'fleet_speed_max_kt', 'zigzag_s_factor', 'zigzag_s_min', 'torpedo_defense_factor_add', 'torpedo_defense_factor_max', 'flagship_hits_add', 'floatplane_sorties_add', 'floatplane_sorties_max', 'floatplane_airborne_every', 'floatplane_airborne_max', ...RAID_ENDLESS_SHIP_KEYS, 'source'],
  allies: ['destroyers_max', 'enemy_id', 'torpedo_id', 'torpedoes', 'torpedo_range_m', 'lit_torpedo_range_m', 'torpedo_spread_deg', 'gun_range_m', 'sight_m', 'hold_range_m', 'detect_factor', 'start_x_m', 'start_y_m', 'shell_pool', 'aim_error_deg', 'tube_arc_deg', 'tube_positions', 'gun_target_ids', 'refits', 'fittings', 'source'],
  sim: ['gear', 'bands', 'endless', 'source'],
} as const;

function bad(msg: string): never {
  throw new Error(`raid.json V-G1: ${msg}（CLAUDE.md §2「殴り込みモード」）`);
}

function block(parent: Rec, key: string, keys: readonly string[], path: string): Rec {
  const v = parent[key];
  if (!isObj(v)) return bad(`${path} が無い`);
  const got = Object.keys(v);
  for (const k of keys) if (!(k in v)) bad(`${path}.${k} が無い`);
  for (const k of got) if (!keys.includes(k)) bad(`${path}.${k} は知らない鍵`);
  if ('source' in v && !(typeof v['source'] === 'string' && v['source'].startsWith('design'))) bad(`${path}.source は design で始まる文`);
  return v;
}

const num = (r: Rec, k: string, path: string, min: number, max = Infinity, int = false): number => {
  const v = r[k];
  if (!(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && (!int || Number.isInteger(v)))) bad(`${path}.${k}（${String(v)}）は ${min}〜${max === Infinity ? '' : max} の${int ? '整数' : '数'}`);
  return v as number;
};
const pos = (r: Rec, k: string, path: string): number => {
  const v = num(r, k, path, 0);
  if (!(v > 0)) bad(`${path}.${k} は正の数`);
  return v;
};
const str = (r: Rec, k: string, path: string): string => {
  const v = r[k];
  if (!(typeof v === 'string' && v !== '')) bad(`${path}.${k} は空でない文字列`);
  return v as string;
};
const nums = (r: Rec, k: string, path: string): number[] => {
  const v = r[k];
  if (!(Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number' && Number.isFinite(x)))) bad(`${path}.${k} は数の配列`);
  return v as number[];
};

const strs = (r: Rec, k: string, path: string): string[] => {
  const v = r[k];
  if (!(Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x !== ''))) bad(`${path}.${k} は空でない文字列の配列`);
  return v as string[];
};
/** 発射管の射界 [下, 上]（艦首から舷へ測った度）: 0 ≤ 下 < 90 < 上 ≤ 180（正横を含む） */
const tubeArc = (r: Rec, k: string, path: string): [number, number] => {
  const v = nums(r, k, path);
  if (!(v.length === 2 && v[0]! >= 0 && v[0]! < 90 && v[1]! > 90 && v[1]! <= 180)) bad(`${path}.${k} は [下, 上]（0 ≤ 下 < 90 < 上 ≤ 180＝正横を含む舷の射界の度）`);
  return [v[0]!, v[1]!];
};
/** 発射管の位置（艦首 0・艦尾 1 の割合。1 つ以上） */
const tubePositions = (r: Rec, k: string, path: string): number[] => {
  const v = nums(r, k, path);
  if (!v.every((x) => x > 0 && x < 1)) bad(`${path}.${k} は 0 と 1 の間の割合（艦首 0・艦尾 1）`);
  return v;
};

/** 命中の数の幅 [最少, 最多]（1 ≤ 最少 ≤ 最多 ≤ 8 の整数） */
const hitsRange = (r: Rec, k: string, path: string): [number, number] => {
  const v = nums(r, k, path);
  if (!(v.length === 2 && v.every((x) => Number.isInteger(x) && x >= 1 && x <= 8) && v[0]! <= v[1]!)) bad(`${path}.${k} は [最少, 最多]（1 ≤ 最少 ≤ 最多 ≤ 8 の整数）`);
  return [v[0]!, v[1]!];
};

/** v0.10.4 S2: 水上機の data（core/raid-air-data）へ渡す読みの補助 */
const READER: RaidDataReader = { block, num, pos, str, bad };

/** 手作りの面の数（V-G1: stages はちょうどこの数・id は 1〜。v0.10.4 S0 で 5 → 10＝ユーザーの要望「敵艦数が増えたり、戦艦の数が増えたり」の 6〜10 面） */
export const RAID_HANDMADE_STAGES = 10;

function stageFromData(raw: unknown, i: number): RaidStageRule {
  const path = `stages[${i}]`;
  const r = block({ s: raw }, 's', KEYS.stage, path);
  const fl = block(r, 'flagship', ['enemy_id', 'torpedo_hits_to_sink'], `${path}.flagship`);
  const hits = fl['torpedo_hits_to_sink'];
  if (!(hits === null || (typeof hits === 'number' && Number.isInteger(hits) && hits >= 1))) bad(`${path}.flagship.torpedo_hits_to_sink は null（記録の値）か 1 以上の整数`);
  const escortsRaw = r['escorts'];
  if (!Array.isArray(escortsRaw)) return bad(`${path}.escorts は配列`);
  const escorts = escortsRaw.map((e, k): RaidEscortRule => {
    const er = block({ e }, 'e', ['enemy_id', 'station'], `${path}.escorts[${k}]`);
    const st = block(er, 'station', ['bearing_deg', 'range_m'], `${path}.escorts[${k}].station`);
    return { enemyId: str(er, 'enemy_id', `${path}.escorts[${k}]`), station: { bearingDeg: num(st, 'bearing_deg', `${path}.escorts[${k}].station`, 0, 360), rangeM: pos(st, 'range_m', `${path}.escorts[${k}].station`) } };
  });
  let radarPicket: RaidStageRule['radarPicket'] = null;
  if (r['radar_picket'] !== null) {
    const rp = block(r, 'radar_picket', ['escort', 'range_m'], `${path}.radar_picket`);
    radarPicket = { escort: num(rp, 'escort', `${path}.radar_picket`, 0, escorts.length, true), rangeM: pos(rp, 'range_m', `${path}.radar_picket`) };
  }
  let winMinPct: number | null = null;
  let winMaxPct: number | null = null;
  if (r['target_win_pct'] !== null) {
    const tw = block(r, 'target_win_pct', ['min', 'max'], `${path}.target_win_pct`);
    winMinPct = num(tw, 'min', `${path}.target_win_pct`, 0, 100);
    winMaxPct = num(tw, 'max', `${path}.target_win_pct`, winMinPct, 100);
  }
  const id = num(r, 'id', path, 1, Infinity, true);
  if (id !== i + 1) bad(`${path}.id（${id}）は並びの順の ${i + 1}`);
  return {
    id, nameJa: str(r, 'name_ja', path), flagship: { enemyId: str(fl, 'enemy_id', `${path}.flagship`), hitsToSink: hits as number | null }, escorts,
    fleetSpeedKt: pos(r, 'fleet_speed_kt', path), zigzagDeg: num(r, 'zigzag_deg', path, 0, 60), zigzagS: pos(r, 'zigzag_s', path), detectionMultiplier: pos(r, 'detection_multiplier', path),
    engagedLookoutFactor: num(r, 'engaged_lookout_factor', path, 0, 1), radarPicket, durationS: r['duration_s'] === null ? null : pos(r, 'duration_s', path), defenseFactor: num(r, 'torpedo_defense_factor', path, 0), winMinPct, winMaxPct,
    floatplanes: raidFloatplanesFromData(READER, r, path, escorts.length),
  };
}

/** V-G1: 形（鍵はちょうど表のとおり・数の範囲・方針の語）。通れば値を camelCase で返す */
export function raidRulesFromData(raw: unknown): RaidRules {
  if (!isObj(raw)) return bad('記録が無い');
  const root = block({ root: raw }, 'root', KEYS.root, 'raid');
  const sea = block(root, 'sea', KEYS.sea, 'sea');
  if (!isMoonPhase(sea['moon'])) bad('sea.moon は dark / half / full / day');
  const pl = block(root, 'player', KEYS.player, 'player');
  const po = block(root, 'doctrines', KEYS.doctrines, 'doctrines');
  const enabled = po['enabled'];
  if (!(Array.isArray(enabled) && enabled.length === RAID_DOCTRINE_IDS.length && enabled.every((x, i) => x === RAID_DOCTRINE_IDS[i]))) bad(`doctrines.enabled は ${RAID_DOCTRINE_IDS.join(' / ')} の順（番号と同じ）`);
  const as = block(po, 'assault', KEYS.assault, 'doctrines.assault');
  const st = block(po, 'stealth', KEYS.stealth, 'doctrines.stealth');
  const de = block(po, 'decoy', KEYS.decoy, 'doctrines.decoy');
  const fk = block(po, 'flank', KEYS.flank, 'doctrines.flank');
  const wv = block(po, 'waves', KEYS.waves, 'doctrines.waves');
  const au = block(po, 'auto', KEYS.auto, 'doctrines.auto');
  const dl = block(po, 'deadline', KEYS.deadline, 'doctrines.deadline');
  if (typeof de['attack_when_alone'] !== 'boolean') bad('doctrines.decoy.attack_when_alone は真偽');
  const switchTo = au['switch_to'];
  if (!((RAID_DOCTRINE_IDS as readonly unknown[]).includes(switchTo) && switchTo !== 'auto')) bad('doctrines.auto.switch_to は自動のほかの方針の語');
  const en = block(root, 'enemy', KEYS.enemy, 'enemy');
  const es = block(en, 'start', ['x_m', 'y_m', 'heading_deg'], 'enemy.start');
  const ej = block(en, 'jitter', ['x_m', 'y_m', 'mirror_chance'], 'enemy.jitter');
  const sf = block(en, 'ship_fire', KEYS.shipFire, 'enemy.ship_fire');
  const ta = block(en, 'torpedo_attack', KEYS.torpedoAttack, 'enemy.torpedo_attack');
  const taSalvo = num(ta, 'salvo', 'enemy.torpedo_attack', 1, 16, true);
  const taTorpedoes = num(ta, 'torpedoes', 'enemy.torpedo_attack', 1, 32, true);
  if (taTorpedoes % taSalvo !== 0) bad('enemy.torpedo_attack.torpedoes は salvo の倍数（斉射ごとに salvo 本）');
  const stagesRaw = root['stages'];
  if (!(Array.isArray(stagesRaw) && stagesRaw.length === RAID_HANDMADE_STAGES)) return bad(`stages は手作りの ${RAID_HANDMADE_STAGES} 面`);
  const stages = stagesRaw.map(stageFromData);
  // v0.13.1 IP4-4b: 開戦の撃たない秒は一番短い夜明けより前（以上なら夜明けまで誰も撃たない面ができる。見直しで判明。11 面からは 10 面の夜の長さ）
  const openFireS = num(en, 'open_fire_s', 'enemy', 0);
  for (const sg of stages) if (!(openFireS < (sg.durationS ?? pos(sea, 'duration_s', 'sea')))) bad(`enemy.open_fire_s（${openFireS}）は ${sg.id} 面の夜明けまでの秒より短い`);
  const el =block(root, 'endless', KEYS.endless, 'endless');
  const al = block(root, 'allies', KEYS.allies, 'allies');
  const sim = block(root, 'sim', KEYS.sim, 'sim');
  const gearRaw = sim['gear'];
  if (!(Array.isArray(gearRaw) && gearRaw.every((x) => typeof x === 'string' && x !== '') && new Set(gearRaw).size === gearRaw.length)) return bad('sim.gear は重ならない品の id の配列（空でもよい）');
  const bandsRaw = sim['bands'];
  if (!(Array.isArray(bandsRaw) && bandsRaw.length > 0)) return bad('sim.bands は 1 つ以上');
  const bands = bandsRaw.map((b, i): RaidBand => {
    const r = block({ b }, 'b', ['id', 'squads', 'destroyers', 'win_min_pct', 'win_max_pct'], `sim.bands[${i}]`);
    const out = { id: str(r, 'id', `sim.bands[${i}]`), squads: num(r, 'squads', `sim.bands[${i}]`, 1, Infinity, true), destroyers: num(r, 'destroyers', `sim.bands[${i}]`, 0, Infinity, true), winMinPct: num(r, 'win_min_pct', `sim.bands[${i}]`, 0, 100), winMaxPct: num(r, 'win_max_pct', `sim.bands[${i}]`, 0, 100) };
    if (out.winMinPct > out.winMaxPct) bad(`sim.bands[${i}] の win_min_pct が win_max_pct より大きい`);
    return out;
  });
  return {
    sea: { widthM: pos(sea, 'width_m', 'sea'), heightM: pos(sea, 'height_m', 'sea'), moon: sea['moon'] as MoonPhase, durationS: pos(sea, 'duration_s', 'sea'), exitMarginM: pos(sea, 'exit_margin_m', 'sea'), sinkS: num(sea, 'sink_s', 'sea', 0) },
    player: {
      boatId: str(pl, 'boat_id', 'player'), torpedoId: str(pl, 'torpedo_id', 'player'), squadsMax: num(pl, 'squads_max', 'player', 1, 8, true), boatsPerSquad: num(pl, 'boats_per_squad', 'player', 1, 4, true), squadsStart: num(pl, 'squads_start', 'player', 1, 8, true),
      startXM: nums(pl, 'start_x_m', 'player'), startYM: num(pl, 'start_y_m', 'player', 0), startHeadingDeg: num(pl, 'start_heading_deg', 'player', 0, 360), columnGapM: pos(pl, 'column_gap_m', 'player'), followGainPerS: pos(pl, 'follow_gain_per_s', 'player'), followSlackM: num(pl, 'follow_slack_m', 'player', 0),
      fireAlignDeg: pos(pl, 'fire_align_deg', 'player'), aiExtinguishS: num(pl, 'ai_extinguish_s', 'player', 0), smokePool: num(pl, 'smoke_pool', 'player', 1, 256, true), rockets: raidRocketRuleFromData(READER, pl),
    },
    doctrines: {
      enabled: enabled as RaidDoctrineId[], withdrawSpeed01: num(po, 'withdraw_speed01', 'doctrines', 0, 1), attackWindowS: pos(po, 'attack_window_s', 'doctrines'), aimErrorFullDeg: num(po, 'aim_error_full_deg', 'doctrines', 0, 45), aimErrorSilentDeg: num(po, 'aim_error_silent_deg', 'doctrines', 0, 45),
      assault: { fireRangeM: pos(as, 'fire_range_m', 'doctrines.assault') },
      stealth: { standoffM: pos(st, 'standoff_m', 'doctrines.stealth'), arcStepDeg: num(st, 'arc_step_deg', 'doctrines.stealth', 1, 90), arriveDeg: num(st, 'arrive_deg', 'doctrines.stealth', 1, 90), arriveBandM: num(st, 'arrive_band_m', 'doctrines.stealth', 0), quietM: pos(st, 'quiet_m', 'doctrines.stealth'), silentSpeedFrac: num(st, 'silent_speed_frac', 'doctrines.stealth', 0.1, 1), fireRangeM: pos(st, 'fire_range_m', 'doctrines.stealth'), blownFireRangeM: pos(st, 'blown_fire_range_m', 'doctrines.stealth'), arriveAheadDeg: num(st, 'arrive_ahead_deg', 'doctrines.stealth', 0, 90), holdAheadM: num(st, 'hold_ahead_m', 'doctrines.stealth', 0), holdKeepDeg: num(st, 'hold_keep_deg', 'doctrines.stealth', 0, 89), holdRegripS: num(st, 'hold_regrip_s', 'doctrines.stealth', 0, 10), sideFlipCos: num(st, 'side_flip_cos', 'doctrines.stealth', 0, 1), sideFlipHoldS: num(st, 'side_flip_hold_s', 'doctrines.stealth', 0),
        circleKeepDeg: num(st, 'circle_keep_deg', 'doctrines.stealth', 0, 90), holdGainPerS: num(st, 'hold_gain_per_s', 'doctrines.stealth', 0.001, 1), runInTurnDeg: num(st, 'run_in_turn_deg', 'doctrines.stealth', 1, 180), waveSize: num(st, 'wave_size', 'doctrines.stealth', 1, 8, true),
        wavesMax: num(st, 'waves_max', 'doctrines.stealth', 1, 8, true), laneSpacingM: num(st, 'lane_spacing_m', 'doctrines.stealth', 0), separationM: num(st, 'separation_m', 'doctrines.stealth', 0), separationMps: num(st, 'separation_mps', 'doctrines.stealth', 0),
      },
      decoy: { orbitM: pos(de, 'orbit_m', 'doctrines.decoy'), orbitBandM: pos(de, 'orbit_band_m', 'doctrines.decoy'), orbitCorrectDeg: num(de, 'orbit_correct_deg', 'doctrines.decoy', 0, 89), loiterArcDeg: num(de, 'loiter_arc_deg', 'doctrines.decoy', 1, 90), zigzagDeg: num(de, 'zigzag_deg', 'doctrines.decoy', 0, 80), zigzagS: pos(de, 'zigzag_s', 'doctrines.decoy'), flashRevealM: num(de, 'flash_reveal_m', 'doctrines.decoy', 0), flashHoldS: num(de, 'flash_hold_s', 'doctrines.decoy', 0), attackWhenAlone: de['attack_when_alone'] as boolean, minBoats: num(de, 'min_boats', 'doctrines.decoy', 1, 4, true) },
      flank: { standoffM: pos(fk, 'standoff_m', 'doctrines.flank'), fireRangeM: pos(fk, 'fire_range_m', 'doctrines.flank'), envelopWaitMaxS: pos(fk, 'envelop_wait_max_s', 'doctrines.flank') },
      waves: { waveSize: num(wv, 'wave_size', 'doctrines.waves', 1, 8, true), standoffM: pos(wv, 'standoff_m', 'doctrines.waves'), frontFireRangeM: pos(wv, 'front_fire_range_m', 'doctrines.waves'), fireRangeM: pos(wv, 'fire_range_m', 'doctrines.waves'), intervalS: num(wv, 'interval_s', 'doctrines.waves', 0), frontLaneDeg: num(wv, 'front_lane_deg', 'doctrines.waves', 0, 90), spreadDeg: num(wv, 'spread_deg', 'doctrines.waves', 0, 150), crossDeg: num(wv, 'cross_deg', 'doctrines.waves', 0, 90), screenSmokeM: num(wv, 'screen_smoke_m', 'doctrines.waves', 0), keepDeg: num(wv, 'keep_deg', 'doctrines.waves', 0, 180), aimInsideFrac: num(wv, 'aim_inside_frac', 'doctrines.waves', 0.1, 1), minClosingFrac: num(wv, 'min_closing_frac', 'doctrines.waves', 0.05, 1) },
      auto: { decoyMinSquads: num(au, 'decoy_min_squads', 'doctrines.auto', 2, 99, true), assaultBelowS: num(au, 'assault_below_s', 'doctrines.auto', 0), envelopMinEscorts: num(au, 'envelop_min_escorts', 'doctrines.auto', 1, 99, true), wavesMinSquads: num(au, 'waves_min_squads', 'doctrines.auto', 2, 99, true), wavesMinFleetKt: num(au, 'waves_min_fleet_kt', 'doctrines.auto', 0), wavesMaxEscorts: num(au, 'waves_max_escorts', 'doctrines.auto', 0, 99, true), wavesCruiserFrom: num(au, 'waves_cruiser_from', 'doctrines.auto', 1, 99, true), wavesCruiserMaxEscorts: num(au, 'waves_cruiser_max_escorts', 'doctrines.auto', 0, 99, true), wavesMinLeftS: num(au, 'waves_min_left_s', 'doctrines.auto', 0), switchDetectedS: num(au, 'switch_detected_s', 'doctrines.auto', 0), switchTo: switchTo as RaidDoctrineId },
      deadline: { approachFactor: num(dl, 'approach_factor', 'doctrines.deadline', 1, 4), marginS: num(dl, 'margin_s', 'doctrines.deadline', 0) },
    },
    enemy: {
      start: { x: num(es, 'x_m', 'enemy.start', 0), y: num(es, 'y_m', 'enemy.start', 0), headingDeg: num(es, 'heading_deg', 'enemy.start', 0, 360) },
      jitter: { xM: num(ej, 'x_m', 'enemy.jitter', 0), yM: num(ej, 'y_m', 'enemy.jitter', 0), mirrorChance: num(ej, 'mirror_chance', 'enemy.jitter', 0, 1) },
      stationGainPerS: pos(en, 'station_gain_per_s', 'enemy'), stationSlackM: num(en, 'station_slack_m', 'enemy', 0), retargetRatio: num(en, 'retarget_ratio', 'enemy', 0, 1), turnAwayM: num(en, 'turn_away_m', 'enemy', 0), shellPool: num(en, 'shell_pool', 'enemy', 1, 256, true),
      openFireS,
      shipFire: {
        priorityGunIds: strs(sf, 'priority_gun_ids', 'enemy.ship_fire'), shellPool: num(sf, 'shell_pool', 'enemy.ship_fire', 1, 256, true),
        allyFloorRatio: num(sf, 'ally_floor_ratio', 'enemy.ship_fire', 0, 1), allyMainHits: hitsRange(sf, 'ally_main_hits', 'enemy.ship_fire'),
      },
      torpedoAttack: {
        shipIds: strs(ta, 'ship_ids', 'enemy.torpedo_attack'), torpedoId: str(ta, 'torpedo_id', 'enemy.torpedo_attack'), torpedoes: taTorpedoes, salvo: taSalvo, salvoGapS: num(ta, 'salvo_gap_s', 'enemy.torpedo_attack', 0),
        fireRangeM: pos(ta, 'fire_range_m', 'enemy.torpedo_attack'), spreadDeg: num(ta, 'spread_deg', 'enemy.torpedo_attack', 0, 30), aimErrorDeg: num(ta, 'aim_error_deg', 'enemy.torpedo_attack', 0, 45),
        tubeArcDeg: tubeArc(ta, 'tube_arc_deg', 'enemy.torpedo_attack'), tubePositions: tubePositions(ta, 'tube_positions', 'enemy.torpedo_attack'), hitsToSinkAlly: num(ta, 'hits_to_sink_ally', 'enemy.torpedo_attack', 1, 8, true),
      },
      air: raidAirRuleFromData(READER, en),
    },
    stages,
    endless: {
      detectionMultiplierAdd: num(el, 'detection_multiplier_add', 'endless', 0), detectionMultiplierMax: pos(el, 'detection_multiplier_max', 'endless'), fleetSpeedAddKt: num(el, 'fleet_speed_add_kt', 'endless', 0), fleetSpeedMaxKt: pos(el, 'fleet_speed_max_kt', 'endless'),
      zigzagSFactor: num(el, 'zigzag_s_factor', 'endless', 0.1, 1), zigzagSMin: pos(el, 'zigzag_s_min', 'endless'), defenseFactorAdd: num(el, 'torpedo_defense_factor_add', 'endless', 0), defenseFactorMax: pos(el, 'torpedo_defense_factor_max', 'endless'), hitsAdd: num(el, 'flagship_hits_add', 'endless', 0, 99, true),
      floatplanes: {
        sortiesAdd: num(el, 'floatplane_sorties_add', 'endless', 0, RAID_AIR_SORTIES_MAX, true), sortiesMax: num(el, 'floatplane_sorties_max', 'endless', 1, RAID_AIR_SORTIES_MAX, true),
        airborneEvery: num(el, 'floatplane_airborne_every', 'endless', 1, 99, true), airborneMax: num(el, 'floatplane_airborne_max', 'endless', 1, RAID_AIR_SORTIES_MAX, true),
      },
      ships: raidEndlessShipsFromData(READER, el),
    },
    allies: {
      destroyersMax: num(al, 'destroyers_max', 'allies', 0, 4, true), enemyId: str(al, 'enemy_id', 'allies'), torpedoId: str(al, 'torpedo_id', 'allies'), torpedoes: num(al, 'torpedoes', 'allies', 0, 16, true), torpedoRangeM: pos(al, 'torpedo_range_m', 'allies'), litTorpedoRangeM: pos(al, 'lit_torpedo_range_m', 'allies'), torpedoSpreadDeg: num(al, 'torpedo_spread_deg', 'allies', 0, 30),
      gunRangeM: pos(al, 'gun_range_m', 'allies'), sightM: pos(al, 'sight_m', 'allies'), holdRangeM: pos(al, 'hold_range_m', 'allies'), detectFactor: pos(al, 'detect_factor', 'allies'), startXM: nums(al, 'start_x_m', 'allies'), startYM: num(al, 'start_y_m', 'allies', 0), shellPool: num(al, 'shell_pool', 'allies', 1, 256, true), aimErrorDeg: num(al, 'aim_error_deg', 'allies', 0, 45),
      tubeArcDeg: tubeArc(al, 'tube_arc_deg', 'allies'), tubePositions: tubePositions(al, 'tube_positions', 'allies'), gunTargetIds: strs(al, 'gun_target_ids', 'allies'),
      refits: raidRefitsFromData(READER, al), fittings: raidFittingsFromData(READER, al),
    },
    damage: raidDamageFromData(READER, root),
    bands,
    simGear: gearRaw as string[],
    simEndless: raidEndlessSimFromData(READER, sim, num(pl, 'squads_max', 'player', 1, 8, true), num(al, 'destroyers_max', 'allies', 0, 4, true), RAID_DOCTRINE_IDS),
  };
}

/** 方針の語 → 番号（知らない語は例外。編成の画面と模擬が使う） */
export function raidDoctrineIndex(id: string): number {
  const i = (RAID_DOCTRINE_IDS as readonly string[]).indexOf(id);
  if (i < 0) throw new Error(`殴り込みの方針 ${id} は無い（${RAID_DOCTRINE_IDS.join(' / ')}）`);
  return i;
}

/**
 * n 面（1〜）の敵。手作りの面（1〜RAID_HANDMADE_STAGES）はそのまま（同じ物を返す）。その先（k＝n − 手作りの面の数）は最後の手作りの面に v0.10.4 S3 の伸び（core/raid-endless）:
 * 護衛は endless.steps の最初の min(k, steps) 個の変化（足す・替える）を当てた艦隊・旗艦の沈む本数は steps の hitsAdd の和 ＋ 尾（steps の後の k'）ごとに +hitsAdd（base は呼ぶ側が記録の値を渡す＝
 * hitsToSink が null の面のため）・見張りの倍率と艦隊の速さと魚雷への射撃の倍率は尾で足し算（上限まで）・之字運動の間は尾で掛け算（下限まで）・水上機は k で伸びる（v0.10.4 S2b。raidFloatplanesGrow）。
 * 魚雷への射撃の艦隊の合計の上限は口の数が要る＝systems/raid-setup が当てる
 */
export function raidStageRule(rules: RaidRules, n: number, recordHits: number): RaidStageRule {
  if (!(Number.isInteger(n) && n >= 1)) throw new Error(`殴り込みの面（${n}）は 1 以上の整数`);
  if (n <= rules.stages.length) return rules.stages[n - 1]!;
  const last = rules.stages[rules.stages.length - 1]!;
  const k = n - rules.stages.length;
  const e = rules.endless;
  const t = raidEndlessTailK(e.ships, k);
  return {
    ...last, id: n, nameJa: raidEndlessNameJa(e.ships, k), flagship: { enemyId: last.flagship.enemyId, hitsToSink: (last.flagship.hitsToSink ?? recordHits) + raidEndlessHitsAdd(e.ships, e.hitsAdd, k) },
    escorts: raidEndlessEscorts(last.escorts, e.ships.steps, k),
    fleetSpeedKt: Math.min(e.fleetSpeedMaxKt, last.fleetSpeedKt + e.fleetSpeedAddKt * t), zigzagS: Math.max(e.zigzagSMin, last.zigzagS * Math.pow(e.zigzagSFactor, t)),
    detectionMultiplier: Math.min(e.detectionMultiplierMax, last.detectionMultiplier + e.detectionMultiplierAdd * t), defenseFactor: Math.min(e.defenseFactorMax, last.defenseFactor + e.defenseFactorAdd * t),
    winMinPct: null, winMaxPct: null, floatplanes: raidFloatplanesGrow(last.floatplanes, k, e.floatplanes),
  };
}

/** v0.10.4 S3: n 面の名（手作りの面は data の name_ja・11 面からは endless.steps の名か「尾の名 +k'」。HUD と編成の画面の札） */
export function raidStageNameJa(rules: RaidRules, n: number): string {
  const H = rules.stages.length;
  return n >= 1 && n <= H ? rules.stages[n - 1]!.nameJa : raidEndlessNameJa(rules.endless.ships, n - H);
}
