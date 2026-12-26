// 殴り込みモード（v0.10.0 S0）の unit（艇 12 ＋ 味方の駆逐艦 2）の小さな読み書き: 生きている unit の位置・煙幕の遮り・沈没・隊長艇の振り替え・人の操縦の旗。Phaser 非依存・確保しない。
import type { BoatState } from './boat-motion';
import { RAID_ROLE_FLANK } from './raid-data';
import { RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_WITHDRAW, type RaidAlly, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { losBlocked } from './smoke';

/** unit u（艇は 0〜、味方の駆逐艦はその後ろ）の位置。沈んだ・海域を出た unit は null */
export function raidUnitState(w: RaidWorld, u: number): BoatState | null {
  if (u < w.boats.length) {
    const b = w.boats[u]!;
    return b.afloat && !b.gone ? b.state : null;
  }
  const a = w.allies[u - w.boats.length]!;
  return a.afloat && !a.gone ? a.state : null;
}

/** 線分がどれかの隊の煙幕に遮られているか（煙の無い隊は activeSmoke が 0 で飛ばす） */
export function raidSmokeBlocked(w: RaidWorld, ax: number, ay: number, bx: number, by: number): boolean {
  const p = w.setup.smoke;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.smokeLive && losBlocked(sq.smoke, p, ax, ay, bx, by)) return true;
  }
  return false;
}

/** 艇が戦える（浮いていて海域の中） */
export function raidBoatActive(b: RaidBoat): boolean {
  return b.afloat && !b.gone;
}

/** 隊の浮いていて海域の中の艇の数 */
export function raidSquadActive(sq: RaidSquad): number {
  let n = 0;
  for (let i = 0; i < sq.boats.length; i++) if (raidBoatActive(sq.boats[i]!)) n++;
  return n;
}

/** 隊のまだ撃てる魚雷（戦える艇の残り＋斉射の途中） */
export function raidSquadTorpedoes(sq: RaidSquad): number {
  let n = 0;
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (raidBoatActive(b)) n += b.torpedoesLeft;
  }
  return n;
}

/** 隊長艇（戦える艇のうち slot が最小）を決め直し、いなければ段を終わり（離脱か全滅）にする。戻りは隊長艇か null */
export function raidRefreshLeader(sq: RaidSquad): RaidBoat | null {
  let anyGone = false;
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (raidBoatActive(b)) {
      sq.leader = i;
      return b;
    }
    if (b.gone) anyGone = true;
  }
  sq.leader = -1;
  if (sq.phase !== RAID_PH_GONE && sq.phase !== RAID_PH_LOST) sq.phase = anyGone ? RAID_PH_GONE : RAID_PH_LOST;
  return null;
}

export function raidSinkBoat(w: RaidWorld, b: RaidBoat): void {
  if (!b.afloat) return;
  b.afloat = false;
  b.sunkAtS = w.nowS;
  b.salvoLeft = 0;
  w.squads[b.squad]!.sunk++;
  w.fx?.onUnitSunk(b.unit);
}

export function raidSinkAlly(w: RaidWorld, a: RaidAlly): void {
  if (!a.afloat) return;
  a.afloat = false;
  a.sunkAtS = w.nowS;
  a.salvoLeft = 0;
  w.fx?.onUnitSunk(a.unit);
}

/**
 * 人が隊 i に乗る・降りる（ユーザーの決め U-A1: 乗っている間は方針が隊長艇を動かさず manualInput を読み、降りれば方針に戻る）。
 * 降りた隊は魚雷が残っていれば寄り直し（役は次のステップに艦隊の全体方針が割り振り直す＝core/raid-doctrine）、無ければ離脱。撃っている最中と終わった隊は段を変えない。模擬は呼ばない
 * （v0.10.1 S1a から戦闘の画面の systems/raid-battle が乗り換えで呼ぶ。降りるのは core/raid-manual の raidLeaveSquad）
 */
export function raidSetManual(w: RaidWorld, i: number, on: boolean): void {
  const sq = w.squads[i]!;
  if (sq.manual === on) return;
  sq.manual = on;
  if (on) {
    sq.manualInput.headingDeg = NaN;
    sq.manualInput.speed01 = 0;
    return;
  }
  if (sq.phase === RAID_PH_ATTACK || sq.phase === RAID_PH_GONE || sq.phase === RAID_PH_LOST) return;
  sq.phase = raidSquadTorpedoes(sq) > 0 ? RAID_PH_APPROACH : RAID_PH_WITHDRAW;
  sq.blown = false;
  sq.ready = false;
  sq.holdAtS = NaN;
  sq.released = false;
  sq.wave = -1; // 波状攻撃は降りた所から波を割り振り直す
  // 奇襲の側は降りた所から選び直す（側面の役の正横は全体方針が割り振ったまま）。円を回る向きはどの役も選び直す
  if (sq.role !== RAID_ROLE_FLANK) sq.sideDeg = NaN;
  sq.sideTimerS = 0;
  sq.circleSign = 0;
}
