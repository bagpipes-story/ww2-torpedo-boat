// 殴り込みモード（v0.10.0 S0b）の艦隊の全体方針（ユーザーの決め U-A3「部隊ごとの方針は辞めて全体方針に」）: 方針は艦隊に 1 つで、どの隊がどの役（強襲・奇襲・陽動・側面）かをここが割り振る。
// 強襲＝全隊が強襲／陽動＋奇襲＝まだ攻める隊が decoy_min_squads 以上なら番号の小さい隊が陽動・ほかは奇襲（1 隊なら奇襲）／包囲連携＝全隊が側面の役で左右の正横へ分かれ、みな着いたら
// （照らされた隊は着いた扱い・envelop_wait_max_s 待ったら）そろって寄る＝旗艦が片方から艦尾を向けて逃げればもう片方へ艦首を向ける／波状攻撃＝同じく左右へ分かれ、着いた隊から wave_interval_s おきに
// 1 隊ずつ寄る＝前の波に気を取られて向きを変えた旗艦を次の波が撃つ／自動＝夜明けが近ければ強襲・厚い護衛なら包囲連携・ほかは陽動＋奇襲で始め、寄る前の奇襲の隊が switch_detected_s 続けて見つかったら（レーダーや厚い護衛）switch_to に替える。
// 役を替えるのは寄る前の隊（段が APPROACH か陽動の輪）だけ: 寄り始めた・撃っている・離れている隊・照らされて寄っている奇襲の隊と人が操縦している隊はそのまま＝方針は夜の間（一時停止の画面）に
// 替えても壊れない。側面の役の左右は、両方の正横の数をそろえつつ今いる方位に近い方（v0.10.1 IP1。自動が包囲連携へ替えた時に遠い正横へ回す U ターンが無い）。
// v0.10.3 IP2: 役の割り振りの後に夜明けの締め切り（core/raid-deadline。間に合わなくなる待っている隊を突撃させる。突撃が始まった夜は陽動を新しく選ばない）、波状攻撃の間隔は隊が多いほど短く
// （wave_window_s）。Phaser 非依存・毎ステップ確保しない・乱数なし。stepRaidDoctrine は隊の 1 ステップの前に呼ぶ（sq.detected・sq.lit は前のステップの敵の目）。
import { stepRaidDeadline } from './raid-deadline';
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_IDS, RAID_DOCTRINE_WAVES, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, raidDoctrineIndex } from './raid-data';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_ORBIT, type RaidSquad, type RaidWorld } from './raid-types';
import { raidSquadTorpedoes } from './raid-units';
import { bearingDeg } from './ship-ai';
import { wrapDeg180, wrapDeg360 } from './units';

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

/** 役を替えてよい隊（寄る前: 段が APPROACH か陽動の輪。人が操縦していない・隊長艇がいる・奇襲が破れて寄っていない＝v0.10.1 IP1 で照らされて寄る隊を円へ戻さない） */
function uncommitted(sq: RaidSquad): boolean {
  return !sq.manual && sq.leader >= 0 && !sq.blown && (sq.phase === RAID_PH_APPROACH || sq.phase === RAID_PH_ORBIT);
}

function setRole(sq: RaidSquad, role: number): void {
  if (sq.role === role) return;
  sq.role = role;
  sq.phase = RAID_PH_APPROACH;
  sq.ready = false;
  sq.holdAtS = NaN;
  sq.released = false;
  sq.blown = false;
  sq.sideDeg = NaN;
  sq.sideTimerS = 0;
  sq.circleSign = 0;
  sq.laneDeg = NaN;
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

/**
 * 陽動＋奇襲の陽動の隊: 今の陽動（終えていない・輪までの段）がいればその隊。いなければ、まだ攻める隊が decoy_min_squads 以上で、夜明けの締め切りの突撃が始まっていない時だけ（v0.10.3 IP2）、
 * 寄る前の番号の最小の隊（終えた隊は除く）。無ければ -1
 */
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
  return attacking >= w.setup.rules.doctrines.auto.decoyMinSquads && Number.isNaN(w.dawnRushS) ? first : -1;
}

