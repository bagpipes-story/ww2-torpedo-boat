// 殴り込みモード（v0.10.0 S0・S0b で core/raid-policy から分けた）の陽動の役: 全速で旗艦から orbit_m の輪へ寄り、ほかの攻める隊の反対側の正横を中心に行き来して、機銃の閃光で見つかり続け、
// 照らされたら煙幕。ほかに攻める味方がいなくなれば強襲に変わる（attack_when_alone。魚雷を持ち帰らない）か離脱。味方の駆逐艦（core/raid-ally）も同じ側（raidDecoySide）に居る。
// Phaser 非依存・毎ステップ確保しない。乱数は seed+56（振りの最初の向き）。
import type { BoatInput } from './boat-motion';
import { RAID_ROLE_ASSAULT, RAID_ROLE_DECOY } from './raid-data';
import { raidAssaultStep, raidFlagDist2 } from './raid-policy';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_ORBIT, RAID_PH_RUN_IN, RAID_PH_WITHDRAW, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive, raidSquadActive, raidSquadTorpedoes } from './raid-units';
import { bearingDeg } from './ship-ai';
import { startSmoke } from './smoke';
import { clamp, degToRad, wrapDeg180 } from './units';

/** ほかにまだ攻めている味方がいるか（寄っている・撃っている隊、魚雷を持つ味方の駆逐艦）。陽動が強襲に変わる判断 */
export function raidOthersAttacking(w: RaidWorld, sq: RaidSquad): boolean {
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o === sq) continue;
    if ((o.phase === RAID_PH_APPROACH || o.phase === RAID_PH_RUN_IN || o.phase === RAID_PH_ATTACK) && raidSquadTorpedoes(o) > 0) return true;
  }
  for (let i = 0; i < w.allies.length; i++) if (w.allies[i]!.afloat && w.allies[i]!.torpedoesLeft > 0) return true;
  return false;
}

export function raidDecoyStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, realDt: number): void {
  const de = w.setup.rules.doctrines.decoy;
  const others = raidOthersAttacking(w, sq);
  if (!others || raidSquadActive(sq) < de.minBoats) {
    // 引く相手がいない: 魚雷を持って帰らず強襲に変わる（attack_when_alone）か離脱
    if (de.attackWhenAlone && raidSquadTorpedoes(sq) > 0 && raidSquadActive(sq) >= de.minBoats) {
      sq.role = RAID_ROLE_ASSAULT;
      sq.phase = RAID_PH_APPROACH;
      sq.decoyDone = true;
      raidAssaultStep(w, sq, lead, out, w.setup.rules.doctrines.assault.fireRangeM);
    } else {
      sq.phase = RAID_PH_WITHDRAW;
    }
    return;
  }
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const d = Math.sqrt(raidFlagDist2(w, lead));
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
    if (o === sq || o.leader < 0 || o.phase > RAID_PH_ATTACK || o.role === RAID_ROLE_DECOY) continue;
    const lb = o.boats[o.leader]!.state;
    const a = degToRad(bearingDeg(flag.state.x, flag.state.y, lb.x, lb.y));
    ox += Math.sin(a);
    oy -= Math.cos(a);
  }
  const b1 = flag.aiState.patrolHeadingDeg + 90;
  const a1 = degToRad(b1);
  return Math.sin(a1) * ox - Math.cos(a1) * oy <= 0 ? b1 : b1 + 180;
}
