// 殴り込みモードの夜の水上機（v0.10.4 S2。ユーザーの決め U-A12: 空母と艦載機は出さず、艦隊の戦艦・重巡の水上機が夜に照明弾と爆弾で隊を襲う）。
// 発進ごとに凍結の core/seaplane（任務の水上機の段階・照明弾・爆弾＝SeaplaneState と SeaplaneCheck）を 1 つずつ包む（core/seaplane-night・air-down・evac-hits と同じ包み方。凍結のファイルは触らない）。
// 流れ: 積む艦から発進（同時に飛ぶ数の上限・発進の間）→ 哨戒点まで patrol_from_s → 航跡の見える隊（隊長艇の速力帯が巡航か全速・ほかの機が狙っていない）のうち積む艦に一番近い隊を狙う →
// 凍結の段階のまま 接近（航跡が消えれば見失う）→ 照明弾 → 旋回 → 爆撃進路で爆弾を 1 発ずつ → 去る。凍結の 1 艇ぶんの結果（flare.lit・bomb.hit）は読まず、ここで全部の艇に当てる:
// 照明弾の光の中の艇の表（lit。艦は core/raid-enemy で flare_reveal_m まで見つけ、探照灯なしで照らした扱い）と、着弾の点の全部の艇の走査（core/evac-hits の形）。
// 狙っている隊の隊長艇が替われば機は新しい隊長艇に付き直す（相対の位置が列の間だけ跳ぶ＝既知の限り）・隊がいなくなれば中断して去る。積む艦が沈めば、まだ発進していない機と哨戒中の機は終わる。
// AI の隊は爆撃進路に入られると確率で針路を振ってかわす（core/raid-squads が core/raid-air-aa の raidAirDodge で読む。人が乗った隊・撃つ段の隊はかわさない）。
// 乱数: +62 爆弾の狙いの散布と艇の被害・+63 回避の判断（爆撃進路ごとに 1 回。人が乗っていても引く＝乗り換えで爆弾の狙いがずれない）。水上機のいない面は作らない＝1 ビットも同じ。Phaser 非依存・毎ステップ確保しない。
// v0.10.4 S2b（ユーザーの要望 2026-12-10「機銃の優先順位は水上機にしてください。近くに水上機来ても無視して敵艦の方に射撃してしまっているので」「水上機を撃てるようにお願いします」）:
// 人が乗った隊の［機銃］を押している間（aaSquad。core/raid-manual の raidManualGun が書き、systems/raid-battle が入力の消費ごとに離す）、隊の戦える艇がみな射程の内の最寄りの水上機へ撃つ
// （任務の対空と同じ core/aa-fire の stepAaFire: 1 発 0.5% ÷ 速力帯の散布・射程 650 m・艇首と艇尾の死角・発の間隔は艇の砲の組。弾倉は殴り込みに無い）。撃墜は凍結の core/air-down の downSeaplane。
// 乱数 +64（撃った 1 発に 1 回。押していなければ引かない＝模擬と AI の隊は引かない）。閃光で見つかる規則は今のまま（raidManualGun）。
import { createAaState, createAaTargets, type AaState, type AaTargets, type AntiAircraftParams } from './aa-fire';
import type { BoatState } from './boat-motion';
import type { AircraftPose } from './friendly';
import type { GunBatteryParams } from './gun-battery';
import { applyShellHit, pointNearBoat } from './gunnery';
import { stepAa } from './raid-air-aa';
import { stepRaidShipAa } from './raid-ship-aa';
import { RAID_FLAGSHIP, RAID_PH_ATTACK, RAID_SEED_AIR, RAID_SEED_AIR_AA, RAID_SEED_AIR_DODGE, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive, raidSinkBoat } from './raid-units';
import { SeededRng } from './rng';
import {
  SP_APPROACH, SP_DONE, SP_EV_FLARE, SP_EV_FOUND, SP_EV_LOST, SP_EV_RELEASE, SP_IDLE, SP_ORBIT, SP_PATROL, SP_RUN, cancelSeaplane, createSeaplaneState, stepSeaplane, stepSeaplaneTrigger,
  type SeaplaneCheck, type SeaplaneParams, type SeaplaneState,
} from './seaplane';
import { bearingDeg } from './ship-ai';
import { wrapDeg180, wrapDeg360 } from './units';

