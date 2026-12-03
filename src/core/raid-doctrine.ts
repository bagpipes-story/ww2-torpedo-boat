// 殴り込みモード（v0.10.0 S0b）の艦隊の全体方針（ユーザーの決め U-A3「部隊ごとの方針は辞めて全体方針に」）: 方針は艦隊に 1 つで、どの隊がどの役（強襲・奇襲・陽動・側面）かをここが割り振る。
// 強襲＝全隊が強襲／陽動＋奇襲＝まだ攻める隊が decoy_min_squads 以上なら番号の小さい隊が陽動・ほかは奇襲（1 隊なら奇襲）／包囲連携＝全隊が側面の役で左右の正横へ分かれ、みな着いたら
// （照らされた隊は着いた扱い・envelop_wait_max_s 待ったら）そろって寄る＝旗艦が片方から艦尾を向けて逃げればもう片方へ艦首を向ける／波状攻撃＝同じく左右へ分かれ、着いた隊から wave_interval_s おきに
// 1 隊ずつ寄る＝前の波に気を取られて向きを変えた旗艦を次の波が撃つ／自動＝夜明けが近ければ強襲・厚い護衛なら包囲連携・ほかは陽動＋奇襲で始め、寄る前の奇襲の隊が switch_detected_s 続けて見つかったら（レーダーや厚い護衛）switch_to に替える。
// 役を替えるのは寄る前の隊（段が APPROACH か陽動の輪）だけ: 寄り始めた・撃っている・離れている隊と人が操縦している隊はそのまま＝方針は夜の間（一時停止の画面）に替えても壊れない。
// Phaser 非依存・毎ステップ確保しない・乱数なし。stepRaidDoctrine は隊の 1 ステップの前に呼ぶ（sq.detected・sq.lit は前のステップの敵の目）。
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_IDS, RAID_DOCTRINE_WAVES, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, raidDoctrineIndex } from './raid-data';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_ORBIT, type RaidSquad, type RaidWorld } from './raid-types';
import { raidSquadTorpedoes } from './raid-units';
import { bearingDeg } from './ship-ai';
import { wrapDeg180 } from './units';

/** 方針の番号の検査（data の enabled の番号） */
export function raidCheckDoctrine(d: number): void {
  if (!(Number.isInteger(d) && d >= 0 && d < RAID_DOCTRINE_IDS.length)) throw new Error(`殴り込みの方針の番号 ${d} は無い（${RAID_DOCTRINE_IDS.join(' / ')}）`);
}

/** 全体方針を替える（出撃の時と、夜の間＝一時停止の画面。ユーザーの決め U-A2）。寄る前の隊の役は次の stepRaidDoctrine で割り振り直す。自動は陽動＋奇襲から始め直す */
export function raidSetDoctrine(w: RaidWorld, d: number): void {
  raidCheckDoctrine(d);
  w.doctrine = d;
  w.autoPick = autoFirstPick(w);
  w.flankReadyS = NaN;
  for (let i = 0; i < w.squads.length; i++) w.squads[i]!.detectedForS = 0;
}

/**
 * 自動の最初の選び（戦力と、出撃の前に分かる状況から）: 夜明けまで assault_below_s を切っていれば回り込む間が無いので強襲・2 隊以上で護衛が envelop_min_escorts 隻以上（厚い護衛）なら包囲連携・
 * ほかは陽動＋奇襲（1 隊なら奇襲）
 */
function autoFirstPick(w: RaidWorld): number {
  const au = w.setup.rules.doctrines.auto;
  if (w.setup.stage.durationS - w.nowS < au.assaultBelowS) return RAID_DOCTRINE_ASSAULT;
  let active = 0;
  for (let i = 0; i < w.squads.length; i++) if (w.squads[i]!.leader >= 0 && w.squads[i]!.phase <= RAID_PH_ATTACK) active++;
  let escorts = 0;
  for (let i = 1; i < w.ships.length; i++) if (!w.ships[i]!.sinking) escorts++;
  return active >= 2 && escorts >= au.envelopMinEscorts ? RAID_DOCTRINE_ENVELOP : RAID_DOCTRINE_DECOY_STEALTH;
}

/** 今効いている方針（自動なら自動が選んでいる方針） */
export function raidActiveDoctrine(w: RaidWorld): number {
  return w.doctrine === RAID_DOCTRINE_AUTO ? w.autoPick : w.doctrine;
}

/** 役を替えてよい隊（寄る前: 段が APPROACH か陽動の輪。人が操縦していない・隊長艇がいる） */
function uncommitted(sq: RaidSquad): boolean {
  return !sq.manual && sq.leader >= 0 && (sq.phase === RAID_PH_APPROACH || sq.phase === RAID_PH_ORBIT);
}

function setRole(sq: RaidSquad, role: number): void {
  if (sq.role === role) return;
  sq.role = role;
  sq.phase = RAID_PH_APPROACH;
  sq.ready = false;
  sq.released = false;
  sq.blown = false;
  sq.sideTimerS = 0;
  sq.flankSign = 0;
}

