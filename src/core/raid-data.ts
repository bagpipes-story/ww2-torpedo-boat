// 殴り込みモード（v0.10.0 S0。data/raid.json。CLAUDE.md §2「殴り込みモード」）の data の形の検査（V-G1）と読み出し。Phaser 非依存・起動時に 1 回だけ。
// 名前の注: core/sortie の RaidParams・RAID_* は「港内空襲」（v0.4.0）。殴り込みの型はこのファイルと core/raid-*.ts の Raid〜（RaidRules・RaidSetup・RaidWorld…）で、sortie の物は読まない。
// ほかの記録（艇・魚雷・艦）との突き合わせ（V-G2〜V-G6）は config/raid-data。例外は鍵を名指す日本語（ほかの *-data と同じ作法）。
import { isMoonPhase, type MoonPhase } from './visibility';

/** 方針の番号（隊の policy と role。data の enabled の語と同じ順）。4 は v0.10.1 の包囲連携の予約（data の reserved。v0.10.0 の検査は enabled に入れさせない） */
export const RAID_POLICY_ASSAULT = 0;
export const RAID_POLICY_STEALTH = 1;
export const RAID_POLICY_DECOY = 2;
export const RAID_POLICY_AUTO = 3;
export const RAID_POLICY_ENVELOP = 4;
export const RAID_POLICY_IDS = ['assault', 'stealth', 'decoy', 'auto'] as const;
export const RAID_POLICY_RESERVED = ['envelop'] as const;
export type RaidPolicyId = (typeof RAID_POLICY_IDS)[number];

export interface RaidStation { readonly bearingDeg: number; readonly rangeM: number }
export interface RaidEscortRule { readonly enemyId: string; readonly station: RaidStation }
export interface RaidBand { readonly id: string; readonly squads: number; readonly destroyers: number; readonly winMinPct: number; readonly winMaxPct: number }

/** data/raid.json の値（単位は data のまま: m・度・実秒・kt）。艇・魚雷・艦の値は入っていない（config/raid-data と systems/raid-setup が記録から足す） */
export interface RaidRules {
  readonly sea: { readonly widthM: number; readonly heightM: number; readonly moon: MoonPhase; readonly durationS: number; readonly exitMarginM: number; readonly sinkS: number };
  readonly player: {
    readonly boatId: string; readonly torpedoId: string; readonly squadsMax: number; readonly boatsPerSquad: number; readonly squadsStart: number;
    readonly startXM: readonly number[]; readonly startYM: number; readonly startHeadingDeg: number; readonly columnGapM: number; readonly followGainPerS: number; readonly followSlackM: number;
    readonly fireAlignDeg: number; readonly aiExtinguishS: number; readonly smokePool: number;
  };
  readonly policies: {
    readonly enabled: readonly RaidPolicyId[]; readonly withdrawSpeed01: number; readonly attackWindowS: number; readonly aimErrorFullDeg: number; readonly aimErrorSilentDeg: number;
    readonly assault: { readonly fireRangeM: number };
    readonly stealth: { readonly standoffM: number; readonly arcStepDeg: number; readonly arriveDeg: number; readonly arriveBandM: number; readonly quietM: number; readonly silentSpeedFrac: number; readonly fireRangeM: number; readonly blownFireRangeM: number; readonly sideReviewS: number; readonly waveSize: number };
    readonly decoy: { readonly orbitM: number; readonly orbitBandM: number; readonly orbitCorrectDeg: number; readonly loiterArcDeg: number; readonly zigzagDeg: number; readonly zigzagS: number; readonly flashRevealM: number; readonly flashHoldS: number; readonly attackWhenAlone: boolean; readonly minBoats: number };
    readonly auto: { readonly decoyMinSquads: number };
  };
  readonly enemy: {
    readonly fleetSpeedKt: number; readonly zigzagDeg: number; readonly zigzagS: number; readonly detectionMultiplier: number; readonly turnAwayM: number; readonly start: { readonly x: number; readonly y: number; readonly headingDeg: number };
    readonly jitter: { readonly xM: number; readonly yM: number; readonly mirrorChance: number };
    readonly flagship: { readonly enemyId: string; readonly hitsToSink: number | null };
    readonly escorts: readonly RaidEscortRule[];
    readonly stationGainPerS: number; readonly stationSlackM: number; readonly retargetRatio: number; readonly engagedLookoutFactor: number; readonly shellPool: number;
  };
  readonly allies: {
    readonly destroyersMax: number; readonly enemyId: string; readonly torpedoId: string; readonly torpedoes: number; readonly torpedoRangeM: number; readonly torpedoSpreadDeg: number;
    readonly gunRangeM: number; readonly sightM: number; readonly holdRangeM: number; readonly detectFactor: number; readonly startXM: readonly number[]; readonly startYM: number; readonly shellPool: number; readonly aimErrorDeg: number;
  };
  readonly bands: readonly RaidBand[];
}

