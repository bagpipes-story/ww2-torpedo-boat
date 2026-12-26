// 殴り込みモード（v0.10.3 IP2）の夜明けの締め切り。実機のユーザーの感想（2026-12-08「行動が遅くて魚雷撃たずに夜明けになることがありました」）の直し: 寄る前に待っている隊
// （陽動の輪・奇襲の円と静音の寄り・側面の合図待ち）は、全速で撃つ距離まで寄る秒 × approach_factor ＋ 撃った魚雷がその距離を走る秒 ＋ margin_s を夜明けまでの残りが切れば、待つのをやめて
// 全速で寄って撃つ（奇襲は破れた扱い＝blown_fire_range_m・側面は合図＝flank.fire_range_m・陽動は強襲に変わる＝assault.fire_range_m）。強襲の役・撃つ段より後の隊・人が操縦している隊・
// 魚雷の無い隊は替えない。秒は実秒（夜明けの時計と同じ）・距離は旗艦まで（逃げる旗艦を追う分は approach_factor が持つ）。夜で初めて突撃させたステップの秒を w.dawnRushS に残す
// （systems/raid-battle が出来事の行で 1 回知らせる。その後は陽動を新しく選ばない＝core/raid-doctrine）。Phaser 非依存・毎ステップ確保しない・乱数なし。
import { RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE } from './raid-data';
import { raidFlagDist2 } from './raid-policy';
import { RAID_PH_APPROACH, RAID_PH_ORBIT, RAID_PH_RUN_IN, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidSquadTorpedoes } from './raid-units';

/** 撃つ距離 fireRangeM で撃つなら、もう突撃しないと夜明けまでに魚雷が届かないか（残りの実秒 ≤ 寄る秒 × approach_factor ＋ 魚雷の秒 ＋ margin_s） */
export function raidDawnLate(w: RaidWorld, lead: RaidBoat, fireRangeM: number): boolean {
  const su = w.setup;
  const dl = su.rules.doctrines.deadline;
  const d = Math.sqrt(raidFlagDist2(w, lead));
  const runS = (Math.max(0, d - fireRangeM) / (su.boat.speedMaxMps * su.timeScale)) * dl.approachFactor;
  const torpedoS = fireRangeM / (su.torpedo.speedMps * su.timeScale);
  return su.stage.durationS - w.nowS <= runS + torpedoS + dl.marginS;
}

/** 待っている隊なら突撃した後に撃つ距離、待っていない（締め切りで替えない）隊は NaN */
function waitingFireRangeM(w: RaidWorld, sq: RaidSquad): number {
  const po = w.setup.rules.doctrines;
  if (sq.manual || sq.leader < 0 || raidSquadTorpedoes(sq) === 0) return NaN;
  if (sq.role === RAID_ROLE_DECOY) return sq.phase === RAID_PH_APPROACH || sq.phase === RAID_PH_ORBIT ? po.assault.fireRangeM : NaN;
  if (sq.role === RAID_ROLE_STEALTH) return !sq.blown && (sq.phase === RAID_PH_APPROACH || sq.phase === RAID_PH_RUN_IN) ? po.stealth.blownFireRangeM : NaN;
  if (sq.role === RAID_ROLE_FLANK) return sq.phase === RAID_PH_APPROACH && !sq.released ? po.flank.fireRangeM : NaN;
  if (sq.role === RAID_ROLE_WAVE) return sq.phase === RAID_PH_APPROACH && !sq.released ? po.waves.fireRangeM : NaN;
  return NaN;
}

/** 夜明けの締め切りの 1 ステップ（core/raid-doctrine が役の割り振りの後に呼ぶ）: 間に合わなくなる待っている隊を突撃させる */
export function stepRaidDeadline(w: RaidWorld): void {
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    const fr = waitingFireRangeM(w, sq);
    if (Number.isNaN(fr) || !raidDawnLate(w, sq.boats[sq.leader]!, fr)) continue;
    if (sq.role === RAID_ROLE_STEALTH) sq.blown = true;
    else if (sq.role === RAID_ROLE_FLANK || sq.role === RAID_ROLE_WAVE) sq.released = true;
    else {
      sq.role = RAID_ROLE_ASSAULT;
      sq.phase = RAID_PH_APPROACH;
      sq.decoyDone = true;
    }
    if (Number.isNaN(w.dawnRushS)) w.dawnRushS = w.nowS;
  }
}