/** 1 夜の水上機の設定（systems/raid-setup が data の enemy.air と面の floatplanes から組む） */
export interface RaidAirSetup {
  /** 凍結の core/seaplane の値（任務と同じ式。flareRevealM は enemy.air.flare_reveal_m に替えた写し） */
  readonly plane: SeaplaneParams;
  /** 発進ごとの積む艦の番号（発進の順） */
  readonly sortieShips: readonly number[];
  readonly airborneMax: number;
  readonly firstLaunchS: number;
  readonly launchGapS: number;
  /** 照明弾の光の中の艇を艦が見つける距離の二乗 */
  readonly flareReveal2: number;
  readonly dodgeChance: number;
  readonly dodgeReactS: number;
  readonly dodgeTurnDeg: number;
  readonly dodgeHoldS: number;
  readonly dodgeSpeed01: number;
  /** v0.10.4 S2b: 対空（殴り込みの艇の砲＝boats.json の gun_battery と、任務と同じ hit_rate_model.json の anti_aircraft） */
  readonly gun: GunBatteryParams;
  readonly aa: AntiAircraftParams;
}

/** 見た目と出来事の口（Phaser の世界が w.air.fx に置く。模擬は null）。sortie は発進の番号 */
export interface RaidAirFx {
  onAirLaunch(sortie: number, ship: number): void;
  onAirFound(sortie: number, squad: number): void;
  onAirLost(sortie: number, squad: number): void;
  onFlare(sortie: number, x: number, y: number): void;
  onBombRelease(sortie: number, bomb: number, x: number, y: number): void;
  /** 着弾（hits は当たった艇の数。0 なら水柱） */
  onBombImpact(sortie: number, x: number, y: number, hits: number): void;
  /** 積む艦が沈み、まだ飛んでいない機 planes 機が終わった */
  onAirGrounded(ship: number, planes: number): void;
  /** v0.10.4 S2b: 隊 squad が爆撃進路に入られた（狙いを決めた瞬間＝乗っている隊なら「爆撃進路！ 転舵でかわせ」） */
  onAirRun(sortie: number, squad: number): void;
  /** v0.10.4 S2b: 乗っている隊の機銃が水上機を撃墜した（x, y は機の位置） */
  onAirDown(sortie: number, x: number, y: number): void;
}

/** 発進 1 つ（凍結の状態と材料を 1 夜に 1 回作る） */
export interface RaidAirSortie {
  readonly ship: number;
  readonly state: SeaplaneState;
  readonly check: SeaplaneCheck;
  launched: boolean;
  grounded: boolean;
  launchS: number;
  /** 狙っている隊（接近を始めた時に決める。無ければ -1） */
  squad: number;
}

export interface RaidAir {
  readonly setup: RaidAirSetup;
  readonly sorties: readonly RaidAirSortie[];
  /** このステップに照明弾の光の中にいる艇（unit の番号。味方の駆逐艦は 0 のまま） */
  readonly lit: Uint8Array;
  readonly rng: SeededRng;
  readonly dodgeRng: SeededRng;
  /** 隊ごとの回避: 反応までの実秒・振っている残りの実秒・振った針路（反応の瞬間に決める。NaN は未定） */
  readonly dodgeDelayS: Float64Array;
  readonly dodgeLeftS: Float64Array;
  readonly dodgeHeadingDeg: Float64Array;
  readonly shipGrounded: Uint8Array;
  fx: RaidAirFx | null;
  nextLaunchS: number;
  /** v0.10.4 S2b: 対空。押している隊（-1 は押していない）・艇ごとの射撃の状態（target は targets の枠）・飛んでいる機の枠（idx は発進の番号）・乱数 +64 */
  aaSquad: number;
  readonly aaStates: readonly AaState[];
  readonly targets: AaTargets;
  readonly aaRng: SeededRng;
  readonly pose: AircraftPose;
  /** 記録: 発進・照明弾・投下した爆弾・艇に当たった爆弾・当たった艇の延べ・爆弾で沈んだ艇・爆撃進路・回避した進路・飛べずに終わった機 */
  launched: number;
  flares: number;
  bombsDropped: number;
  bombsHitting: number;
  boatHits: number;
  boatsSunk: number;
  runs: number;
  dodges: number;
  grounded: number;
  /** v0.10.4 S2b: 機へ撃った発・撃墜した機 */
  aaRounds: number;
  downed: number;
}

