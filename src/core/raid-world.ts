// 殴り込みモード（v0.10.0 S0）の世界: createRaidWorld（1 夜に 1 回だけ確保: 艇 12・味方の駆逐艦 2・艦・魚雷のプール・煙・弾＝編成の上限の固定長）と stepRaidWorld（固定ステップ 1 回）。
// 1 ステップの順（tests/raid-world が固定する）: 時計 → 全体方針（役の割り振り）→ 隊（役の動き・艇・斉射・煙幕）→ 味方の駆逐艦 → 敵の艦隊（見つける・目標・AI・魚雷への射撃・探照灯・砲）→ 魚雷（走る・当たる）→ 決着。
// 模擬（core/raid-sim）も後の段の Phaser の世界も同じ stepRaidWorld を呼ぶ（世界は fx に見た目と音の口を渡す。人の操縦は core/raid-units の raidSetManual と隊の manualInput）。
// 決着: 旗艦が沈み始めれば勝ち・夜明け（duration_s）・撃てる魚雷が無くなり走る魚雷も決着すれば負け（隊がみな沈んでいれば全滅）。Phaser 非依存。毎ステップは確保しない。
// v0.10.1 IP2（ユーザーの要望 2026-12-05「実際に敵艦と距離詰めると主砲、副砲、敵の駆逐艦の魚雷から集中砲火浴びると思うんだよね」）: 味方の駆逐艦がいる夜（split）だけ、艦の砲を組に分け（core/raid-enemy-guns）、
//   護衛が雷撃し（core/raid-enemy-torpedoes）、魚雷の後に護衛の魚雷を進める。いない夜は今の世界のまま（組も護衛の魚雷のプールも無く、新しい乱数 +60・+61 は引かない＝1 ビットも同じ）。
// v0.10.4 S2（ユーザーの決め U-A12）: 水上機のいる面（setup.air）だけ、味方の駆逐艦の後・敵の艦隊の前に夜の水上機（core/raid-air）を進める。いない面は w.air が null で今の世界のまま（+62・+63 を引かない）。
import type { BoatState } from './boat-motion';
import { createDamageState, createGunneryState, type GunneryParams } from './gunnery';
import { createMagazineLog } from './magazine-detonation';
import { createRaidAir, stepRaidAir } from './raid-air';
import { RaidAllyEvents, stepRaidAllies } from './raid-ally';
import { createRaidCats, stepRaidCats } from './raid-blackcat';
import { RAID_ROLE_ASSAULT } from './raid-data';
import { stepRaidRockets } from './raid-rocket-step';
import { createRaidRockets } from './raid-rockets';
import { raidCheckDoctrine, raidSetDoctrine, stepRaidDoctrine } from './raid-doctrine';
import { createRaidSecondBattery } from './raid-second-battery';
import { RaidShipEvents, raidRefreshHull, stepRaidEnemy } from './raid-enemy';
import { stepRaidEnemyTorpedoes } from './raid-enemy-torpedoes';
import { stepRaidSquads } from './raid-squads';
import { raidTorpedoesRunning, stepRaidTorpedoes } from './raid-torpedoes';
import {
  RAID_END_DAWN, RAID_END_NONE, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_LOST, RAID_SEED_ALLY_AA, RAID_SEED_ALLY_BATTERY, RAID_SEED_ALLY_GUN, RAID_SEED_BOAT_HIT, RAID_SEED_ENEMY_GUN,
  RAID_SEED_ENEMY_TORPEDO, RAID_SEED_LOOKOUT, RAID_SEED_MAGAZINE, RAID_SEED_NIGHT, RAID_SEED_POLICY, RAID_SEED_SHIP_GUN, RAID_SEED_TORPEDO, type RaidAlly, type RaidBoat, type RaidForce, type RaidFx,
  type RaidGunGroup, type RaidSetup, type RaidShip, type RaidShipKit, type RaidSquad, type RaidWorld,
} from './raid-types';
import { raidBoatActive } from './raid-units';
import { SeededRng } from './rng';
import { createShipAiState } from './ship-ai';
import { createSmokeState } from './smoke';
import { createTorpedoState } from './torpedo';
import { TORPEDO_DEFENSE_SEED_OFFSET, createTorpedoDefense } from './torpedo-defense';
import { createCircles } from './torpedo-solver';
import { degToRad, wrapDeg360 } from './units';

