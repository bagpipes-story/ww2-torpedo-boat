// 殴り込みモード（v0.10.1 S1a）の人の操縦: 乗っている隊（core/raid-units の raidSetManual が manual を立てた隊。ユーザーの決め U-A1 の［切替］の乗り換え）の手撃ちの魚雷・降りる・次の隊・隊長艇の読み。
// 手撃ち（raidManualFire）: 隊の戦える艇がみな、自分の今の艇首の向きへ count 本（1＝タップ・2〜4＝長押しの扇。0 は残り全部）を、方針の撃つ段と同じ斉射の仕掛け
// （salvoLeft・salvoCount・salvoTimerS・salvoHeadingDeg＝salvo_interval_s おきに 1 本・扇は隣どうし salvo_spacing_deg・左右の舷を交互に）で撃つ。斉射を進めるのは raidStepManualSalvos
// （core/raid-squads の stepSquad が人の操縦の隊だけ呼ぶ＝模擬は manual を立てない＝v0.10.0 の模擬の表は 1 ビットも同じ。tests/raid-manual）。
// 機銃（raidManualGun。押している間）: 艦には効かず、陽動の閃光の規則（flashLeftS＝doctrines.decoy の flash_hold_s の間 flash_reveal_m の内の敵に見つかる。core/raid-enemy）だけ。
// 降りる（raidLeaveSquad）: 撃ちかけの手撃ちの斉射を捨て（残りの魚雷は持ったまま）、raidSetManual(false)＝方針に戻る。Phaser 非依存・確保しない。
import { raidRocketCall } from './raid-rockets';
import { raidLaunch, raidSalvoHeading } from './raid-torpedoes';
import { RAID_END_NONE, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidBoatActive, raidSetManual } from './raid-units';

/** 隊の今の隊長艇（戦える艇のうち slot が最小。いなければ null）。sq.leader は隊のステップで決め直すので、その間に沈んだ艇を読まないための読み口（書かない） */
export function raidLeaderOf(sq: RaidSquad): RaidBoat | null {
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (raidBoatActive(b)) return b;
  }
  return null;
}

/** 乗れる隊（戦える艇がいる）か */
export function raidSquadBoardable(sq: RaidSquad): boolean {
  return raidLeaderOf(sq) !== null;
}

/**
 * from の次（番号の順に回る）の乗れる隊の番号。from のほかに乗れる隊が無ければ、from が乗れれば from・乗れなければ -1。
 * from が -1 なら 0 番から探す
 */
export function raidNextSquad(w: RaidWorld, from: number): number {
  const n = w.squads.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + k) % n) + n) % n;
    if (i !== from && raidSquadBoardable(w.squads[i]!)) return i;
  }
  return from >= 0 && from < n && raidSquadBoardable(w.squads[from]!) ? from : -1;
}

/**
 * 手撃ち: 隊 i（人が操縦している隊だけ）の戦える艇がみな、今の艇首の向きへ count 本（0 は残り全部）。斉射の途中の艇・魚雷の無い艇は撃たない。
 * 決着の後は撃たない。戻りは撃ち始めた艇の数（0 なら何もしていない）
 */
export function raidManualFire(w: RaidWorld, i: number, count: number): number {
  const sq = w.squads[i];
  if (!sq || !sq.manual || w.end !== RAID_END_NONE) return 0;
  let n = 0;
  for (let k = 0; k < sq.boats.length; k++) {
    const b = sq.boats[k]!;
    if (!raidBoatActive(b) || b.torpedoesLeft <= 0 || b.salvoLeft > 0) continue;
    const c = count > 0 && count < b.torpedoesLeft ? count : b.torpedoesLeft;
    b.salvoLeft = c;
    b.salvoCount = c;
    b.salvoHeadingDeg = b.state.headingDeg;
    b.salvoTimerS = 0;
    n++;
  }
  if (n > 0) raidRocketCall(w, i); // v0.14.0: 魚雷を撃てばロケット弾も（近くに護衛がいれば）
  return n;
}

/**
 * 機銃（押している間、入力の消費ごとに呼ぶ）: 隊 i（人が操縦している隊だけ）の戦える艇がみな撃つ＝閃光の時計 flashLeftS を doctrines.decoy の flash_hold_s に（陽動の役と同じ規則・同じ値。
 * 艦には効かない＝任務の「機銃は艦に効かず撃てば閃光で見つかる」と同じ考えで、殴り込みの世界に艇の弾は無い）。決着の後は撃たない。戻りは撃った艇の数
 */
export function raidManualGun(w: RaidWorld, i: number): number {
  const sq = w.squads[i];
  if (!sq || !sq.manual || w.end !== RAID_END_NONE) return 0;
  if (w.air !== null) w.air.aaSquad = i; // v0.10.4 S2b: 押している間は水上機を先に撃つ（core/raid-air の stepAa。離すと raidManualGunRelease）
  const hold = w.setup.rules.doctrines.decoy.flashHoldS;
  let n = 0;
  for (let k = 0; k < sq.boats.length; k++) {
    const b = sq.boats[k]!;
    if (!raidBoatActive(b)) continue;
    b.flashLeftS = hold;
    n++;
  }
  if (n > 0) raidRocketCall(w, i, hold); // v0.14.0: 押している間、近くの護衛へロケット弾も
  return n;
}

/** v0.10.4 S2b: ［機銃］を離した（入力の消費ごとに先に呼ぶ＝押していればすぐ raidManualGun が書き直す）。水上機のいない面は何もしない */
export function raidManualGunRelease(w: RaidWorld): void {
  if (w.air !== null) w.air.aaSquad = -1;
}

/** 人の操縦の隊の斉射を進める（core/raid-squads の stepSquad が隊長艇の指令の後・艇を動かす前に。realDt は実秒）。撃つ段の attackStep と同じ間隔・扇・舷 */
export function raidStepManualSalvos(w: RaidWorld, sq: RaidSquad, realDt: number): void {
  const su = w.setup;
  for (let i = 0; i < sq.boats.length; i++) {
    const b = sq.boats[i]!;
    if (b.salvoLeft <= 0 || !raidBoatActive(b)) continue;
    b.salvoTimerS -= realDt;
    while (b.salvoLeft > 0 && b.salvoTimerS <= 0) {
      const k = b.salvoCount - b.salvoLeft;
      if (!raidLaunch(w, b.unit, b.state, raidSalvoHeading(b.salvoHeadingDeg, k, b.salvoCount, su.salvoSpacingDeg), k, su.launchOffsetM, su.reliability, su.erraticBiasDeg)) break;
      b.salvoLeft--;
      b.torpedoesLeft--;
      b.salvoTimerS += su.salvoIntervalS;
    }
  }
}

/** 隊 i から降りる: 人の操縦なら撃ちかけの手撃ちの斉射を捨て（残りの魚雷は持ったまま）、方針に戻す（raidSetManual(false)）。人の操縦でなければ何もしない */
export function raidLeaveSquad(w: RaidWorld, i: number): void {
  const sq = w.squads[i];
  if (!sq || !sq.manual) return;
  for (let k = 0; k < sq.boats.length; k++) sq.boats[k]!.salvoLeft = 0;
  raidSetManual(w, i, false);
}
