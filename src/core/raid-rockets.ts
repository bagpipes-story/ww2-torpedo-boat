// 殴り込みの魚雷艇のロケット弾（v0.14.0。ユーザーの要望「あと一つあなたの方で考えてください」の 5 つ目の枠。5 インチの回転弾の 8 連装の発射機 Mk 50 を 2 基積んだ大戦末期の一部の PT の装備）の
// 値の形（data/raid.json の player.rockets）・1 夜の持ち物・読み書きの口。撃つ・飛ぶ・当たるの 1 ステップは core/raid-rocket-step。
// 何をする装備か: 隊が近くの護衛へ斉射し、当たった護衛の探照灯・星弾と、艇を撃つ砲（魚雷への射撃も）が suppress_s の間止まる＝寄り切るまでの砲火を減らす。護衛の船体も少し削る。旗艦は撃たない
// （勝ちは旗艦の撃沈だけ＝U-A11。ロケット弾は本数に数えない）。
// 買っていない夜（salvos 0）は持ち物が null＝乱数（seed+68）を引かず、世界は 1 ビットも同じ（検査は config/raid-fittings-data の V-G12）。形と範囲は V-G1（core/raid-data が呼ぶ。写しでも見る）。
// Phaser 非依存。確保は作る時だけ（艇 × 1 回の斉射の発の数の固定長）。
import type { RaidDataReader } from './raid-air-data';
import type { RaidWorld } from './raid-types';
import { SeededRng } from './rng';
import { createShells, type ShellState } from './shells';

type Rec = Record<string, unknown>;

/** 乱数の系列（出撃の seed に足す。core/raid-types の RAID_SEED_* の続き）: 弾の散らばり（1 発 2 回）。買った夜だけ引く */
export const RAID_SEED_BOAT_ROCKET = 68;
/** raid.json の player.rockets の鍵（core/raid-data の KEYS の続き） */
const RAID_ROCKET_KEYS = ['salvos', 'suppress_s', 'range_m', 'arc_deg', 'rounds', 'interval_s', 'cooldown_s', 'speed_mps', 'spread_m', 'damage', 'source'] as const;
/** 1 夜の斉射の数の上限（艇に積む数。斉射ごとに発射機を撃ち切る） */
export const RAID_ROCKET_SALVOS_MAX = 5;

export interface RaidRocketRule {
  /** 1 夜に 1 つの隊が撃てる斉射の数（0 は積んでいない） */
  readonly salvos: number;
  /** 当たった護衛の探照灯と砲が止まる実秒 */
  readonly suppressS: number;
  /** 撃つ距離 m（艇ごとに測る）と、艇首から左右へ撃てる角（度。発射機は艇首の両舷で前へ撃つ） */
  readonly rangeM: number;
  readonly arcDeg: number;
  /** 1 回の斉射で 1 隻が撃つ発の数と、1 発ごとの間（実秒）・次の斉射までの間（実秒。隊ごと） */
  readonly rounds: number;
  readonly intervalS: number;
  readonly cooldownS: number;
  /** 弾の速さ（game の m/秒）・散らばりの円の半径 m・1 発の被害（護衛の船体） */
  readonly speedMps: number;
  readonly spreadM: number;
  readonly damage: number;
}

/** player.rockets を読む */
export function raidRocketRuleFromData(R: RaidDataReader, player: Rec): RaidRocketRule {
  const P = 'player.rockets';
  const r = R.block(player, 'rockets', RAID_ROCKET_KEYS, P);
  const salvos = R.num(r, 'salvos', P, 0, RAID_ROCKET_SALVOS_MAX, true);
  const suppressS = R.num(r, 'suppress_s', P, 0, 60);
  if ((salvos > 0) !== (suppressS > 0)) R.bad(`${P} の salvos と suppress_s は両方 0 か両方正`);
  return {
    salvos, suppressS, rangeM: R.pos(r, 'range_m', P), arcDeg: R.num(r, 'arc_deg', P, 1, 180), rounds: R.num(r, 'rounds', P, 1, 16, true), intervalS: R.pos(r, 'interval_s', P), cooldownS: R.pos(r, 'cooldown_s', P),
    speedMps: R.pos(r, 'speed_mps', P), spreadM: R.num(r, 'spread_m', P, 0), damage: R.num(r, 'damage', P, 0),
  };
}

/** 出来事の口（core/raid-types の RaidFx が継ぐ。無くてもよい＝模擬と tests の偽物） */
export interface RaidRocketFx {
  /** 隊 squad が斉射を始めた（aim は一番前の艇が狙う艦の番号）・枠 slot（艇の unit × rounds ＋ 何発目か。RaidRockets の shells の番号）の 1 発が (x, y) から出た（deg は撃つ向き） */
  onRocketSalvo?(squad: number, aim: number): void;
  onRocketLaunch?(slot: number, x: number, y: number, deg: number): void;
  /** 艦 ship を狙った 1 発が着いた（hit＝船体に当たった）・艦 ship の灯と砲が隊 squad の 1 発で止まった（止まっている間の次の命中は呼ばない） */
  onRocketImpact?(ship: number, x: number, y: number, hit: boolean): void;
  onShipSuppressed?(ship: number, squad: number): void;
}