/** 編成の検査（隊の数・方針・味方の駆逐艦の数は data の上限の内。方針は enabled の番号） */
export function raidCheckForce(setup: RaidSetup, force: RaidForce): void {
  const r = setup.rules;
  if (!(Number.isInteger(force.squads) && force.squads >= 1 && force.squads <= r.player.squadsMax)) throw new Error(`殴り込みの隊の数（${force.squads}）は 1〜${r.player.squadsMax}`);
  if (!(Number.isInteger(force.destroyers) && force.destroyers >= 0 && force.destroyers <= r.allies.destroyersMax)) throw new Error(`殴り込みの味方の駆逐艦（${force.destroyers}）は 0〜${r.allies.destroyersMax}`);
  const d = force.docks;
  if (d !== undefined && (d.length !== force.destroyers || d.some((k, i) => !(Number.isInteger(k) && k >= 1 && k <= r.allies.destroyersMax) || d.indexOf(k) !== i))) {
    throw new Error(`殴り込みのドック（${d.join(',')}）は味方の艦の数だけ・1〜${r.allies.destroyersMax}・重ならない`);
  }
  const t = force.tiers;
  if (t !== undefined && (t.length !== force.destroyers || t.some((k) => !(Number.isInteger(k) && k >= 0 && k < setup.allyTiers.length)))) {
    throw new Error(`殴り込みの味方の艦の段（${t.join(',')}）は味方の艦の数だけ・0〜${setup.allyTiers.length - 1}`);
  }
  raidCheckDoctrine(force.doctrine);
}

/**
 * v0.10.1 IP2: 味方の駆逐艦がいる夜（split）は砲を組に分ける（gunnery＝light の砲・priority・main は組ごとの弾のプールと出来事）。いない夜は今のまま gunnery＝記録の全部の砲
 */
function makeShip(w: { units: number; split: boolean }, setup: RaidSetup, index: number, kit: RaidShipKit, start: BoatState, stationBearingDeg: number, stationRangeM: number): RaidShip {
  const gunParams = w.split ? kit.lightGunnery : kit.gunnery;
  const groupPool = setup.rules.enemy.shipFire.shellPool;
  const group = (p: GunneryParams | null, g: number, fallback: boolean): RaidGunGroup | null => {
    if (p === null || !w.split) return null;
    let reachM = 0;
    for (const gun of p.guns) reachM = Math.max(reachM, gun.effectiveM);
    return { params: p, state: createGunneryState(p, groupPool, start.headingDeg), events: new RaidShipEvents(index, g), reachM, fallback, target: -1 };
  };
  // 艦隊の速さで巡航する（旗艦の記録の巡航は列の 18 kt。殴り込みは data の fleet_speed_kt）
  const ai = { ...kit.ai, cruiseSpeedMps: setup.stage.fleetSpeedMps };
  const s: RaidShip = {
    index, kit, ai, state: { ...start, speedMps: setup.stage.fleetSpeedMps }, aiState: createShipAiState(start.headingDeg, setup.stage.fleetSpeedMps),
    gunnery: createGunneryState(gunParams, setup.rules.enemy.shellPool, start.headingDeg), circles: createCircles(kit.hullCircles), stationBearingDeg, stationRangeM,
    seenLeftS: new Float32Array(w.units), events: new RaidShipEvents(index, 0), target: -1, hitsTaken: 0, hullHp: kit.hullHp, sinking: false, sinkStartS: NaN, firedS: -Infinity,
    gunParams, priority: group(kit.priorityGunnery, 1, true), main: group(kit.mainGunnery, 2, false), torpedoesLeft: w.split ? kit.torpedoTubes : 0, torpedoGapS: 0, salvosFired: 0,
    gunTorpedoAcc: 0, distractUntilS: -Infinity, flareUntilS: -Infinity, starUntilS: -Infinity, warheadAcc: 0, warheadExtra: 0,
  };
  raidRefreshHull(s);
  return s;
}