export function createRaidAir(setup: RaidAirSetup, units: number, squads: number, ships: number, seed: number): RaidAir {
  const sorties = setup.sortieShips.map((ship): RaidAirSortie => ({
    ship, state: createSeaplaneState(setup.plane), launched: false, grounded: false, launchS: 0, squad: -1,
    check: { boat: { x: 0, y: 0, headingDeg: 0, speedMps: 0 }, targetX: 0, targetY: 0, wake: false, stormInside: false, friendlyLive: false, busy: false, blocked: false, boatSinking: false, timeS: 0, shellsFired: 0, forceTrigger: false, forceSeen: false },
  }));
  return {
    setup, sorties, lit: new Uint8Array(units), rng: new SeededRng((seed + RAID_SEED_AIR) >>> 0), dodgeRng: new SeededRng((seed + RAID_SEED_AIR_DODGE) >>> 0),
    dodgeDelayS: new Float64Array(squads), dodgeLeftS: new Float64Array(squads), dodgeHeadingDeg: new Float64Array(squads).fill(NaN), shipGrounded: new Uint8Array(ships), fx: null, nextLaunchS: setup.firstLaunchS,
    aaSquad: -1, aaStates: Array.from({ length: units }, () => createAaState(setup.gun)), targets: createAaTargets(), aaRng: new SeededRng((seed + RAID_SEED_AIR_AA) >>> 0), pose: { dx: 0, dy: 0, headingDeg: 0, alpha: 0 },
    launched: 0, flares: 0, bombsDropped: 0, bombsHitting: 0, boatHits: 0, boatsSunk: 0, runs: 0, dodges: 0, grounded: 0, aaRounds: 0, downed: 0,
  };
}

/** 隊の戦える隊長艇（無ければ null） */
export function leaderOf(sq: RaidSquad): RaidBoat | null {
  if (sq.leader < 0) return null;
  const b = sq.boats[sq.leader]!;
  return raidBoatActive(b) ? b : null;
}

function wakeOf(b: RaidBoat): boolean {
  return b.band === 'cruise' || b.band === 'full';
}

/** 接近〜爆撃進路の途中（隊を狙っている） */
function hunting(s: SeaplaneState): boolean {
  return s.phase >= SP_APPROACH && s.phase <= SP_RUN;
}

/** 飛んでいる機（発進して終わっていない） */
export function raidAirborne(air: RaidAir): number {
  let n = 0;
  for (let i = 0; i < air.sorties.length; i++) {
    const o = air.sorties[i]!;
    if (o.launched && o.state.phase !== SP_DONE) n++;
  }
  return n;
}

/** 狙う隊: 航跡が見えていて、ほかの機が狙っていない隊のうち積む艦に一番近い隊（同じなら番号の小さい隊）。無ければ -1 */
function pickSquad(w: RaidWorld, air: RaidAir, from: BoatState): number {
  let best = -1;
  let best2 = Infinity;
  for (let q = 0; q < w.squads.length; q++) {
    const lead = leaderOf(w.squads[q]!);
    if (lead === null || !wakeOf(lead)) continue;
    let taken = false;
    for (let i = 0; i < air.sorties.length; i++) {
      const o = air.sorties[i]!;
      if (o.launched && o.squad === q && hunting(o.state)) taken = true;
    }
    if (taken) continue;
    const dx = lead.state.x - from.x;
    const dy = lead.state.y - from.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best2) {
      best2 = d2;
      best = q;
    }
  }
  return best;
}