/** 側面の役で正横がまだ決まっていない隊か（左右の数を数える隊は決まっている隊） */
function flankOpen(sq: RaidSquad): boolean {
  return sq.role === RAID_ROLE_FLANK && sq.leader >= 0 && sq.phase <= RAID_PH_ATTACK && sq.flankSign === 0;
}

/**
 * 側面の役の隊に左右の正横を割り振る（まだ決まっていない隊だけ。v0.10.1 IP1）: 両方の正横が埋まるよう左右の数をそろえ（差は 1 まで）、どちらへ行くかは今いる方位に近い方を選ぶ。
 * 少ない側があればその側へ一番近い隊を、同じ数なら一番はっきり片側に寄っている隊をその側へ、を決まるまで繰り返す（自動が方針を替えた時に、陽動の輪にいた隊は輪の側・奇襲の円にいた隊は
 * 円の側に残る。S0b の「左右へ交互」は今いる所に依らず遠い正横へ回す隊が出て U ターンになった）。sideDeg は割り振った時の正横の方位（旗艦が縁で向きを変えても同じ側＝回り直さない）
 */
function assignFlankSides(w: RaidWorld): void {
  let right = 0;
  let left = 0;
  let open = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (sq.role !== RAID_ROLE_FLANK || sq.leader < 0 || sq.phase > RAID_PH_ATTACK) continue;
    if (sq.flankSign > 0) right++;
    else if (sq.flankSign < 0) left++;
    else open++;
  }
  if (open === 0) return;
  const flag = w.ships[RAID_FLAGSHIP]!;
  const beam = wrapDeg360(flag.aiState.patrolHeadingDeg + 90);
  for (; open > 0; open--) {
    let pick = -1;
    let pickSign = 0;
    let best = -Infinity;
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      if (!flankOpen(sq)) continue;
      const lb = sq.boats[sq.leader]!.state;
      const cur = bearingDeg(flag.state.x, flag.state.y, lb.x, lb.y);
      // 右舷の正横の方が近ければ正（度）
      const pref = Math.abs(wrapDeg180(beam + 180 - cur)) - Math.abs(wrapDeg180(beam - cur));
      const sign = right < left ? 1 : left < right ? -1 : pref >= 0 ? 1 : -1;
      const score = right === left ? Math.abs(pref) : sign * pref;
      if (score > best) {
        best = score;
        pick = i;
        pickSign = sign;
      }
    }
    if (pick < 0) return;
    const sq = w.squads[pick]!;
    sq.flankSign = pickSign;
    sq.sideDeg = pickSign > 0 ? beam : wrapDeg360(beam + 180);
    sq.circleSign = 0;
    if (pickSign > 0) right++;
    else left++;
  }
}

/** 波状攻撃の間隔（v0.10.3 IP2）: wave_interval_s と、wave_window_s ÷（側面の役の隊の数 − 1）の短い方（隊が多くても最後の波が遅れすぎない。4 隊までは wave_interval_s のまま） */
export function raidWavesIntervalS(w: RaidWorld): number {
  const fk = w.setup.rules.doctrines.flank;
  let n = 0;
  for (let i = 0; i < w.squads.length; i++) if (w.squads[i]!.role === RAID_ROLE_FLANK) n++;
  return n <= 1 ? fk.waveIntervalS : Math.min(fk.waveIntervalS, fk.waveWindowS / (n - 1));
}

/** 側面の役の合図: 包囲連携はみな着いたら（照らされた隊は着いた扱い。最初の隊が着いて envelop_wait_max_s 経っても）そろって、波状攻撃は着いた（か照らされた）番号の小さい隊から波の間隔（raidWavesIntervalS）おきに 1 隊 */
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
    if (firstReady >= 0 && w.nowS - w.waveLastS >= raidWavesIntervalS(w)) {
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

/** 全体方針の 1 ステップ（隊の前）: 自動の見直し → 寄る前の隊の役の割り振り → 夜明けの締め切り（v0.10.3 IP2）→ 側面の役の左右と合図 */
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
  stepRaidDeadline(w);
  if (!flank) return;
  assignFlankSides(w);
  releaseFlank(w, d);
}