/** 1 夜の世界を作る（seed は出撃の seed。今夜の揺らぎは seed+51: 艦隊の出発点の x・y のずれ → 東西の入れ替え → 之字運動の最初の向きと最初の振りまでの秒、の 5 回） */
export function createRaidWorld(setup: RaidSetup, force: RaidForce, seed: number, fx: RaidFx | null = null): RaidWorld {
  raidCheckForce(setup, force);
  const r = setup.rules;
  const pl = r.player;
  const perSquad = pl.boatsPerSquad;
  const rngOf = (off: number): SeededRng => new SeededRng((seed + off) >>> 0);
  const night = rngOf(RAID_SEED_NIGHT);
  const jx = (night.next() * 2 - 1) * r.enemy.jitter.xM;
  const jy = (night.next() * 2 - 1) * r.enemy.jitter.yM;
  const mirrored = night.next() < r.enemy.jitter.mirrorChance;
  const zigSign = night.next() < 0.5 ? 1 : -1;
  const zigLeftS = night.next() * setup.stage.zigzagS;
  const fx0 = mirrored ? setup.bounds.width - (r.enemy.start.x + jx) : r.enemy.start.x + jx;
  const fh = mirrored ? wrapDeg360(360 - r.enemy.start.headingDeg) : r.enemy.start.headingDeg;
  const units = force.squads * perSquad + force.destroyers;
  const boats: RaidBoat[] = [];
  const squads: RaidSquad[] = [];
  const startRad = degToRad(pl.startHeadingDeg);
  for (let i = 0; i < force.squads; i++) {
    const mine: RaidBoat[] = [];
    for (let k = 0; k < perSquad; k++) {
      const b: RaidBoat = {
        unit: i * perSquad + k, squad: i, slot: k,
        state: { x: pl.startXM[i]! - Math.sin(startRad) * k * pl.columnGapM, y: pl.startYM + Math.cos(startRad) * k * pl.columnGapM, headingDeg: pl.startHeadingDeg, speedMps: 0 },
        damage: createDamageState(setup.damage), band: 'stop', afloat: true, gone: false, torpedoesLeft: setup.torpedoCount, salvoLeft: 0, salvoCount: 0, salvoTimerS: 0, salvoHeadingDeg: 0, aimErrDeg: 0,
        flashLeftS: 0, fireForS: 0, lit: false, sunkAtS: NaN,
      };
      mine.push(b);
      boats.push(b);
    }
    squads.push({
      index: i, boats: mine, smoke: createSmokeState(pl.smokePool), role: RAID_ROLE_ASSAULT, manual: false, manualInput: { headingDeg: NaN, speed01: 0 }, phase: RAID_PH_APPROACH, leader: 0,
      sideDeg: NaN, sideTimerS: 0, circleSign: 0, laneDeg: NaN, ready: false, holdAtS: NaN, blown: false, decoyDone: false, flankSign: 0, released: false, wave: -1, detectedForS: 0, smokeLive: false, zigSign: 1, zigTimerS: 0, orbitSign: 1, attackLeftS: 0, detected: false, lit: false,
      fired: 0, hits: 0, firstFireS: NaN, firstFireRangeM: NaN, detectedBeforeFire: false, sunk: 0,
    });
  }
  const allies: RaidAlly[] = [];
  for (let i = 0; i < force.destroyers; i++) {
    // v0.13.1 S2: 段（無ければ駆逐艦＝今までの夜と同じ値）ごとの記録の値・弾のプール・船体・魚雷の本数
    const tier = force.tiers?.[i] ?? 0;
    const kit = setup.allyKits[tier]!;
    const tr = setup.allyTiers[tier]!;
    allies.push({
      unit: boats.length + i, dock: force.docks?.[i] ?? i + 1, state: { x: r.allies.startXM[i]!, y: r.allies.startYM, headingDeg: pl.startHeadingDeg, speedMps: 0 },
      gunnery: createGunneryState(kit.gunnery, tr.shellPool, pl.startHeadingDeg), events: new RaidAllyEvents(i), hp: kit.hullHp, afloat: true, torpedoesLeft: tr.torpedoes,
      salvoLeft: 0, salvoCount: 0, salvoTimerS: 0, salvoHeadingDeg: 0, aimErrDeg: NaN, target: -1, orbitSign: 0, tenderGoalX: NaN, tenderGoalY: NaN, tenderPlanS: 0, tenderAttack: false, tenderHurry: false, sunkAtS: NaN, gunHits: 0, salvoSide: 1, torpedoHitsTaken: 0, gone: false, lit: false,
      tier, kit, maxHp: kit.hullHp, sonarHeadingDeg: NaN, sonarUntilS: -Infinity, starGapS: 0, battery: createRaidSecondBattery(tr.battery, r.allies.fittings.batteryPool, pl.startHeadingDeg, i),
    });
  }
  const split = force.destroyers > 0;
  const shell = { units, split };
  const flagStart: BoatState = { x: fx0, y: r.enemy.start.y + jy, headingDeg: fh, speedMps: 0 };
  const sg = setup.stage;
  const ships: RaidShip[] = sg.kits.map((kit, i) => {
    const a = degToRad(fh + sg.stationBearingDeg[i]!);
    const st: BoatState = { x: flagStart.x + Math.sin(a) * sg.stationRangeM[i]!, y: flagStart.y - Math.cos(a) * sg.stationRangeM[i]!, headingDeg: fh, speedMps: 0 };
    return makeShip(shell, setup, i, kit, st, sg.stationBearingDeg[i]!, sg.stationRangeM[i]!);
  });
  const poolSize = boats.length * setup.torpedoCount + force.destroyers * r.allies.torpedoes;
  const torpedoes = Array.from({ length: Math.max(poolSize, 1) }, () => createTorpedoState());
  let enemyPool = 0;
  for (const s of ships) enemyPool += s.torpedoesLeft;
  const enemyTorpedoes = Array.from({ length: enemyPool }, () => createTorpedoState());
  const w: RaidWorld = {
    setup, force, fx, squads, boats, allies, ships, torpedoes, torpedoOwner: new Int16Array(torpedoes.length).fill(-1), magazine: createMagazineLog(ships.length), defense: createTorpedoDefense(sg.defense, ships.length, torpedoes.length), radarSeen: new Uint8Array(units),
    rng: { lookout: rngOf(RAID_SEED_LOOKOUT), enemyGun: rngOf(RAID_SEED_ENEMY_GUN), boatHit: rngOf(RAID_SEED_BOAT_HIT), torpedo: rngOf(RAID_SEED_TORPEDO), policy: rngOf(RAID_SEED_POLICY), allyGun: rngOf(RAID_SEED_ALLY_GUN), magazine: rngOf(RAID_SEED_MAGAZINE), defense: rngOf(TORPEDO_DEFENSE_SEED_OFFSET),
      shipGun: rngOf(RAID_SEED_SHIP_GUN), enemyTorpedo: rngOf(RAID_SEED_ENEMY_TORPEDO), allyAa: rngOf(RAID_SEED_ALLY_AA), allyBattery: rngOf(RAID_SEED_ALLY_BATTERY) },
    split, enemyTorpedoes, enemyTorpedoOwner: new Int16Array(enemyTorpedoes.length).fill(-1),
    scratch: { input: { headingDeg: NaN, speed01: 0 }, vel: { x: 0, y: 0 }, hit: { destroyed: false, startedFire: false, engineHit: false }, far: { x: -1e9, y: -1e9, headingDeg: 0, speedMps: 0 }, pt: { x: 0, y: 0 },
      tenderShips: new Float64Array(4 * ships.length), tenderAllies: new Float64Array(4 * allies.length), tenderAnchor: { x: 0, y: 0 }, tenderWant: new Float64Array(4), tenderRisk: { min: 0, exposure: 0 }, tenderCmd: { headingDeg: 0, speedMps: 0 } },
    units, zigSign, zigLeftS, doctrine: force.doctrine, autoPick: 0, flankReadyS: NaN, waveLastS: -Infinity, waveAxisDeg: NaN, waveTurnSign: 0, dawnRushS: NaN, nowS: 0, steps: 0, dawn: false, end: RAID_END_NONE, endS: NaN, torpedoesFired: 0, torpedoHits: 0, flagshipHits: 0, escortsSunk: 0, magazineBoom: false, torpedoesShotDown: 0,
    enemyTorpedoesFired: 0, allyTorpedoHits: 0, air: setup.air === null ? null : createRaidAir(setup.air, units, force.squads, ships.length, seed),
    cats: createRaidCats(setup, allies, seed), rockets: createRaidRockets(pl.rockets, force.squads, boats.length, ships.length, seed), flagGunTorpedoes: 0, sonarTurns: 0, starShells: 0, shipAaDowned: 0, flagWarheadExtra: 0,
  };
  raidSetDoctrine(w, force.doctrine);
  for (const s of ships) {
    (s.events as RaidShipEvents).w = w;
    if (s.priority !== null) (s.priority.events as RaidShipEvents).w = w;
    if (s.main !== null) (s.main.events as RaidShipEvents).w = w;
  }
  for (const a of allies) {
    (a.events as RaidAllyEvents).w = w;
    if (a.battery !== null) a.battery.events.w = w;
  }
  return w;
}