/** 回避の時計（反応の瞬間に旗艦から離れる側へ dodge_turn_deg 振った針路を決める） */
function tickDodges(w: RaidWorld, air: RaidAir, realDt: number): void {
  const su = air.setup;
  for (let q = 0; q < w.squads.length; q++) {
    if (!(air.dodgeLeftS[q]! > 0)) continue;
    if (air.dodgeDelayS[q]! > 0) {
      air.dodgeDelayS[q]! -= realDt;
      if (air.dodgeDelayS[q]! > 0) continue;
      const lead = leaderOf(w.squads[q]!);
      if (lead === null) {
        air.dodgeLeftS[q] = 0;
        continue;
      }
      const flag = w.ships[RAID_FLAGSHIP]!.state;
      const rel = wrapDeg180(bearingDeg(lead.state.x, lead.state.y, flag.x, flag.y) - lead.state.headingDeg);
      air.dodgeHeadingDeg[q] = wrapDeg360(lead.state.headingDeg + (rel > 0 ? -1 : 1) * su.dodgeTurnDeg);
    } else {
      air.dodgeLeftS[q]! -= realDt;
    }
  }
}

/** 積む艦が沈んだ: まだ発進していない機と哨戒中（IDLE・PATROL）の機は終わる（攻撃中の機は攻撃を終える） */
function groundSunkShips(w: RaidWorld, air: RaidAir): void {
  for (let k = 0; k < w.ships.length; k++) {
    if (air.shipGrounded[k] === 1 || !w.ships[k]!.sinking) continue;
    air.shipGrounded[k] = 1;
    let n = 0;
    for (let i = 0; i < air.sorties.length; i++) {
      const o = air.sorties[i]!;
      if (o.ship !== k) continue;
      if (!o.launched) {
        if (!o.grounded) {
          o.grounded = true;
          n++;
        }
      } else if (o.state.phase === SP_IDLE || o.state.phase === SP_PATROL) {
        o.state.phase = SP_DONE;
        n++;
      }
    }
    if (n > 0) {
      air.grounded += n;
      air.fx?.onAirGrounded(k, n);
    }
  }
}

/** 着弾: 戦える全部の艇を番号の順に走査（core/evac-hits と同じ形。当たりは任務の爆弾の半長・半幅＋爆風）。味方の駆逐艦と艦には当たらない */
function bombImpact(w: RaidWorld, air: RaidAir, sortie: number, x: number, y: number): void {
  const p = air.setup.plane;
  let hits = 0;
  for (let i = 0; i < w.boats.length; i++) {
    const b = w.boats[i]!;
    if (!raidBoatActive(b) || !pointNearBoat(x, y, b.state, p.boatHalfLengthM, p.bombHitRadiusM)) continue;
    hits++;
    if (applyShellHit(b.damage, p.bombHit, w.setup.damage, air.rng, w.scratch.hit).destroyed) {
      air.boatsSunk++;
      raidSinkBoat(w, b);
    }
  }
  air.boatHits += hits;
  if (hits > 0) air.bombsHitting++;
  air.fx?.onBombImpact(sortie, x, y, hits);
}

/** 爆撃進路に入られた: 回避の判断（1 回引く）。人が乗った隊と撃つ段の隊はかわさない */
function onRun(w: RaidWorld, air: RaidAir, sortie: number, q: number): void {
  const roll = air.dodgeRng.next();
  air.runs++;
  if (q < 0) return;
  air.fx?.onAirRun(sortie, q);
  const sq = w.squads[q]!;
  if (sq.manual || sq.phase === RAID_PH_ATTACK || roll >= air.setup.dodgeChance) return;
  air.dodgeDelayS[q] = air.setup.dodgeReactS;
  air.dodgeLeftS[q] = air.setup.dodgeHoldS;
  air.dodgeHeadingDeg[q] = NaN;
  air.dodges++;
}

