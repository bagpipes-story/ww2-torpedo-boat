// 殴り込みモード（v0.10.0 S0）の隊の 1 ステップ: 隊長艇（役の指令＝core/raid-policy か人の操縦）→ 僚艇（隊長艇の後ろの点を追う縦列）→ 撃つ段は艇ごとに旗艦の見越しへ艇首を合わせて斉射 →
// 火災・速力帯・閃光の時計 → 煙幕 → 離脱の艇が縁を出る。運動は core/boat-motion の stepBoat（艇の data の旋回・加速のまま。機関の損傷は速さの上限 × engine_damage_speed_factor）。
// jp_03 の隊（core/evac-squadron・evac-follow・evac-seat）と同じ考え（隊長艇＝浮いている最小の番号・僚艇は続く・沈めば次が隊長艇）を、航跡の輪を持たない軽い形で書いた（凍結に近い evac の
// ファイルは触らない）。Phaser 非依存・毎ステップ確保しない。v0.10.1 S1a: 人の操縦の隊は隊長艇の指令の後に手撃ちの斉射を進める（core/raid-manual。模擬は通らない）。
import { clampToBounds, nextSpeedBand, stepBoat, type BoatInput } from './boat-motion';
import { stepDamage } from './gunnery';
import { raidAirDodge } from './raid-air-aa';
import { raidStepManualSalvos } from './raid-manual';
import { raidInterceptDeg, raidPolicyStep } from './raid-policy';
import { raidLaunch, raidSalvoHeading } from './raid-torpedoes';
import { RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_WITHDRAW, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive, raidRefreshLeader, raidSinkBoat } from './raid-units';
import { bearingDeg } from './ship-ai';
import { activePuffCount, startSmoke, updateSmoke } from './smoke';
import { degToRad, wrapDeg180 } from './units';

/** 機関の損傷を掛けて艇を進める */
function moveBoat(w: RaidWorld, b: RaidBoat, input: BoatInput, dt: number): void {
  const su = w.setup;
  if (b.damage.engineDamaged) input.speed01 = Math.min(input.speed01, su.damage.engineSpeedFactor);
  stepBoat(b.state, input, su.boat, dt);
  clampToBounds(b.state, su.bounds, su.boatMarginM);
}

/** 僚艇: 隊長艇の後ろ rank × column_gap_m の点を追う（点が近ければ隊長艇の針路・点までの艇首方向のずれ × gain を速さに足す） */
function followStep(w: RaidWorld, lead: RaidBoat, b: RaidBoat, rank: number, out: BoatInput): void {
  const pl = w.setup.rules.player;
  const h = degToRad(lead.state.headingDeg);
  const back = rank * pl.columnGapM;
  const sx = lead.state.x - Math.sin(h) * back;
  const sy = lead.state.y + Math.cos(h) * back;
  const ex = sx - b.state.x;
  const ey = sy - b.state.y;
  const bh = degToRad(b.state.headingDeg);
  const along = ex * Math.sin(bh) - ey * Math.cos(bh);
  out.headingDeg = ex * ex + ey * ey <= pl.followSlackM * pl.followSlackM ? lead.state.headingDeg : bearingDeg(b.state.x, b.state.y, sx, sy);
  // 僚艇は隊長艇の速力帯を超えない（追いつくために帯を上げて遠くから見つからない）: 静音以下なら静音の上限・巡航なら巡航の帯の上限（× silent_speed_frac の余白）
  const bp = w.setup.boat;
  const frac = w.setup.rules.doctrines.stealth.silentSpeedFrac;
  const cap = lead.band === 'full' ? bp.speedMaxMps : (lead.band === 'cruise' ? bp.cruiseMaxMps : bp.silentMaxMps) * frac;
  const want = Math.min(cap, lead.state.speedMps + along * pl.followGainPerS);
  out.speed01 = want <= 0 ? 0 : want / bp.speedMaxMps;
}

/** 撃つ段の艇: 旗艦の見越し＋狙いのずれへ艇首を合わせ、合えば残りの魚雷をみな扇で（1 本ずつ salvo_interval_s おき）。斉射の間は針路を保つ */
function attackStep(w: RaidWorld, b: RaidBoat, out: BoatInput, realDt: number): void {
  const su = w.setup;
  out.speed01 = b.state.speedMps / su.boat.speedMaxMps;
  if (b.salvoLeft > 0) {
    out.headingDeg = b.salvoHeadingDeg;
    b.salvoTimerS -= realDt;
    while (b.salvoLeft > 0 && b.salvoTimerS <= 0) {
      const k = b.salvoCount - b.salvoLeft;
      if (!raidLaunch(w, b.unit, b.state, raidSalvoHeading(b.salvoHeadingDeg, k, b.salvoCount, su.salvoSpacingDeg), k, su.launchOffsetM, su.reliability, su.erraticBiasDeg)) break;
      b.salvoLeft--;
      b.torpedoesLeft--;
      b.salvoTimerS += su.salvoIntervalS;
    }
    return;
  }
  if (b.torpedoesLeft <= 0) {
    out.headingDeg = NaN;
    return;
  }
  const aim = raidInterceptDeg(w, b.state.x, b.state.y, su.torpedo.speedMps) + b.aimErrDeg;
  out.headingDeg = aim;
  if (Math.abs(wrapDeg180(aim - b.state.headingDeg)) <= su.rules.player.fireAlignDeg) {
    b.salvoLeft = b.torpedoesLeft;
    b.salvoCount = b.torpedoesLeft;
    b.salvoHeadingDeg = b.state.headingDeg;
    b.salvoTimerS = 0;
  }
}

