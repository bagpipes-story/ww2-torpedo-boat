// 殴り込みモード（v0.10.0 S0）の魚雷: 1 つのプール（艇の本数 × 艇 ＋ 味方の駆逐艦の本数＝上限の固定長）・斉射（salvo_interval_s おきに 1 本・扇は隣どうし salvo_spacing_deg）・
// 走る → 艦の船体に当たる（武装の距離の後・不発は当たって消えるだけ）→ 沈む本数か弾薬庫の誘爆（記録の magazine。core/magazine-detonation を seed+58 の系列で）で沈み始める。
// 魚雷の運動・信頼性・当たりは凍結の core/torpedo・torpedo-solver をそのまま呼ぶ。信頼性の乱数は seed+55（1 本 3 回: 不発・蛇行・蛇行の偏り）。Phaser 非依存・確保しない。
// v0.13.9（追加装備の大型弾頭）: 味方の駆逐艦の魚雷の命中 1 本を段の warheadFactor 本ぶんに沈む本数へ数える（端数は艦ごとに持ち越す）。艇の魚雷と不発は 1 本のまま・乱数は増えない。
import type { BoatState } from './boat-motion';
import { rollMagazine } from './magazine-detonation';
import { raidSinkShip } from './raid-enemy';
import { RAID_FLAGSHIP, type RaidWorld } from './raid-types';
import { markTorpedoDefense } from './torpedo-defense';
import { isArmed, launchTorpedo, stepTorpedo, type TorpedoParams, type TorpedoReliability } from './torpedo';
import { pointHitsHull } from './torpedo-solver';
import { degToRad } from './units';

/** 斉射の k 本目（0〜）の針路: 中心 ± 扇（count 本を spacing おき） */
export function raidSalvoHeading(centerDeg: number, k: number, count: number, spacingDeg: number): number {
  return centerDeg + (k - (count - 1) / 2) * spacingDeg;
}

/**
 * unit の艇・艦から 1 本撃つ（左右の舷を交互に offsetM ずらす）。プールが満ちていれば false（上限は編成の本数なので起きない）。
 * 信頼性は撃つたびに 3 回引く（不発・蛇行・偏り。確率 0 でも引く回数は同じ）
 */
export function raidLaunch(w: RaidWorld, unit: number, from: BoatState, headingDeg: number, k: number, offsetM: number, rel: TorpedoReliability, biasMaxDeg: number): boolean {
  const h = degToRad(from.headingDeg);
  const side = k % 2 === 0 ? -1 : 1;
  const flag = w.ships[RAID_FLAGSHIP]!.state;
  const dx = flag.x - from.x;
  const dy = flag.y - from.y;
  return raidLaunchAt(w, unit, from.x + Math.cos(h) * side * offsetM, from.y + Math.sin(h) * side * offsetM, headingDeg, Math.sqrt(dx * dx + dy * dy), rel, biasMaxDeg);
}

/**
 * v0.10.1 IP2: 発射点 (x, y) から 1 本撃つ（味方の駆逐艦の舷側の発射管。艇は raidLaunch がここを呼ぶ）。rangeM は発射の時の旗艦までの距離（記録）。
 * プールが満ちていれば false。信頼性は撃つたびに 3 回引く（不発・蛇行・偏り。確率 0 でも引く回数は同じ）
 */
export function raidLaunchAt(w: RaidWorld, unit: number, x: number, y: number, headingDeg: number, rangeM: number, rel: TorpedoReliability, biasMaxDeg: number): boolean {
  const pool = w.torpedoes;
  let slot = -1;
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i]!.active) {
      slot = i;
      break;
    }
  }
  if (slot < 0) return false;
  const rng = w.rng.torpedo;
  const dud = rng.next() < rel.dud;
  const erratic = rng.next() < rel.erratic;
  const bias = (rng.next() * 2 - 1) * biasMaxDeg;
  launchTorpedo(pool[slot]!, x, y, headingDeg, dud, erratic, bias, rangeM, 0);
  w.torpedoOwner[slot] = unit;
  markTorpedoDefense(w.defense, slot, unit < w.boats.length ? w.setup.torpedoWakeVisible : w.setup.allyTorpedoWakeVisible);
  w.torpedoesFired++;
  if (unit < w.boats.length) w.squads[w.boats[unit]!.squad]!.fired++;
  w.fx?.onTorpedoLaunch(unit);
  return true;
}