type Rec = Record<string, unknown>;
const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 鍵の表（V-G1: ちょうどこれ。source は design で始まる文） */
const KEYS = {
  root: ['$schema_note', 'version', 'sea', 'player', 'policies', 'enemy', 'allies', 'sim'],
  sea: ['width_m', 'height_m', 'moon', 'duration_s', 'exit_margin_m', 'sink_s', 'source'],
  player: ['boat_id', 'torpedo_id', 'squads_max', 'boats_per_squad', 'squads_start', 'start_x_m', 'start_y_m', 'start_heading_deg', 'column_gap_m', 'follow_gain_per_s', 'follow_slack_m', 'fire_align_deg', 'ai_extinguish_s', 'smoke_pool', 'source'],
  policies: ['enabled', 'reserved', 'withdraw_speed01', 'attack_window_s', 'aim_error_full_deg', 'aim_error_silent_deg', 'assault', 'stealth', 'decoy', 'auto', 'source'],
  assault: ['fire_range_m', 'source'],
  stealth: ['standoff_m', 'arc_step_deg', 'arrive_deg', 'arrive_band_m', 'quiet_m', 'silent_speed_frac', 'fire_range_m', 'blown_fire_range_m', 'side_review_s', 'wave_size', 'source'],
  decoy: ['orbit_m', 'orbit_band_m', 'orbit_correct_deg', 'loiter_arc_deg', 'zigzag_deg', 'zigzag_s', 'flash_reveal_m', 'flash_hold_s', 'attack_when_alone', 'min_boats', 'source'],
  auto: ['decoy_min_squads', 'source'],
  enemy: ['fleet_speed_kt', 'zigzag_deg', 'zigzag_s', 'detection_multiplier', 'turn_away_m', 'start', 'jitter', 'flagship', 'escorts', 'station_gain_per_s', 'station_slack_m', 'targeting', 'shell_pool', 'source'],
  allies: ['destroyers_max', 'enemy_id', 'torpedo_id', 'torpedoes', 'torpedo_range_m', 'torpedo_spread_deg', 'gun_range_m', 'sight_m', 'hold_range_m', 'detect_factor', 'start_x_m', 'start_y_m', 'shell_pool', 'aim_error_deg', 'source'],
  sim: ['bands', 'source'],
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

/** V-G1: 形（鍵はちょうど表のとおり・数の範囲・方針の語）。通れば値を camelCase で返す */
export function raidRulesFromData(raw: unknown): RaidRules {
  if (!isObj(raw)) return bad('記録が無い');
  const root = block({ root: raw }, 'root', KEYS.root, 'raid');
  const sea = block(root, 'sea', KEYS.sea, 'sea');
  if (!isMoonPhase(sea['moon'])) bad('sea.moon は dark / half / full / day');
  const pl = block(root, 'player', KEYS.player, 'player');
  const po = block(root, 'policies', KEYS.policies, 'policies');
  const enabled = po['enabled'];
  if (!(Array.isArray(enabled) && enabled.length > 0 && enabled.every((x) => (RAID_POLICY_IDS as readonly unknown[]).includes(x)) && new Set(enabled).size === enabled.length)) bad(`policies.enabled は ${RAID_POLICY_IDS.join(' / ')} の重ならない並び（包囲連携 envelop は v0.10.1）`);
  const reserved = po['reserved'];
  if (!(Array.isArray(reserved) && reserved.every((x) => (RAID_POLICY_RESERVED as readonly unknown[]).includes(x)))) bad(`policies.reserved は ${RAID_POLICY_RESERVED.join(' / ')} だけ`);
  const as = block(po, 'assault', KEYS.assault, 'policies.assault');
  const st = block(po, 'stealth', KEYS.stealth, 'policies.stealth');
  const de = block(po, 'decoy', KEYS.decoy, 'policies.decoy');
  const au = block(po, 'auto', KEYS.auto, 'policies.auto');
  if (typeof de['attack_when_alone'] !== 'boolean') bad('policies.decoy.attack_when_alone は真偽');
  const en = block(root, 'enemy', KEYS.enemy, 'enemy');
  const es = block(en, 'start', ['x_m', 'y_m', 'heading_deg'], 'enemy.start');
  const ej = block(en, 'jitter', ['x_m', 'y_m', 'mirror_chance'], 'enemy.jitter');
  const fl = block(en, 'flagship', ['enemy_id', 'torpedo_hits_to_sink'], 'enemy.flagship');
  const tg = block(en, 'targeting', ['retarget_ratio', 'engaged_lookout_factor'], 'enemy.targeting');
  const escortsRaw = en['escorts'];
  if (!Array.isArray(escortsRaw)) return bad('enemy.escorts は配列');
  const escorts = escortsRaw.map((e, i): RaidEscortRule => {
    const r = block({ e }, 'e', ['enemy_id', 'station'], `enemy.escorts[${i}]`);
    const s = block(r, 'station', ['bearing_deg', 'range_m'], `enemy.escorts[${i}].station`);
    return { enemyId: str(r, 'enemy_id', `enemy.escorts[${i}]`), station: { bearingDeg: num(s, 'bearing_deg', `enemy.escorts[${i}].station`, 0, 360), rangeM: pos(s, 'range_m', `enemy.escorts[${i}].station`) } };
  });
  const al = block(root, 'allies', KEYS.allies, 'allies');
  const sim = block(root, 'sim', KEYS.sim, 'sim');
  const bandsRaw = sim['bands'];
  if (!(Array.isArray(bandsRaw) && bandsRaw.length > 0)) return bad('sim.bands は 1 つ以上');
  const bands = bandsRaw.map((b, i): RaidBand => {
    const r = block({ b }, 'b', ['id', 'squads', 'destroyers', 'win_min_pct', 'win_max_pct'], `sim.bands[${i}]`);
    const out = { id: str(r, 'id', `sim.bands[${i}]`), squads: num(r, 'squads', `sim.bands[${i}]`, 1, Infinity, true), destroyers: num(r, 'destroyers', `sim.bands[${i}]`, 0, Infinity, true), winMinPct: num(r, 'win_min_pct', `sim.bands[${i}]`, 0, 100), winMaxPct: num(r, 'win_max_pct', `sim.bands[${i}]`, 0, 100) };
    if (out.winMinPct > out.winMaxPct) bad(`sim.bands[${i}] の win_min_pct が win_max_pct より大きい`);
    return out;
  });
  const hits = fl['torpedo_hits_to_sink'];
  if (!(hits === null || (typeof hits === 'number' && Number.isInteger(hits) && hits >= 1))) bad('enemy.flagship.torpedo_hits_to_sink は null（記録の値）か 1 以上の整数');
  return {
    sea: { widthM: pos(sea, 'width_m', 'sea'), heightM: pos(sea, 'height_m', 'sea'), moon: sea['moon'] as MoonPhase, durationS: pos(sea, 'duration_s', 'sea'), exitMarginM: pos(sea, 'exit_margin_m', 'sea'), sinkS: num(sea, 'sink_s', 'sea', 0) },
    player: {
      boatId: str(pl, 'boat_id', 'player'), torpedoId: str(pl, 'torpedo_id', 'player'), squadsMax: num(pl, 'squads_max', 'player', 1, 8, true), boatsPerSquad: num(pl, 'boats_per_squad', 'player', 1, 4, true), squadsStart: num(pl, 'squads_start', 'player', 1, 8, true),
      startXM: nums(pl, 'start_x_m', 'player'), startYM: num(pl, 'start_y_m', 'player', 0), startHeadingDeg: num(pl, 'start_heading_deg', 'player', 0, 360), columnGapM: pos(pl, 'column_gap_m', 'player'), followGainPerS: pos(pl, 'follow_gain_per_s', 'player'), followSlackM: num(pl, 'follow_slack_m', 'player', 0),
      fireAlignDeg: pos(pl, 'fire_align_deg', 'player'), aiExtinguishS: num(pl, 'ai_extinguish_s', 'player', 0), smokePool: num(pl, 'smoke_pool', 'player', 1, 256, true),
    },
    policies: {
      enabled: enabled as RaidPolicyId[], withdrawSpeed01: num(po, 'withdraw_speed01', 'policies', 0, 1), attackWindowS: pos(po, 'attack_window_s', 'policies'), aimErrorFullDeg: num(po, 'aim_error_full_deg', 'policies', 0, 45), aimErrorSilentDeg: num(po, 'aim_error_silent_deg', 'policies', 0, 45),
      assault: { fireRangeM: pos(as, 'fire_range_m', 'policies.assault') },
      stealth: { standoffM: pos(st, 'standoff_m', 'policies.stealth'), arcStepDeg: num(st, 'arc_step_deg', 'policies.stealth', 1, 90), arriveDeg: num(st, 'arrive_deg', 'policies.stealth', 1, 90), arriveBandM: num(st, 'arrive_band_m', 'policies.stealth', 0), quietM: pos(st, 'quiet_m', 'policies.stealth'), silentSpeedFrac: num(st, 'silent_speed_frac', 'policies.stealth', 0.1, 1), fireRangeM: pos(st, 'fire_range_m', 'policies.stealth'), blownFireRangeM: pos(st, 'blown_fire_range_m', 'policies.stealth'), sideReviewS: pos(st, 'side_review_s', 'policies.stealth'), waveSize: num(st, 'wave_size', 'policies.stealth', 1, 8, true) },
      decoy: { orbitM: pos(de, 'orbit_m', 'policies.decoy'), orbitBandM: pos(de, 'orbit_band_m', 'policies.decoy'), orbitCorrectDeg: num(de, 'orbit_correct_deg', 'policies.decoy', 0, 89), loiterArcDeg: num(de, 'loiter_arc_deg', 'policies.decoy', 1, 90), zigzagDeg: num(de, 'zigzag_deg', 'policies.decoy', 0, 80), zigzagS: pos(de, 'zigzag_s', 'policies.decoy'), flashRevealM: num(de, 'flash_reveal_m', 'policies.decoy', 0), flashHoldS: num(de, 'flash_hold_s', 'policies.decoy', 0), attackWhenAlone: de['attack_when_alone'] as boolean, minBoats: num(de, 'min_boats', 'policies.decoy', 1, 4, true) },
      auto: { decoyMinSquads: num(au, 'decoy_min_squads', 'policies.auto', 2, 99, true) },
    },
    enemy: {
      fleetSpeedKt: pos(en, 'fleet_speed_kt', 'enemy'), zigzagDeg: num(en, 'zigzag_deg', 'enemy', 0, 60), zigzagS: pos(en, 'zigzag_s', 'enemy'), detectionMultiplier: pos(en, 'detection_multiplier', 'enemy'), turnAwayM: num(en, 'turn_away_m', 'enemy', 0), start: { x: num(es, 'x_m', 'enemy.start', 0), y: num(es, 'y_m', 'enemy.start', 0), headingDeg: num(es, 'heading_deg', 'enemy.start', 0, 360) },
      jitter: { xM: num(ej, 'x_m', 'enemy.jitter', 0), yM: num(ej, 'y_m', 'enemy.jitter', 0), mirrorChance: num(ej, 'mirror_chance', 'enemy.jitter', 0, 1) },
      flagship: { enemyId: str(fl, 'enemy_id', 'enemy.flagship'), hitsToSink: hits as number | null }, escorts,
      stationGainPerS: pos(en, 'station_gain_per_s', 'enemy'), stationSlackM: num(en, 'station_slack_m', 'enemy', 0), retargetRatio: num(tg, 'retarget_ratio', 'enemy.targeting', 0, 1), engagedLookoutFactor: num(tg, 'engaged_lookout_factor', 'enemy.targeting', 0, 1), shellPool: num(en, 'shell_pool', 'enemy', 1, 256, true),
    },
    allies: {
      destroyersMax: num(al, 'destroyers_max', 'allies', 0, 4, true), enemyId: str(al, 'enemy_id', 'allies'), torpedoId: str(al, 'torpedo_id', 'allies'), torpedoes: num(al, 'torpedoes', 'allies', 0, 16, true), torpedoRangeM: pos(al, 'torpedo_range_m', 'allies'), torpedoSpreadDeg: num(al, 'torpedo_spread_deg', 'allies', 0, 30),
      gunRangeM: pos(al, 'gun_range_m', 'allies'), sightM: pos(al, 'sight_m', 'allies'), holdRangeM: pos(al, 'hold_range_m', 'allies'), detectFactor: pos(al, 'detect_factor', 'allies'), startXM: nums(al, 'start_x_m', 'allies'), startYM: num(al, 'start_y_m', 'allies', 0), shellPool: num(al, 'shell_pool', 'allies', 1, 256, true), aimErrorDeg: num(al, 'aim_error_deg', 'allies', 0, 45),
    },
    bands,
  };
}

/** 方針の語 → 番号（enabled に無い語は例外。編成の画面と模擬が使う） */
export function raidPolicyIndex(rules: RaidRules, id: string): number {
  const i = (RAID_POLICY_IDS as readonly string[]).indexOf(id);
  if (i < 0 || !rules.policies.enabled.includes(id as RaidPolicyId)) throw new Error(`殴り込みの方針 ${id} は無い（${rules.policies.enabled.join(' / ')}。包囲連携は v0.10.1）`);
  return i;
}
