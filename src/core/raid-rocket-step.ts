// 殴り込みの魚雷艇のロケット弾（v0.14.0）の 1 ステップ: 斉射を始める隊 → 艇ごとの 1 発ずつ → 飛んでいる弾。値と持ち物は core/raid-rockets。買った夜だけ core/raid-world が隊の後に呼ぶ。
// 斉射（隊ごとに 1 夜 salvos 回・cooldown_s おき）: 隊の戦える艇がみな、自分から range_m の内・艇首の左右 arc_deg の内の護衛（旗艦は撃たない）のうち近い 1 隻へ rounds 発。
//   もう止まっている艦・ほかの斉射が向かっている艦は飛ばし、同じ隊の艇どうしは別の艦へ分かれる（1 回で何隻も黙らせる）。分かれる艦が無い艇は、隊長艇と同じ艦へ重ねる（隊の 3 隻がいっしょに撃つ）。
// 始める時: 方針の隊は、敵に見つかっていて（黙って寄る奇襲は撃たない）寄る・撃つ・離れる段にいる時（陽動の輪は撃たない＝敵の目を引くのが役目）。人が乗っている隊は自分が撃った時（raidRocketCall）。
// 撃った艇は機銃と同じ閃光で見つかる（doctrines.decoy の flash_hold_s）。開戦の open_fire_s 秒は撃たない（ユーザーの決め U-A26 と同じ）。
// 弾は任務と殴り込みの砲弾と同じ模型（core/shells。見越し点＋散らばりの円）。着いた時に狙った艦の船体の上なら当たり: 護衛の船体を damage だけ削り（core/raid-ally の raidAllyDamageShip）、
//   suppress_s の間、灯と砲を止める（core/raid-enemy・raid-enemy-guns が raidShipSuppressed を読む）。
// Phaser 非依存・乱数は seed+68 だけ・毎ステップ確保しない（距離は二乗で比べる）。
import { raidAllyDamageShip } from './raid-ally';
import type { RaidRocketRule, RaidRockets } from './raid-rockets';
import { RAID_END_NONE, RAID_FLAGSHIP, RAID_PH_ATTACK, RAID_PH_ORBIT, RAID_PH_WITHDRAW, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive } from './raid-units';
import { bearingDeg } from './ship-ai';
import { advanceShell, launchShell, pointNearBoat } from './shells';
import { velocityFromHeading } from './torpedo-solver';
import { wrapDeg180 } from './units';

/** 方針の隊が撃つ段にいるか（前のステップの見つかっている印を読む） */
function squadEngaged(sq: RaidSquad): boolean {
  return sq.detected && sq.phase !== RAID_PH_ORBIT && sq.phase <= RAID_PH_WITHDRAW;
}

/** 艇 b が撃てる護衛のうち一番近い 1 隻（無ければ -1）。only が 0 以上ならその艦だけを見る（隊長艇に重ねる僚艇。隊列の後ろの分だけ遠くてもよい＝艇首の側にあれば撃つ） */
function pickTarget(w: RaidWorld, rk: RaidRockets, r: RaidRocketRule, b: RaidBoat, only: number): number {
  let best = -1;
  let best2 = only >= 0 ? Infinity : r.rangeM * r.rangeM;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (i === RAID_FLAGSHIP || s.sinking) continue;
    if (only >= 0 ? i !== only : rk.suppressedUntilS[i]! > w.nowS || rk.inboundUntilS[i]! > w.nowS) continue;
    const dx = s.state.x - b.state.x;
    const dy = s.state.y - b.state.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > best2) continue;
    if (r.arcDeg < 180 && Math.abs(wrapDeg180(bearingDeg(b.state.x, b.state.y, s.state.x, s.state.y) - b.state.headingDeg)) > r.arcDeg) continue;
    best = i;
    best2 = d2;
  }
  return best;
}