/** 1 夜の持ち物（買った夜だけ。RaidWorld の rockets） */
export interface RaidRockets {
  readonly rng: SeededRng;
  /** 艦ごと: 灯と砲が止まっている終わりの秒・飛んでいる斉射が着き終える秒（同じ艦へ重ねて撃たない） */
  readonly suppressedUntilS: Float64Array;
  readonly inboundUntilS: Float64Array;
  /** 隊ごと: 残りの斉射・次に撃てる秒・人が乗っている隊の求め（raidRocketCall が立て、次のステップが読んで消す）・人の機銃の閃光の終わりの秒（絵だけが読む） */
  readonly salvosLeft: Int8Array;
  readonly readyAtS: Float64Array;
  readonly called: Uint8Array;
  readonly gunUntilS: Float64Array;
  /** 艇ごと: 撃ちかけの残りの発・次の 1 発までの実秒・狙う艦（-1 は無し） */
  readonly roundsLeft: Int8Array;
  readonly timerS: Float64Array;
  readonly aim: Int16Array;
  /** 艇ごと: 撃った火で見つかる終わりの秒（絵が読む: この間の閃光は機銃の曳光弾を出さない＝raidRocketFlash） */
  readonly flashUntilS: Float64Array;
  /** 弾（艇 unit の枠は unit × rounds から rounds 個。gunIndex は狙った艦の番号） */
  readonly shells: ShellState[];
  /** 記録: 撃った斉射（隊ごとに 1）・発・命中・止めた回数 */
  salvosFired: number;
  launched: number;
  hits: number;
  suppressions: number;
}

/** 1 夜の持ち物を作る（買っていなければ null＝何も作らない） */
export function createRaidRockets(rule: RaidRocketRule, squads: number, boats: number, ships: number, seed: number): RaidRockets | null {
  if (rule.salvos === 0) return null;
  return {
    rng: new SeededRng((seed + RAID_SEED_BOAT_ROCKET) >>> 0), suppressedUntilS: new Float64Array(ships).fill(-Infinity), inboundUntilS: new Float64Array(ships).fill(-Infinity),
    salvosLeft: new Int8Array(squads).fill(rule.salvos), readyAtS: new Float64Array(squads), called: new Uint8Array(squads), gunUntilS: new Float64Array(squads).fill(-Infinity),
    roundsLeft: new Int8Array(boats), timerS: new Float64Array(boats), aim: new Int16Array(boats).fill(-1), flashUntilS: new Float64Array(boats).fill(-Infinity), shells: createShells(boats * rule.rounds),
    salvosFired: 0, launched: 0, hits: 0, suppressions: 0,
  };
}

/** 艦 ship の灯と砲がロケット弾で止まっているか（core/raid-enemy・raid-enemy-guns が読む。買っていない夜はいつも偽） */
export function raidShipSuppressed(w: RaidWorld, ship: number): boolean {
  return w.rockets !== null && w.rockets.suppressedUntilS[ship]! > w.nowS;
}

/**
 * 艇 u の閃光（RaidBoat.flashLeftS）がロケット弾の火だけか（systems/raid-mg-view が読む＝機銃を撃っていない艇から曳光弾を出さない）。人が機銃を撃っている隊は、斉射の途中でも偽
 * （［機銃］を押すとロケット弾も出る＝閃光の秒だけでは見分けられない）
 */
export function raidRocketFlash(w: RaidWorld, u: number): boolean {
  const rk = w.rockets;
  if (rk === null || rk.gunUntilS[w.boats[u]!.squad]! > w.nowS) return false;
  return w.boats[u]!.flashLeftS <= rk.flashUntilS[u]! - w.nowS + 0.05;
}

/**
 * 人が乗っている隊の求め（core/raid-manual が呼ぶ）: 魚雷を撃った時と［機銃］を押している間。決まりは 1 つ＝「自分が撃てば、ロケット弾も撃つ」（黙って寄る間に勝手に撃って見つからない）。
 * 撃つかは次のステップ（開戦の撃たない間・冷却・距離の内の護衛）が決め、撃てなければ捨てる。gunS は機銃の閃光の実秒（魚雷だけなら 0。raidRocketFlash が読む＝世界は変えない）
 */
export function raidRocketCall(w: RaidWorld, squad: number, gunS = 0): void {
  if (w.rockets === null) return;
  w.rockets.called[squad] = 1;
  if (gunS > 0) w.rockets.gunUntilS[squad] = w.nowS + gunS;
}
