// 殴り込みモード（v0.10.0 S0・S0b）の隊の役ごとの動き。役（RAID_ROLE_*）は艦隊の全体方針が割り振り（core/raid-doctrine。ユーザーの決め U-A3）、進路は役が決める。隊長艇の指令（針路・速さ）と
// 段の移り・撃ち始めをここで決める。強襲: 全速で旗艦の見越し点へ寄り、fire_range_m で撃つ。奇襲: 巡航 → 静音で standoff_m の円を回って探照灯の向いていない側の正横へ着き、wave_size 隊ずつの
// 波でそろって静音のまま寄り、近くで撃つ（照らされたら破れて全速で寄る。同じ波の隊が撃ち始めたら破れた時の距離の内でそろって撃つ）。側面（包囲連携の隊）: 割り当てられた正横へ
// 同じ円を静かに回って着き、全体方針の合図（released）で全速で寄って撃つ。円を回って正横で待つ動き（艦隊と速度を合わせて並んで走る）と奇襲の側の選びは core/raid-station（v0.10.1 IP1）。
// 陽動は core/raid-decoy・波状攻撃の波は core/raid-waves（v0.13.13）。離脱: 煙幕を張り、旗艦から真っ直ぐ遠ざかって最寄りの縁から出る。
// Phaser 非依存・毎ステップ確保しない。乱数は seed+55（撃ち始めの狙いのずれ。艇ごとに 1 回）。
import type { BoatInput } from './boat-motion';
import { RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE } from './raid-data';
import { raidDecoyStep } from './raid-decoy';
import { raidStationStep, raidStealthSide } from './raid-station';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_RUN_IN, RAID_PH_WITHDRAW, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive, raidSquadTorpedoes } from './raid-units';
import { bearingDeg } from './ship-ai';
import { raidWaveStep, raidWaveWithdrawDeg } from './raid-waves';
import { startSmoke } from './smoke';
import { interceptHeadingDeg, velocityFromHeading } from './torpedo-solver';
import { clamp, wrapDeg180, wrapDeg360 } from './units';

/** 旗艦までの距離の二乗 */
export function raidFlagDist2(w: RaidWorld, b: RaidBoat): number {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const dx = f.x - b.state.x;
  const dy = f.y - b.state.y;
  return dx * dx + dy * dy;
}

/** 速さ speedMps の物が旗艦に会う針路（解けなければ今の方位）。旗艦の速度は scratch.vel に残る */
export function raidInterceptDeg(w: RaidWorld, x: number, y: number, speedMps: number): number {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const v = w.scratch.vel;
  velocityFromHeading(f.headingDeg, f.speedMps, v);
  return interceptHeadingDeg(x, y, speedMps, f.x, f.y, v.x, v.y) ?? bearingDeg(x, y, f.x, f.y);
}

/** 撃つ段へ: 艇ごとに狙いのずれを引く（全速 ± aim_error_full_deg・静音以下 ± aim_error_silent_deg・間は速さで直線）。記録（撃ち始めの秒・距離・撃つ前に見つかっていたか） */
export function raidBeginAttack(w: RaidWorld, sq: RaidSquad, lead: RaidBoat): void {
  const po = w.setup.rules.doctrines;
  const bp = w.setup.boat;
  sq.phase = RAID_PH_ATTACK;
  sq.attackLeftS = po.attackWindowS;
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (!raidBoatActive(b)) continue;
    const f = clamp((b.state.speedMps - bp.silentMaxMps) / (bp.speedMaxMps - bp.silentMaxMps), 0, 1);
    b.aimErrDeg = (w.rng.torpedo.next() * 2 - 1) * (po.aimErrorSilentDeg + (po.aimErrorFullDeg - po.aimErrorSilentDeg) * f);
  }
  if (!(sq.firstFireS >= 0)) {
    sq.firstFireS = w.nowS;
    sq.firstFireRangeM = Math.sqrt(raidFlagDist2(w, lead));
    sq.detectedBeforeFire = sq.detected;
  }
}