/** 自動: 寄る前の奇襲の隊が続けて見つかっている秒を数え、switch_detected_s に届いたら方針を switch_to に替える（1 回だけ） */
function stepAuto(w: RaidWorld, realDt: number): void {
  if (w.doctrine !== RAID_DOCTRINE_AUTO || w.autoPick !== RAID_DOCTRINE_DECOY_STEALTH) return;
  const au = w.setup.rules.doctrines.auto;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.role !== RAID_ROLE_STEALTH || sq.phase !== RAID_PH_APPROACH || sq.manual || sq.leader < 0 || !sq.detected) {
      sq.detectedForS = 0;
      continue;
    }
    sq.detectedForS += realDt;
    if (sq.detectedForS >= au.switchDetectedS) {
      w.autoPick = raidDoctrineIndex(au.switchTo);
      return;
    }
  }
}

/** 陽動＋奇襲の陽動の隊: 今の陽動（終えていない・輪までの段）がいればその隊。いなければ、まだ攻める隊が decoy_min_squads 以上の時だけ、寄る前の番号の最小の隊（終えた隊は除く）。無ければ -1 */
function decoyHolder(w: RaidWorld): number {
  let attacking = 0;
  let first = -1;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.leader < 0 || sq.phase > RAID_PH_ATTACK || raidSquadTorpedoes(sq) === 0) continue;
    attacking++;
    if (sq.role === RAID_ROLE_DECOY && !sq.decoyDone && sq.phase <= RAID_PH_ORBIT && !sq.manual) return i;
    if (first < 0 && uncommitted(sq) && sq.phase === RAID_PH_APPROACH && !sq.decoyDone) first = i;
  }
  return attacking >= w.setup.rules.doctrines.auto.decoyMinSquads ? first : -1;
}

/** 側面の役の隊に左右を割り振る（まだ決まっていない隊だけ）: 最初の隊は今いる側の正横、その後は少ない側（同じなら近い側）＝左右へ交互 */
function assignFlankSides(w: RaidWorld): void {
  let near = 0;
  let far = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.role !== RAID_ROLE_FLANK || sq.leader < 0 || sq.phase > RAID_PH_ATTACK || sq.flankSign === 0) continue;
    if (sq.flankSign === w.flankNearSign) near++;
    else far++;
  }
  const flag = w.ships[RAID_FLAGSHIP]!;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.role !== RAID_ROLE_FLANK || sq.leader < 0 || sq.flankSign !== 0) continue;
    if (w.flankNearSign === 0) {
      const lb = sq.boats[sq.leader]!.state;
      const cur = bearingDeg(flag.state.x, flag.state.y, lb.x, lb.y);
      w.flankNearSign = Math.abs(wrapDeg180(flag.aiState.patrolHeadingDeg + 90 - cur)) <= 90 ? 1 : -1;
    }
    if (near <= far) {
      sq.flankSign = w.flankNearSign;
      near++;
    } else {
      sq.flankSign = -w.flankNearSign;
      far++;
    }
  }
}

/** 側面の役の合図: 包囲連携はみな着いたら（照らされた隊は着いた扱い。最初の隊が着いて envelop_wait_max_s 経っても）そろって、波状攻撃は着いた（か照らされた）番号の小さい隊から wave_interval_s おきに 1 隊 */
function releaseFlank(w: RaidWorld, doctrine: number): void {
  const fk = w.setup.rules.doctrines.flank;
  let n = 0;
  let ready = 0;
  let firstReady = -1;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.role !== RAID_ROLE_FLANK || !uncommitted(sq) || sq.released) continue;
    n++;
    if (sq.ready || sq.lit) {
      ready++;
      if (firstReady < 0) firstReady = i;
    }
  }
  if (n === 0) {
    w.flankReadyS = NaN;
    return;
  }
  if (doctrine === RAID_DOCTRINE_WAVES) {
    if (firstReady >= 0 && w.nowS - w.waveLastS >= fk.waveIntervalS) {
      w.squads[firstReady]!.released = true;
      w.waveLastS = w.nowS;
    }
    return;
  }
  if (ready > 0 && Number.isNaN(w.flankReadyS)) w.flankReadyS = w.nowS;
  if (ready === n || w.nowS - w.flankReadyS >= fk.envelopWaitMaxS) {
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      if (sq.role === RAID_ROLE_FLANK && uncommitted(sq)) sq.released = true;
    }
    w.flankReadyS = NaN;
  }
}

/** 全体方針の 1 ステップ（隊の前）: 自動の見直し → 寄る前の隊の役の割り振り → 側面の役の左右と合図 */
export function stepRaidDoctrine(w: RaidWorld, realDt: number): void {
  stepAuto(w, realDt);
  const d = raidActiveDoctrine(w);
  const holder = d === RAID_DOCTRINE_DECOY_STEALTH ? decoyHolder(w) : -1;
  const flank = d === RAID_DOCTRINE_ENVELOP || d === RAID_DOCTRINE_WAVES;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (!uncommitted(sq)) continue;
    if (sq.decoyDone || d === RAID_DOCTRINE_ASSAULT) setRole(sq, RAID_ROLE_ASSAULT);
    else if (flank) setRole(sq, RAID_ROLE_FLANK);
    else setRole(sq, i === holder ? RAID_ROLE_DECOY : RAID_ROLE_STEALTH);
  }
  if (!flank) return;
  assignFlankSides(w);
  releaseFlank(w, d);
}