/** まだ撃てる魚雷があるか（戦える艇・浮いている味方の駆逐艦の残り） */
function canStillFire(w: RaidWorld): boolean {
  for (let i = 0; i < w.boats.length; i++) {
    const b = w.boats[i]!;
    if (raidBoatActive(b) && b.torpedoesLeft > 0) return true;
  }
  for (let i = 0; i < w.allies.length; i++) if (w.allies[i]!.afloat && w.allies[i]!.torpedoesLeft > 0) return true;
  // v0.13.1 S2（U-A19）: 旗艦を砲で撃てる段の味方の艦（重巡の旗艦の面の重巡・戦艦）が浮いていれば夜は続く（駆逐艦・軽巡・水上機母艦は旗艦を撃てない＝今までの夜と同じ）
  const flagMask = w.setup.stage.allyTargetMask[RAID_FLAGSHIP]!;
  for (let i = 0; i < w.allies.length; i++) if (w.allies[i]!.afloat && (flagMask & (1 << w.allies[i]!.tier)) !== 0) return true;
  return false;
}

function finish(w: RaidWorld, end: number): void {
  w.end = end;
  w.endS = w.nowS;
}

/** 固定ステップ 1 回（realDt は実秒＝setup.stepS。運動は × time_scale）。決着の後は何もしない。戻りは結末（RAID_END_*） */
export function stepRaidWorld(w: RaidWorld): number {
  if (w.end !== RAID_END_NONE) return w.end;
  const realDt = w.setup.stepS;
  const dt = realDt * w.setup.timeScale;
  w.nowS += realDt;
  w.steps++;
  stepRaidDoctrine(w, realDt);
  stepRaidSquads(w, dt, realDt);
  if (w.rockets !== null) stepRaidRockets(w, w.rockets, dt, realDt); // v0.14.0: 魚雷艇のロケット弾（買った夜だけ。止めた灯と砲が同じステップの敵に効く）
  stepRaidAllies(w, dt, realDt);
  if (w.cats !== null) stepRaidCats(w, dt); // v0.13.1 S2（U-A20）: ブラックキャット（水上機母艦のいる夜だけ。航過の嫌がらせが同じステップの敵の見張りに効く）
  if (w.air !== null) stepRaidAir(w, realDt); // v0.10.4 S2: 夜の水上機（水上機のいる面だけ。照明弾の表が同じステップの敵の見張りに効く）
  stepRaidEnemy(w, dt, realDt);
  stepRaidTorpedoes(w, dt, realDt);
  if (w.split) stepRaidEnemyTorpedoes(w, dt, realDt);
  if (w.ships[RAID_FLAGSHIP]!.sinking) finish(w, RAID_END_WIN);
  else if (w.nowS >= w.setup.stage.durationS) {
    w.dawn = true;
    finish(w, RAID_END_DAWN);
  } else if (!canStillFire(w) && !raidTorpedoesRunning(w)) {
    let lost = true;
    for (let i = 0; i < w.squads.length; i++) if (w.squads[i]!.phase !== RAID_PH_LOST) lost = false;
    finish(w, lost ? RAID_END_WIPED : RAID_END_SPENT);
  }
  return w.end;
}