export function raidAssaultStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, fireRangeM: number): void {
  if (raidFlagDist2(w, lead) <= fireRangeM * fireRangeM) {
    raidBeginAttack(w, sq, lead);
    return;
  }
  out.headingDeg = raidInterceptDeg(w, lead.state.x, lead.state.y, w.setup.boat.speedMaxMps);
  out.speed01 = 1;
}

/** 奇襲の 1 波の隊の数（v0.10.3 IP2）: wave_size と、奇襲の役の隊の数 ÷ waves_max の切り上げの大きい方（隊が多くても波は waves_max まで。8 隊の陽動＋奇襲は 4 隊・3 隊の 2 波。4 隊までは wave_size 2 のまま） */
export function raidStealthWaveSize(w: RaidWorld): number {
  const st = w.setup.rules.doctrines.stealth;
  let count = 0;
  for (let i = 0; i < w.squads.length; i++) if (w.squads[i]!.role === RAID_ROLE_STEALTH) count++;
  return Math.max(st.waveSize, Math.ceil(count / st.wavesMax));
}

/**
 * 奇襲の波: 奇襲の役の隊を番号の順に 1 波 raidStealthWaveSize 隊ずつの波に分ける。寄り始めてよいのは、前の波の隊がみな撃ち終えたか破れたか居なくなり、同じ波の隊（破れていない・まだ円へ向かっている）が
 * みな着いている時（そろって寄る。ばらばらに寄ると先に見つかった隊が旗艦を逃がし、後の隊の奇襲が破れる。大勢で一度に寄ると護衛に見つかりやすい）
 */
function waveReady(w: RaidWorld, sq: RaidSquad): boolean {
  const size = raidStealthWaveSize(w);
  let rank = 0;
  for (let i = 0; i < sq.index; i++) if (w.squads[i]!.role === RAID_ROLE_STEALTH) rank++;
  const wave = Math.floor(rank / size);
  let k = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o.role !== RAID_ROLE_STEALTH) continue;
    const ow = Math.floor(k++ / size);
    if (o === sq || o.manual || o.blown || o.phase > RAID_PH_ATTACK) continue;
    if (ow < wave) return false;
    if (ow === wave && o.phase === RAID_PH_APPROACH && !o.ready) return false;
  }
  return true;
}

/** 一緒に寄っている奇襲の隊のどれかが撃ち始めたか破れたか */
function waveBroken(w: RaidWorld, sq: RaidSquad): boolean {
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o !== sq && o.role === RAID_ROLE_STEALTH && (o.phase === RAID_PH_ATTACK || (o.blown && o.phase <= RAID_PH_ATTACK))) return true;
  }
  return false;
}

/**
 * 寄り始める時の転舵（艇首から、speedMps で旗艦に会う針路まで）が run_in_turn_deg の内か（v0.10.1 IP1）: 前から点へ戻ってきて艦隊の向きへ回る途中の隊は、向きが揃うまで「着いた」に数えない
 * （後ろ向きのまま寄り始めて U ターンしない）
 */
function runInTurnOk(w: RaidWorld, lead: RaidBoat, speedMps: number): boolean {
  return Math.abs(wrapDeg180(raidInterceptDeg(w, lead.state.x, lead.state.y, speedMps) - lead.state.headingDeg)) <= w.setup.rules.doctrines.stealth.runInTurnDeg;
}

function stealthStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, realDt: number): void {
  const st = w.setup.rules.doctrines.stealth;
  const bp = w.setup.boat;
  if (sq.lit) sq.blown = true;
  if (sq.blown) {
    raidAssaultStep(w, sq, lead, out, st.blownFireRangeM);
    return;
  }
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const d2 = raidFlagDist2(w, lead);
  const silent01 = (bp.silentMaxMps * st.silentSpeedFrac) / bp.speedMaxMps;
  if (sq.phase === RAID_PH_RUN_IN) {
    // 近くまで寄れたか、一緒に寄った奇襲の隊が撃ち始めた・破れた（旗艦が逃げ始める）なら、破れた時の距離の内でそろって撃つ
    if (d2 <= st.fireRangeM * st.fireRangeM || (d2 <= st.blownFireRangeM * st.blownFireRangeM && waveBroken(w, sq))) {
      raidBeginAttack(w, sq, lead);
      return;
    }
    out.headingDeg = raidInterceptDeg(w, lead.state.x, lead.state.y, bp.silentMaxMps * st.silentSpeedFrac);
    out.speed01 = silent01;
    return;
  }
  sq.sideDeg = raidStealthSide(w, sq, bearingDeg(f.x, f.y, lead.state.x, lead.state.y), Math.sqrt(d2), realDt);
  raidStationStep(w, sq, lead, out, sq.sideDeg, st.standoffM);
  if (sq.ready) sq.ready = runInTurnOk(w, lead, bp.silentMaxMps * st.silentSpeedFrac);
  if (sq.ready && waveReady(w, sq)) {
    sq.phase = RAID_PH_RUN_IN;
    out.headingDeg = raidInterceptDeg(w, lead.state.x, lead.state.y, bp.silentMaxMps * st.silentSpeedFrac);
    out.speed01 = silent01;
  }
}