/** 発進 i の 1 ステップ（狙いの隊を材料に写し → 凍結の開始条件 → 凍結の段階 → 出来事と着弾） */
function stepSortie(w: RaidWorld, air: RaidAir, i: number, realDt: number): void {
  const o = air.sorties[i]!;
  const s = o.state;
  const c = o.check;
  const p = air.setup.plane;
  const ship = w.ships[o.ship]!.state;
  c.targetX = ship.x;
  c.targetY = ship.y;
  c.timeS = w.nowS - o.launchS;
  let cand = -1;
  if (s.phase === SP_IDLE || (s.phase === SP_PATROL && s.timerS <= 0)) {
    cand = pickSquad(w, air, ship);
    if (cand >= 0) c.boat = leaderOf(w.squads[cand]!)!.state;
    c.wake = cand >= 0;
  } else if (hunting(s)) {
    const lead = leaderOf(w.squads[o.squad]!);
    if (lead === null) cancelSeaplane(s, p);
    else {
      c.boat = lead.state;
      c.wake = wakeOf(lead);
    }
  }
  if (stepSeaplaneTrigger(s, c, p, realDt)) o.squad = cand;
  const prev = s.phase;
  const bombs = s.ordnance.bombs;
  let mask = 0;
  for (let k = 0; k < bombs.length; k++) if (bombs[k]!.active) mask |= 1 << k;
  const ev = stepSeaplane(s, p, c, air.rng, realDt);
  if (prev === SP_ORBIT && s.phase === SP_RUN) onRun(w, air, i, o.squad);
  if (ev & SP_EV_FOUND) air.fx?.onAirFound(i, o.squad);
  if (ev & SP_EV_LOST) air.fx?.onAirLost(i, o.squad);
  if (ev & SP_EV_FLARE) {
    air.flares++;
    air.fx?.onFlare(i, s.ordnance.flare.x, s.ordnance.flare.y);
  }
  if (ev & SP_EV_RELEASE) {
    const k = s.ordnance.bombsDropped - 1;
    air.bombsDropped++;
    air.fx?.onBombRelease(i, k, bombs[k]!.fromX, bombs[k]!.fromY);
  }
  for (let k = 0; k < bombs.length; k++) if (mask & (1 << k) && !bombs[k]!.active) bombImpact(w, air, i, bombs[k]!.aimX, bombs[k]!.aimY);
}

/** 照明弾の光の中の艇の表を作り直す（燃えている照明弾の半径の内の戦える艇） */
function refreshLit(w: RaidWorld, air: RaidAir): void {
  air.lit.fill(0);
  const r2 = air.setup.plane.flareRadius2;
  for (let i = 0; i < air.sorties.length; i++) {
    const o = air.sorties[i]!;
    if (!o.launched) continue;
    const f = o.state.ordnance.flare;
    if (!(f.leftS > 0)) continue;
    for (let k = 0; k < w.boats.length; k++) {
      const b = w.boats[k]!;
      if (!raidBoatActive(b)) continue;
      const dx = b.state.x - f.x;
      const dy = b.state.y - f.y;
      if (dx * dx + dy * dy <= r2) air.lit[b.unit] = 1;
    }
  }
}

/** 水上機の 1 ステップ（realDt は実秒＝凍結の core の体感の秒）。味方の駆逐艦の後・敵の艦隊の前に呼ぶ（照明弾の表が同じステップの見張りに効く） */
export function stepRaidAir(w: RaidWorld, realDt: number): void {
  const air = w.air!;
  const su = air.setup;
  tickDodges(w, air, realDt);
  groundSunkShips(w, air);
  if (w.nowS >= air.nextLaunchS && raidAirborne(air) < su.airborneMax) {
    for (let i = 0; i < air.sorties.length; i++) {
      const o = air.sorties[i]!;
      if (o.launched || o.grounded) continue;
      o.launched = true;
      o.launchS = w.nowS;
      air.launched++;
      air.nextLaunchS = w.nowS + su.launchGapS;
      air.fx?.onAirLaunch(i, o.ship);
      break;
    }
  }
  for (let i = 0; i < air.sorties.length; i++) if (air.sorties[i]!.launched) stepSortie(w, air, i, realDt);
  stepAa(w, air, realDt);
  stepRaidShipAa(w, air, realDt); // v0.13.9: 重巡の VT 信管（買っていなければ何もしない。乗っている隊の機銃の後）
  refreshLit(w, air);
}