/** 隊 sq の斉射を始める。隊長艇（先頭の戦える艇）が撃てる護衛のいる時だけ（いなければ何もしない＝回数も減らない。僚艇 1 隻だけが届いて隊の 1 回を使わない） */
function beginSalvo(w: RaidWorld, rk: RaidRockets, r: RaidRocketRule, sq: RaidSquad): void {
  const flightS = r.rangeM / r.speedMps / w.setup.timeScale;
  let first = -1;
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (!raidBoatActive(b) || rk.roundsLeft[b.unit]! > 0) continue;
    let t = pickTarget(w, rk, r, b, -1);
    if (t < 0 && first < 0) return;
    if (t < 0) t = pickTarget(w, rk, r, b, first);
    if (t < 0) continue;
    if (first < 0) first = t;
    rk.aim[b.unit] = t;
    rk.roundsLeft[b.unit] = r.rounds;
    rk.timerS[b.unit] = 0;
    rk.inboundUntilS[t] = w.nowS + r.rounds * r.intervalS + flightS;
  }
  if (first < 0) return;
  rk.salvosLeft[sq.index]!--;
  rk.readyAtS[sq.index] = w.nowS + r.cooldownS;
  rk.salvosFired++;
  w.fx?.onRocketSalvo?.(sq.index, first);
}

/** 艇 b の撃ちかけの斉射を進める（狙った艦が沈めば残りは捨てる） */
function stepBoat(w: RaidWorld, rk: RaidRockets, r: RaidRocketRule, b: RaidBoat, realDt: number): void {
  const u = b.unit;
  const s = w.ships[rk.aim[u]!]!;
  if (!raidBoatActive(b) || s.sinking) {
    rk.roundsLeft[u] = 0;
    return;
  }
  const hold = w.setup.rules.doctrines.decoy.flashHoldS;
  if (b.flashLeftS < hold) b.flashLeftS = hold;
  rk.flashUntilS[u] = w.nowS + hold;
  rk.timerS[u]! -= realDt;
  while (rk.roundsLeft[u]! > 0 && rk.timerS[u]! <= 0) {
    const slot = u * r.rounds + r.rounds - rk.roundsLeft[u]!;
    const shell = rk.shells[slot]!;
    rk.roundsLeft[u]!--;
    rk.timerS[u]! += r.intervalS;
    if (shell.active) continue;
    const v = w.scratch.vel;
    velocityFromHeading(s.state.headingDeg, s.state.speedMps, v);
    launchShell(shell, b.state.x, b.state.y, s.state.x, s.state.y, v.x, v.y, r.speedMps, r.spreadM, s.index, rk.rng);
    rk.launched++;
    w.fx?.onRocketLaunch?.(slot, b.state.x, b.state.y, bearingDeg(0, 0, shell.vx, shell.vy));
  }
}

/** 枠 slot の弾が着いた: 狙った艦の船体の上なら船体を削り、灯と砲を止める */
function land(w: RaidWorld, rk: RaidRockets, r: RaidRocketRule, slot: number): void {
  const { gunIndex: ship, impactX: x, impactY: y } = rk.shells[slot]!;
  const s = w.ships[ship]!;
  const hit = !s.sinking && pointNearBoat(x, y, s.state, s.kit.lengthM / 2, s.kit.beamM / 2);
  w.fx?.onRocketImpact?.(ship, x, y, hit);
  if (!hit) return;
  rk.hits++;
  raidAllyDamageShip(w, s, r.damage);
  if (s.sinking) return;
  const fresh = !(rk.suppressedUntilS[ship]! > w.nowS);
  rk.suppressedUntilS[ship] = w.nowS + r.suppressS;
  if (!fresh) return;
  rk.suppressions++;
  w.fx?.onShipSuppressed?.(ship, w.boats[Math.floor(slot / r.rounds)]!.squad);
}

/** ロケット弾の 1 ステップ（dt は game の秒・realDt は実秒）。隊が動いた後・敵の艦隊の前に呼ぶ */
export function stepRaidRockets(w: RaidWorld, rk: RaidRockets, dt: number, realDt: number): void {
  if (w.end !== RAID_END_NONE) return;
  const r = w.setup.rules.player.rockets;
  const open = w.nowS >= w.setup.rules.enemy.openFireS;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    const called = rk.called[i]! === 1;
    rk.called[i] = 0;
    if (!open || rk.salvosLeft[i]! <= 0 || w.nowS < rk.readyAtS[i]!) continue;
    if (sq.manual ? called : squadEngaged(sq)) beginSalvo(w, rk, r, sq);
  }
  for (let u = 0; u < w.boats.length; u++) if (rk.roundsLeft[u]! > 0) stepBoat(w, rk, r, w.boats[u]!, realDt);
  for (let k = 0; k < rk.shells.length; k++) if (rk.shells[k]!.active && advanceShell(rk.shells[k]!, dt)) land(w, rk, r, k);
}