/** 側面の役（包囲連携）: 割り当てられた正横（sideDeg＝旗艦から見た方位。core/raid-doctrine が割り振る）へ円を回って待ち、合図（released）で全速で寄って flank.fire_range_m で撃つ。待つ間に照らされたら着いた扱い（合図を待たせない） */
function flankStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput): void {
  const fk = w.setup.rules.doctrines.flank;
  if (sq.phase === RAID_PH_APPROACH && sq.released) sq.phase = RAID_PH_RUN_IN;
  if (sq.phase === RAID_PH_RUN_IN) {
    raidAssaultStep(w, sq, lead, out, fk.fireRangeM);
    return;
  }
  // 正横は全体方針が割り振る（core/raid-doctrine）。割り振りの無いまま来たら（守り）右舷か印の側の正横
  if (Number.isNaN(sq.sideDeg)) sq.sideDeg = wrapDeg360(w.ships[RAID_FLAGSHIP]!.aiState.patrolHeadingDeg + (sq.flankSign < 0 ? -90 : 90));
  raidStationStep(w, sq, lead, out, sq.sideDeg, fk.standoffM);
  if (sq.ready) sq.ready = runInTurnOk(w, lead, w.setup.boat.speedMaxMps);
  if (sq.lit) sq.ready = true;
}

/** 離脱: 煙幕を張り（見つかっている間は張り直す）、旗艦から真っ直ぐ遠ざかって最寄りの縁から海域を出る */
function withdrawStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput): void {
  const su = w.setup;
  if (sq.detected) startSmoke(sq.smoke, su.smoke);
  const f = w.ships[RAID_FLAGSHIP]!.state;
  out.headingDeg = raidWaveWithdrawDeg(w, sq, bearingDeg(f.x, f.y, lead.state.x, lead.state.y));
  out.speed01 = su.rules.doctrines.withdrawSpeed01;
}

/**
 * 隊長艇の指令を out に書く（寄る・回る・離れる段）。撃つ段（RAID_PH_ATTACK）へ移ったステップと撃つ段の間は out を書かない（core/raid-squads が艇ごとに狙う）。
 * 人が操縦している隊は呼ばない
 */
export function raidPolicyStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, realDt: number, out: BoatInput): void {
  if (sq.phase === RAID_PH_ATTACK) return;
  if (sq.phase === RAID_PH_WITHDRAW) {
    withdrawStep(w, sq, lead, out);
    return;
  }
  if (raidSquadTorpedoes(sq) === 0) {
    sq.phase = RAID_PH_WITHDRAW;
    withdrawStep(w, sq, lead, out);
    return;
  }
  if (sq.role === RAID_ROLE_DECOY) raidDecoyStep(w, sq, lead, out, realDt);
  else if (sq.role === RAID_ROLE_STEALTH) stealthStep(w, sq, lead, out, realDt);
  else if (sq.role === RAID_ROLE_FLANK) flankStep(w, sq, lead, out);
  else if (sq.role === RAID_ROLE_WAVE) raidWaveStep(w, sq, lead, out);
  else raidAssaultStep(w, sq, lead, out, w.setup.rules.doctrines.assault.fireRangeM);
  if (sq.phase === RAID_PH_WITHDRAW) withdrawStep(w, sq, lead, out);
}
