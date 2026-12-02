// 殴り込みモード（v0.10.0 S0）の方針（ユーザーの決め U-A1: 隊ごとに方針を選び、進路は方針が決める）。隊長艇の指令（針路・速さ）と段の移り・撃ち始めをここで決める。
// 強襲: 全速で旗艦の見越し点へ寄り、fire_range_m で撃つ。奇襲: 巡航 → 静音で standoff_m の円を回って探照灯の向いていない側の正横へ着き、wave_size 隊ずつの波でそろって静音のまま寄り、
// 近くで撃つ（照らされたら破れて強襲。同じ波の隊が撃ち始めたら破れた時の距離の内でそろって撃つ）。陽動: 全速で orbit_m の輪へ寄り、ほかの攻める隊の反対側の正横を行き来して機銃の閃光で
// 見つかり続け、照らされたら煙幕（ほかの隊が撃ち終えれば強襲に変わる）。自動: 寄っている間だけ役を選び直す。離脱: 煙幕を張り、旗艦から真っ直ぐ遠ざかって最寄りの縁から出る。
// 包囲連携（v0.10.1）の口: 役は RAID_POLICY_* の番号（4 が予約）で、raidPolicyStep の役の分かれに 1 行足す（ほかの隊の方位・段・着いたか ready・撃ち始めた秒は RaidSquad から読める。
// そろって寄る・そろって撃つは奇襲の波 waveReady・waveBroken と同じ形）。data の enabled に無い方針は検査が止める。
// Phaser 非依存・毎ステップ確保しない。乱数は seed+56（陽動の振りの最初の向き）と seed+55（撃ち始めの狙いのずれ。艇ごとに 1 回）。
import type { BoatInput } from './boat-motion';
import { RAID_POLICY_ASSAULT, RAID_POLICY_AUTO, RAID_POLICY_DECOY, RAID_POLICY_STEALTH } from './raid-data';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_ORBIT, RAID_PH_RUN_IN, RAID_PH_WITHDRAW, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive, raidSquadActive, raidSquadTorpedoes } from './raid-units';
import { bearingDeg } from './ship-ai';
import { startSmoke } from './smoke';
import { interceptHeadingDeg, velocityFromHeading } from './torpedo-solver';
import { clamp, degToRad, wrapDeg180 } from './units';

/** 旗艦までの距離の二乗 */
function flagDist2(w: RaidWorld, b: RaidBoat): number {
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

/** ほかにまだ攻めている味方がいるか（寄っている・撃っている隊、魚雷を持つ味方の駆逐艦）。陽動が強襲に変わる・自動が陽動を置くかの判断 */
function othersAttacking(w: RaidWorld, sq: RaidSquad): boolean {
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o === sq) continue;
    if ((o.phase === RAID_PH_APPROACH || o.phase === RAID_PH_RUN_IN || o.phase === RAID_PH_ATTACK) && raidSquadTorpedoes(o) > 0) return true;
  }
  for (let i = 0; i < w.allies.length; i++) if (w.allies[i]!.afloat && w.allies[i]!.torpedoesLeft > 0) return true;
  return false;
}

/** 自動の役（寄っている間だけ）: まだ攻める隊が decoy_min_squads 以上で、ほかに陽動がいなければ番号の小さい自動の隊が陽動。ほかは見つかっていなければ奇襲・見つかっていれば強襲 */
function autoRole(w: RaidWorld, sq: RaidSquad): number {
  let attacking = 0;
  let decoyElsewhere = false;
  let lowestAuto = -1;
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o.phase > RAID_PH_ATTACK || raidSquadTorpedoes(o) === 0) continue;
    attacking++;
    if (o !== sq && o.role === RAID_POLICY_DECOY && (o.policy !== RAID_POLICY_AUTO || o.phase === RAID_PH_ORBIT)) decoyElsewhere = true;
    if (o.policy === RAID_POLICY_AUTO && o.phase <= RAID_PH_ORBIT && lowestAuto < 0) lowestAuto = i;
  }
  if (attacking >= w.setup.rules.policies.auto.decoyMinSquads && !decoyElsewhere && lowestAuto === sq.index) return RAID_POLICY_DECOY;
  return sq.lit ? RAID_POLICY_ASSAULT : RAID_POLICY_STEALTH;
}

/** 撃つ段へ: 艇ごとに狙いのずれを引く（全速 ± aim_error_full_deg・静音以下 ± aim_error_silent_deg・間は速さで直線）。記録（撃ち始めの秒・距離・撃つ前に見つかっていたか） */
export function raidBeginAttack(w: RaidWorld, sq: RaidSquad, lead: RaidBoat): void {
  const po = w.setup.rules.policies;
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
    sq.firstFireRangeM = Math.sqrt(flagDist2(w, lead));
    sq.detectedBeforeFire = sq.detected;
  }
}

function assaultStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, fireRangeM: number): void {
  if (flagDist2(w, lead) <= fireRangeM * fireRangeM) {
    raidBeginAttack(w, sq, lead);
    return;
  }
  out.headingDeg = raidInterceptDeg(w, lead.state.x, lead.state.y, w.setup.boat.speedMaxMps);
  out.speed01 = 1;
}

/** 奇襲の側: 旗艦の左右の正横のうち、点いている探照灯（と目標を持つ艦の目）の向きの合計から遠い方。どの艦も何も見ていなければ今いる側に近い方 */
function chooseSide(w: RaidWorld, curDeg: number): number {
  const flag = w.ships[RAID_FLAGSHIP]!;
  let lx = 0;
  let ly = 0;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking || s.target < 0) continue;
    const a = degToRad(s.gunnery.light.on ? s.gunnery.light.bearingDeg : bearingDeg(s.state.x, s.state.y, flag.state.x, flag.state.y) + 180);
    lx += Math.sin(a);
    ly -= Math.cos(a);
  }
  const b1 = flag.aiState.patrolHeadingDeg + 90;
  const b2 = flag.aiState.patrolHeadingDeg - 90;
  if (lx !== 0 || ly !== 0) {
    const a1 = degToRad(b1);
    return Math.sin(a1) * lx - Math.cos(a1) * ly <= 0 ? b1 : b2; // b2 は b1 の反対なので内積の符号だけで決まる
  }
  return Math.abs(wrapDeg180(b1 - curDeg)) <= Math.abs(wrapDeg180(b2 - curDeg)) ? b1 : b2;
}

/**
 * 奇襲の波: 奇襲の役の隊を番号の順に wave_size 隊ずつの波に分ける。寄り始めてよいのは、前の波の隊がみな撃ち終えたか破れたか居なくなり、同じ波の隊（破れていない・まだ円へ向かっている）が
 * みな着いている時（そろって寄る。ばらばらに寄ると先に見つかった隊が旗艦を逃がし、後の隊の奇襲が破れる。大勢で一度に寄ると護衛に見つかりやすい）
 */
function waveReady(w: RaidWorld, sq: RaidSquad): boolean {
  const size = w.setup.rules.policies.stealth.waveSize;
  let rank = 0;
  for (let i = 0; i < sq.index; i++) if (w.squads[i]!.role === RAID_POLICY_STEALTH) rank++;
  const wave = Math.floor(rank / size);
  let k = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o.role !== RAID_POLICY_STEALTH) continue;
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
    if (o !== sq && o.role === RAID_POLICY_STEALTH && (o.phase === RAID_PH_ATTACK || (o.blown && o.phase <= RAID_PH_ATTACK))) return true;
  }
  return false;
}

function stealthStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, realDt: number): void {
  const st = w.setup.rules.policies.stealth;
  const bp = w.setup.boat;
  if (sq.lit) sq.blown = true;
  if (sq.blown) {
    assaultStep(w, sq, lead, out, st.blownFireRangeM);
    return;
  }
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const d2 = flagDist2(w, lead);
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
  const cur = bearingDeg(f.x, f.y, lead.state.x, lead.state.y);
  sq.sideTimerS -= realDt;
  if (sq.sideTimerS <= 0) {
    sq.sideTimerS = st.sideReviewS;
    sq.sideDeg = chooseSide(w, cur);
  }
  const diff = wrapDeg180(sq.sideDeg - cur);
  const d = Math.sqrt(d2);
  sq.ready = Math.abs(diff) <= st.arriveDeg && d <= st.standoffM + st.arriveBandM;
  if (sq.ready && waveReady(w, sq)) {
    sq.phase = RAID_PH_RUN_IN;
    out.headingDeg = raidInterceptDeg(w, lead.state.x, lead.state.y, bp.silentMaxMps * st.silentSpeedFrac);
    out.speed01 = silent01;
    return;
  }
  // 円の上を側へ arc_step_deg ずつ先の点へ（円の外にいれば寄りながら・内にいれば離れながら回る）
  const step = clamp(diff, -st.arcStepDeg, st.arcStepDeg);
  const a = degToRad(cur + step);
  out.headingDeg = bearingDeg(lead.state.x, lead.state.y, f.x + Math.sin(a) * st.standoffM, f.y - Math.cos(a) * st.standoffM);
  out.speed01 = d > st.quietM ? bp.speedCruiseMps / bp.speedMaxMps : silent01;
}

function decoyStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, realDt: number): void {
  const de = w.setup.rules.policies.decoy;
  const others = othersAttacking(w, sq);
  if (!others || raidSquadActive(sq) < de.minBoats) {
    // 引く相手がいない: 魚雷を持って帰らず強襲に変わる（attack_when_alone）か離脱
    if (de.attackWhenAlone && raidSquadTorpedoes(sq) > 0 && raidSquadActive(sq) >= de.minBoats) {
      sq.role = RAID_POLICY_ASSAULT;
      sq.phase = RAID_PH_APPROACH;
      sq.decoyDone = true;
      assaultStep(w, sq, lead, out, w.setup.rules.policies.assault.fireRangeM);
    } else {
      sq.phase = RAID_PH_WITHDRAW;
    }
    return;
  }
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const d = Math.sqrt(flagDist2(w, lead));
  const toF = bearingDeg(lead.state.x, lead.state.y, f.x, f.y);
  out.speed01 = 1;
  if (sq.phase === RAID_PH_APPROACH) {
    if (d > de.orbitM + de.orbitBandM) {
      out.headingDeg = toF;
      return;
    }
    sq.phase = RAID_PH_ORBIT;
    sq.zigSign = w.rng.policy.next() < 0.5 ? 1 : -1;
    sq.zigTimerS = de.zigzagS;
  }
  // 輪の上の居場所: ほかの攻める隊の反対側の正横（敵の目をそちらへ向ける）。そこから loiter_arc_deg の内は行き来し、外なら近い回りで戻る
  const diff = wrapDeg180(raidDecoySide(w, sq) - (toF + 180));
  if (Math.abs(diff) > de.loiterArcDeg) sq.orbitSign = diff > 0 ? -1 : 1;
  sq.zigTimerS -= realDt;
  if (sq.zigTimerS <= 0) {
    sq.zigTimerS += de.zigzagS;
    sq.zigSign = -sq.zigSign;
  }
  // 輪の接線 ＋ 輪からのずれの分だけ内外へ ＋ 振り
  const radial = clamp((d - de.orbitM) / de.orbitBandM, -1, 1) * de.orbitCorrectDeg;
  out.headingDeg = toF + sq.orbitSign * (90 - radial) + sq.zigSign * de.zigzagDeg;
  for (let i = 0; i < sq.boats.length; i++) if (raidBoatActive(sq.boats[i]!)) sq.boats[i]!.flashLeftS = de.flashHoldS;
  if (sq.lit) startSmoke(sq.smoke, w.setup.smoke);
}

/** 陽動の居場所（旗艦から見た方位）: 旗艦の左右の正横のうち、ほかの攻める隊（寄っている・撃っている）の隊長艇の方位の合計から遠い方 */
export function raidDecoySide(w: RaidWorld, sq: RaidSquad | null): number {
  const flag = w.ships[RAID_FLAGSHIP]!;
  let ox = 0;
  let oy = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o === sq || o.leader < 0 || o.phase > RAID_PH_ATTACK || o.role === RAID_POLICY_DECOY) continue;
    const lb = o.boats[o.leader]!.state;
    const a = degToRad(bearingDeg(flag.state.x, flag.state.y, lb.x, lb.y));
    ox += Math.sin(a);
    oy -= Math.cos(a);
  }
  const b1 = flag.aiState.patrolHeadingDeg + 90;
  const a1 = degToRad(b1);
  return Math.sin(a1) * ox - Math.cos(a1) * oy <= 0 ? b1 : b1 + 180;
}

/** 離脱: 煙幕を張り（見つかっている間は張り直す）、旗艦から真っ直ぐ遠ざかって最寄りの縁から海域を出る */
function withdrawStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput): void {
  const su = w.setup;
  if (sq.detected) startSmoke(sq.smoke, su.smoke);
  const f = w.ships[RAID_FLAGSHIP]!.state;
  out.headingDeg = bearingDeg(f.x, f.y, lead.state.x, lead.state.y);
  out.speed01 = su.rules.policies.withdrawSpeed01;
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
  if (sq.policy === RAID_POLICY_AUTO && sq.phase === RAID_PH_APPROACH && !sq.blown && !sq.decoyDone) sq.role = autoRole(w, sq);
  if (sq.role === RAID_POLICY_DECOY) decoyStep(w, sq, lead, out, realDt);
  else if (sq.role === RAID_POLICY_STEALTH) stealthStep(w, sq, lead, out, realDt);
  else assaultStep(w, sq, lead, out, w.setup.rules.policies.assault.fireRangeM);
  if (sq.phase === RAID_PH_WITHDRAW) withdrawStep(w, sq, lead, out);
}