/** 艇の時計: 火災（ai_extinguish_s で乗員が消す）・速力帯・閃光。沈めば true */
function tickBoat(w: RaidWorld, b: RaidBoat, realDt: number): boolean {
  const su = w.setup;
  if (b.damage.fireLeftS > 0) {
    b.fireForS += realDt;
    if (b.fireForS >= su.rules.player.aiExtinguishS) b.damage.fireLeftS = 0;
  } else {
    b.fireForS = 0;
  }
  if (stepDamage(b.damage, su.damage, realDt)) {
    raidSinkBoat(w, b);
    return true;
  }
  b.band = nextSpeedBand(b.band, b.state.speedMps, su.boat);
  if (b.flashLeftS > 0) b.flashLeftS -= realDt;
  return false;
}

function stepSquad(w: RaidWorld, sq: RaidSquad, dt: number, realDt: number): void {
  const su = w.setup;
  const out = w.scratch.input;
  // 煙は隊がいなくなっても残る（寿命まで遮る）
  const lead0 = raidRefreshLeader(sq);
  if (lead0 === null) {
    if (sq.smokeLive) {
      sq.smoke.activeLeftS = 0;
      updateSmoke(sq.smoke, su.smoke, w.scratch.far, 0, realDt);
      sq.smokeLive = activePuffCount(sq.smoke) > 0;
    }
    return;
  }
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (raidBoatActive(b)) tickBoat(w, b, realDt);
  }
  const lead = raidRefreshLeader(sq);
  if (lead === null) return;
  const wasAttack = sq.phase === RAID_PH_ATTACK;
  out.headingDeg = NaN;
  out.speed01 = lead.state.speedMps / su.boat.speedMaxMps;
  if (sq.manual) {
    out.headingDeg = sq.manualInput.headingDeg;
    out.speed01 = sq.manualInput.speed01;
    raidStepManualSalvos(w, sq, realDt); // 手撃ちの斉射（v0.10.1 S1a。core/raid-manual。模擬は manual を立てない＝通らない）
  } else {
    raidPolicyStep(w, sq, lead, realDt, out);
    // v0.10.4 S2: 水上機の爆撃進路に入られた AI の隊は針路を振ってかわす（core/raid-air。撃つ段はかわさない。水上機のいない面は w.air が null）
    if (w.air !== null && sq.phase !== RAID_PH_ATTACK) raidAirDodge(w.air, sq.index, out);
  }
  if (sq.phase === RAID_PH_ATTACK && !sq.manual) {
    // 撃つ段: 艇ごとに狙って撃つ。みな撃ち終えるか時間切れで離脱（煙幕）
    let pending = 0;
    for (let i = 0; i < sq.boats.length; i++) {
      const b = sq.boats[i]!;
      if (!raidBoatActive(b)) continue;
      attackStep(w, b, out, realDt);
      moveBoat(w, b, out, dt);
      pending += b.torpedoesLeft;
    }
    if (wasAttack) sq.attackLeftS -= realDt;
    if (pending === 0 || sq.attackLeftS <= 0) {
      for (let i = 0; i < sq.boats.length; i++) sq.boats[i]!.salvoLeft = 0;
      sq.phase = RAID_PH_WITHDRAW;
      startSmoke(sq.smoke, su.smoke);
    }
  } else {
    moveBoat(w, lead, out, dt);
    let rank = 0;
    for (let i = 0; i < sq.boats.length; i++) {
      const b = sq.boats[i]!;
      if (b === lead || !raidBoatActive(b)) continue;
      rank++;
      followStep(w, lead, b, rank, out);
      moveBoat(w, b, out, dt);
    }
  }
  updateSmoke(sq.smoke, su.smoke, lead.state, su.boatHalfLengthM, realDt);
  sq.smokeLive = sq.smoke.activeLeftS > 0 || activePuffCount(sq.smoke) > 0;
  if (sq.phase === RAID_PH_WITHDRAW) {
    // 離脱の艇は縁から exit_margin_m の内で海域を出る（どの縁でも）
    const m = su.rules.sea.exitMarginM;
    for (let i = 0; i < sq.boats.length; i++) {
      const b = sq.boats[i]!;
      if (raidBoatActive(b) && (b.state.x <= m || b.state.y <= m || b.state.x >= su.bounds.width - m || b.state.y >= su.bounds.height - m)) b.gone = true;
    }
    raidRefreshLeader(sq);
  }
}

/** 隊の 1 ステップ（dt は game の秒・realDt は実秒）。敵の艦隊の前に呼ぶ */
export function stepRaidSquads(w: RaidWorld, dt: number, realDt: number): void {
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if ((sq.phase === RAID_PH_GONE || sq.phase === RAID_PH_LOST) && !sq.smokeLive) continue;
    stepSquad(w, sq, dt, realDt);
  }
}