/** 走っている魚雷があるか */
export function raidTorpedoesRunning(w: RaidWorld): boolean {
  for (let i = 0; i < w.torpedoes.length; i++) if (w.torpedoes[i]!.active) return true;
  return false;
}

/** 魚雷の 1 ステップ（艦が動いた後）。海域の外へ出た魚雷は消す（縁の外に艦はいない） */
export function stepRaidTorpedoes(w: RaidWorld, dt: number, realDt: number): void {
  const su = w.setup;
  const pool = w.torpedoes;
  const boatsN = w.boats.length;
  for (let i = 0; i < pool.length; i++) {
    const t = pool[i]!;
    if (!t.active) continue;
    const owner = w.torpedoOwner[i]!;
    const tp: TorpedoParams = owner < boatsN ? su.torpedo : su.allyTorpedo;
    if (stepTorpedo(t, tp, dt, realDt)) continue;
    if (t.x < 0 || t.y < 0 || t.x > su.bounds.width || t.y > su.bounds.height) {
      t.active = false;
      continue;
    }
    if (!isArmed(t, tp)) continue;
    for (let k = 0; k < w.ships.length; k++) {
      const s = w.ships[k]!;
      if (s.sinking) continue;
      const dx = t.x - s.state.x;
      const dy = t.y - s.state.y;
      if (dx * dx + dy * dy > s.kit.passRadius2 || !pointHitsHull(t.x, t.y, s.circles)) continue;
      t.active = false;
      // v0.13.9: 駆逐艦の大型弾頭＝1 本を factor 本ぶんに数える（端数は艦ごとに持ち越す。弾薬庫の 3・4 本目と命中の数には数えない。旗艦の分は点に入る＝core/raid-allies の raidNightCountsOf。factor は 0.25 の倍数＝端数は 2 進で割り切れる）。
      // 余計に数えるのは沈む本数まで（最後の 1 本が 2 本ぶんでも「36/36」＝板と知らせの数が沈む本数を超えない）
      const power = owner >= boatsN && !t.dud ? su.allyTiers[w.allies[owner - boatsN]!.tier]!.fit.warheadFactor : 1;
      const extra = power > 1 ? Math.min(Math.floor(s.warheadAcc + power - 1), Math.max(0, s.kit.hitsToSink - s.hitsTaken - 1)) : 0;
      w.fx?.onTorpedoHit(k, t.x, t.y, t.dud, 1 + extra, power);
      if (t.dud) break;
      s.hitsTaken += 1 + extra;
      if (power > 1) {
        s.warheadAcc += power - 1 - extra;
        s.warheadExtra += extra;
        if (k === RAID_FLAGSHIP) w.flagWarheadExtra += extra;
      }
      w.torpedoHits++;
      if (k === RAID_FLAGSHIP) w.flagshipHits++;
      if (owner < boatsN) w.squads[w.boats[owner]!.squad]!.hits++;
      if (s.hitsTaken >= s.kit.hitsToSink) raidSinkShip(w, s, false);
      // 弾薬庫の誘爆は魚雷の命中の本数で数える（v0.13.1 S2: 戦艦・重巡の砲の魚雷 1 本ぶん〔旗艦だけ〕は U-Q1 の「3 本目・4 本目の命中」に数えない）
      else if (rollMagazine(w.magazine, k, s.kit.magazine, (k === RAID_FLAGSHIP ? s.hitsTaken - w.flagGunTorpedoes : s.hitsTaken) - s.warheadExtra, w.nowS, w.rng.magazine)) raidSinkShip(w, s, true);
      break;
    }
  }
}
