// 殴り込みモード（v0.10.1 IP1）の奇襲と側面の役の「円を回って正横で待つ」（core/raid-policy の stealthStep・flankStep が呼ぶ）。ユーザーの実機（2026-12-04）「奇襲の隊が途中で謎のUターンして
// また敵に向かっていき魚雷を撃つ」の直し: 着いた点で止まれずに行き過ぎて戻る・円の内から外へ戻ってまた寄る・陽動を照らす探照灯で側が替わる・真反対の点で回る向きが揺れる、を無くした。
// 狙う点 T: 側の点（旗艦から見た方位 sideDeg・standoffM の円の上）から arc_step_deg より遠ければ、今の方位から arc_step_deg 先の円の上の点（回る向きは隊ごとに保つ＝circle_keep_deg）。
// 近ければ側の点そのもの（円の内にいれば今の距離のまま＝外へ戻らない）。速度は艦隊に合わせる: 旗艦の速度 ＋ 艦隊から見て T へ真っ直ぐ向かう速さ（hold_gain_per_s × 距離。旗艦の速度と足して
// quiet_m の外は巡航・内は静音 × silent_speed_frac の内になるよう縮める）。遠くでは T へ向かい、点では艦隊と並んで走る（行き過ぎて戻らない・円の内へ切れ込まない）。
// 正横より艦首の側（艦隊が近づいてくる側）は arrive_ahead_deg まで着いた扱いで、着いた隊が点より hold_ahead_m を超えて前にいれば止まって旗艦へ艇首を向けて待つ（待ち伏せ。後ろへ走ってから
// 艦隊の向きへ回り直す U ターンをしない）。v0.10.3 IP3: 待ち始めた隊は旗艦の今の艦首から hold_keep_deg の内にいる間は待ち続ける（hold_ahead_m で離すと、まだ艦首の側にいるうちに艦隊と
// 並んで走るため旗艦へ向けた艇首を 150° ほど返した＝IP1 から 1 面の全戦力の 30 夜に 3〜4 回あった謎の U ターン。走り出す時の向き直しはおよそ 180° − 艦首から見た角なので 60° なら 120° まで。
// 哨戒の針路で測ると旗艦がこちらへ曲がった時に艦首の側のまま走り出し、旗艦の真横の線で測ると点を過ぎた隊が隣の筋へはみ出して待った）。
// 奇襲の側（raidStealthSide）: 初めは探照灯（と目標を持つ艦の目）の向きの合計から遠い正横（何も見ていなければ今いる側に近い正横）。陽動の隊と味方の駆逐艦を照らす探照灯は数えない
// （陽動は奇襲の反対の正横で目を引く役＝その光で奇襲が陽動の側へ回り込まない）。quiet_m の内では替えない。外では、探照灯が今の側へ side_flip_cos より寄って side_flip_hold_s 続いた時だけ
// 反対の正横へ。
// 筋（v0.10.3 IP2。実機のユーザーの感想 2026-12-08「味方の艇の動きが固まりすぎる時が散見される」）: 同じ側で待つ隊（奇襲と側面の役）は、側の点を中心に円の上を lane_spacing_m おきの筋へ分かれる
// （raidLaneDeg。今いる方位の順に割り振る＝隊どうしが交差しない。1 隊なら側の点のまま）。筋へ向かう途中で近づいた隊どうしは separation_m の内で離れる。Phaser 非依存・毎ステップ確保しない・乱数なし。
import type { BoatInput } from './boat-motion';
import { RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH } from './raid-data';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { bearingDeg } from './ship-ai';
import { degToRad, radToDeg, wrapDeg180, wrapDeg360 } from './units';

/**
 * 円を回る向き（+1＝旗艦から見た方位が増える向き・−1＝減る向き・0＝未定）: diff（側の点 − 今の方位・−180〜180）。未定なら近い回り。決まっていれば今の向きのまま回り、
 * 今の向きで回る角が 180 + keepDeg を超えた時（反対回りが 2 × keepDeg より短い）だけ替える＝真反対の点の近くで向きが揺れない
 */
export function raidCircleSign(sign: number, diff: number, keepDeg: number): number {
  if (sign === 0) return diff >= 0 ? 1 : -1;
  const along = sign * diff >= 0 ? sign * diff : 360 + sign * diff;
  return along > 180 + keepDeg ? -sign : sign;
}

/** 目と砲を引くための味方（陽動の役か陽動を終えた隊の艇・味方の駆逐艦）か: その探照灯は奇襲の側を決めない（陽動は奇襲の反対の正横で目を引く＝core/raid-decoy） */
function raidDrawnTarget(w: RaidWorld, u: number): boolean {
  if (u >= w.boats.length) return true;
  const sq = w.squads[w.boats[u]!.squad]!;
  return sq.role === RAID_ROLE_DECOY || sq.decoyDone;
}

/**
 * 奇襲の側（旗艦から見た方位）。side は今の側（NaN は未定）・cur は旗艦から見た隊長艇の方位・d は旗艦までの距離。探照灯（点いていればその向き。目標を持つ艦の目は旗艦から見たその艦の方位）の
 * 単位ベクトルの合計を見る。未定なら合計から遠い正横（合計が 0 なら cur に近い正横）。quiet_m の内なら替えない。外なら、合計が今の側へ side_flip_cos より寄っている続きの実秒（sq.sideTimerS）が
 * side_flip_hold_s に届いた時だけ反対の正横へ
 */
export function raidStealthSide(w: RaidWorld, sq: RaidSquad, cur: number, d: number, realDt: number): number {
  const st = w.setup.rules.doctrines.stealth;
  const side = sq.sideDeg;
  if (!Number.isNaN(side) && d <= st.quietM) {
    sq.sideTimerS = 0;
    return side;
  }
  const flag = w.ships[RAID_FLAGSHIP]!;
  let lx = 0;
  let ly = 0;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking || s.target < 0 || raidDrawnTarget(w, s.target)) continue;
    const a = degToRad(s.gunnery.light.on ? s.gunnery.light.bearingDeg : bearingDeg(s.state.x, s.state.y, flag.state.x, flag.state.y) + 180);
    lx += Math.sin(a);
    ly -= Math.cos(a);
  }
  const b1 = wrapDeg360(flag.aiState.patrolHeadingDeg + 90);
  const b2 = wrapDeg360(b1 + 180);
  if (Number.isNaN(side)) {
    sq.sideTimerS = 0;
    if (lx === 0 && ly === 0) return Math.abs(wrapDeg180(b1 - cur)) <= Math.abs(wrapDeg180(b2 - cur)) ? b1 : b2;
    const a1 = degToRad(b1);
    return Math.sin(a1) * lx - Math.cos(a1) * ly <= 0 ? b1 : b2; // b2 は b1 の反対なので内積の符号だけで決まる
  }
  const len = Math.sqrt(lx * lx + ly * ly);
  const sa = degToRad(side);
  if (len > 0 && Math.sin(sa) * lx - Math.cos(sa) * ly > st.sideFlipCos * len) sq.sideTimerS += realDt;
  else sq.sideTimerS = 0;
  if (sq.sideTimerS < st.sideFlipHoldS) return side;
  sq.sideTimerS = 0;
  sq.circleSign = 0;
  return wrapDeg360(side + 180);
}

/** 円の上の筋で待つ隊か（v0.10.3 IP2）: 寄る前（APPROACH）の奇襲（破れていない）か側面の役（合図の前）で、人が操縦していない・隊長艇がいる・側が決まっている */
function laneMember(o: RaidSquad): boolean {
  if (o.manual || o.leader < 0 || o.phase !== RAID_PH_APPROACH || Number.isNaN(o.sideDeg)) return false;
  return o.role === RAID_ROLE_STEALTH ? !o.blown : o.role === RAID_ROLE_FLANK && !o.released;
}

/**
 * 隊の筋（側の点からのずれ・度。v0.10.3 IP2）: 同じ側（今の哨戒の針路の正横のうち sideDeg に近い方から 90° の内）で円の上の筋に待つ隊を、その正横からの今の方位のずれの順に並べ、
 * lane_spacing_m（円の上の m）おきに側の点を中心に振り分ける（k 番目は (k − (n − 1) / 2) × 間。並びは今いる所の順＝寄せ合って交差しない。同じ方位は番号の小さい隊が先）。
 * 寄り始めた・撃った・沈んだ・人が操縦し始めた隊（奇襲と側面の役のまま）は最後の筋（sq.laneDeg）のまま数える＝波状攻撃や奇襲の波で隊が寄り始めても、残りの隊の筋は詰め直さない（詰め直すと待つ隊の点が
 * 動き、着いた隊が点より前に出た扱いで止まり、艦隊が来ると向きを返した＝tests/raid-station の U ターン）。隊が 1 つなら 0（v0.10.3 までの側の点そのもの）。書いた筋は sq.laneDeg に残す
 */
export function raidLaneDeg(w: RaidWorld, sq: RaidSquad, sideDeg: number, standoffM: number): number {
  const spacingM = w.setup.rules.doctrines.stealth.laneSpacingM;
  if (!(spacingM > 0) || sq.leader < 0) return 0;
  const flag = w.ships[RAID_FLAGSHIP]!;
  const f = flag.state;
  let rb = wrapDeg360(flag.aiState.patrolHeadingDeg + 90);
  if (Math.abs(wrapDeg180(sideDeg - rb)) > 90) rb = wrapDeg360(rb + 180);
  const ml = sq.boats[sq.leader]!.state;
  const mine = wrapDeg180(bearingDeg(f.x, f.y, ml.x, ml.y) - rb);
  const spacingDeg = radToDeg(spacingM / standoffM);
  let n = 1;
  let rank = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o === sq || Number.isNaN(o.sideDeg) || Math.abs(wrapDeg180(o.sideDeg - rb)) >= 90) continue;
    let pos: number;
    if (laneMember(o)) {
      const ol = o.boats[o.leader]!.state;
      pos = wrapDeg180(bearingDeg(f.x, f.y, ol.x, ol.y) - rb);
    } else if ((o.role === RAID_ROLE_STEALTH || o.role === RAID_ROLE_FLANK) && !Number.isNaN(o.laneDeg)) pos = o.laneDeg;
    else continue;
    n++;
    if (pos < mine || (pos === mine && o.index < sq.index)) rank++;
  }
  const lane = n <= 1 ? 0 : (rank - (n - 1) / 2) * spacingDeg;
  sq.laneDeg = lane;
  return lane;
}

/**
 * 旗艦から standoffM の円を sideBeamDeg の点（v0.10.3 IP2 から筋のずれ raidLaneDeg を足した点）へ回り、着いたら艦隊と並んで走る（速度合わせ）。指令は out（針路・速さ）。着いている（arrive_deg の内か、正横より艦首の側で arrive_ahead_deg の内で、
 * 円から arrive_band_m の内か円の内）なら sq.ready（寄る向きへの転舵の検査は core/raid-policy）。着いていて点より hold_ahead_m を超えて前なら止まって旗艦へ艇首を向ける（待ち伏せ）。艦隊から見た速さ w ＝ hold_gain_per_s × (T − 隊長艇) を、|旗艦の速度 ＋ s·w| が頭打ちの内となる最大の s（0〜1）で縮める（向きは保つ＝
 * 艦隊から見て T へ真っ直ぐ）。旗艦の速さだけで頭打ちを超える時（逃げる旗艦）は和の向きのまま頭打ちへ。止まりの帯（stop_max）より遅ければ針路を保つ
 */
export function raidStationStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput, sideBeamDeg: number, standoffM: number): void {
  const st = w.setup.rules.doctrines.stealth;
  // v0.10.3 IP2: 同じ側で待つ隊は筋へ分かれる（側の点 ＋ 筋のずれ＝この隊の点。着いた扱い・待ち伏せもこの点で測る）
  const sideDeg = wrapDeg360(sideBeamDeg + raidLaneDeg(w, sq, sideBeamDeg, standoffM));
  const bp = w.setup.boat;
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const lx = lead.state.x;
  const ly = lead.state.y;
  const dx = lx - f.x;
  const dy = ly - f.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const cur = bearingDeg(f.x, f.y, lx, ly);
  const diff = wrapDeg180(sideDeg - cur);
  const pr = degToRad(w.ships[RAID_FLAGSHIP]!.aiState.patrolHeadingDeg);
  const px = Math.sin(pr);
  const py = -Math.cos(pr);
  // 正横より艦首の側（艦隊が近づいてくる側）は arrive_ahead_deg まで着いた扱い
  const fwd = dx * px + dy * py > 0;
  sq.ready = (Math.abs(diff) <= st.arriveDeg || (fwd && Math.abs(diff) <= st.arriveAheadDeg)) && d <= standoffM + st.arriveBandM;
  let a = sideDeg;
  let r = d < standoffM ? d : standoffM;
  if (Math.abs(diff) > st.arcStepDeg) {
    sq.circleSign = raidCircleSign(sq.circleSign, diff, st.circleKeepDeg);
    a = cur + sq.circleSign * st.arcStepDeg;
    r = standoffM;
  }
  if (sq.ready) {
    // 待ち伏せ: 着いた扱い（arrive_ahead_deg ≤ arc_step_deg＝V-G4 なので狙う点は側の点）で、側の点より艦隊の哨戒の針路の向きへ hold_ahead_m を超えて前なら、止まって旗艦へ艇首を向けて
    // 艦隊が来るのを待つ（寄る時は艇首の向きのまま）
    // v0.10.3 IP3: hold_regrip_s の内に待っていた（holdAtS）なら、旗艦の今の艦首から hold_keep_deg の内にいる間は待ち続ける・待ち伏せへ戻る（走り出す時の向き直しは 180° − 艦首から見た角＝
    // 内で走り出すと艇首を 150° ほど返す。之字や雷跡の回避で旗艦がこちらへ曲がった時も、哨戒の針路でなく今の針路で測る）
    const sr = degToRad(sideDeg);
    const ch = degToRad(f.headingDeg);
    const holding = w.nowS - sq.holdAtS <= st.holdRegripS && dx * Math.sin(ch) - dy * Math.cos(ch) > d * Math.cos(degToRad(st.holdKeepDeg));
    if ((dx - Math.sin(sr) * r) * px + (dy + Math.cos(sr) * r) * py > st.holdAheadM || holding) {
      sq.holdAtS = w.nowS;
      out.headingDeg = bearingDeg(lx, ly, f.x, f.y);
      out.speed01 = 0;
      return;
    }
  }
  const ta = degToRad(a);
  let wx = st.holdGainPerS * (f.x + Math.sin(ta) * r - lx);
  let wy = st.holdGainPerS * (f.y - Math.cos(ta) * r - ly);
  const fh = degToRad(f.headingDeg);
  const fs = f.speedMps;
  const vfx = Math.sin(fh) * fs;
  const vfy = -Math.cos(fh) * fs;
  const cap = d > st.quietM ? bp.speedCruiseMps : bp.silentMaxMps * st.silentSpeedFrac;
  // |Vf + s·w|² = fs² + 2s(Vf·w) + s²|w|² ≤ cap² の大きい方の根
  const ww = wx * wx + wy * wy;
  const fw = vfx * wx + vfy * wy;
  const c0 = fs * fs - cap * cap;
  if (ww > 0 && c0 + 2 * fw + ww > 0) {
    const disc = fw * fw - ww * c0;
    const sc = disc >= 0 ? (-fw + Math.sqrt(disc)) / ww : -1;
    if (sc >= 0 && sc < 1) {
      wx *= sc;
      wy *= sc;
    }
  }
  let vx = vfx + wx;
  let vy = vfy + wy;
  // v0.10.3 IP2: 筋で待つ・筋へ向かう隊どうしが separation_m の内に近づけば離れる（近いほど強く、重なって separation_mps。縮めた後の速度に足してから頭打ち＝回る途中で並んで走らない）
  const sepM = st.separationM;
  if (sepM > 0) {
    for (let i = 0; i < w.squads.length; i++) {
      const o = w.squads[i]!;
      if (o === sq || !laneMember(o)) continue;
      const ol = o.boats[o.leader]!.state;
      const ex = lx - ol.x;
      const ey = ly - ol.y;
      const e2 = ex * ex + ey * ey;
      if (e2 >= sepM * sepM || e2 === 0) continue;
      const e = Math.sqrt(e2);
      const k = (st.separationMps * (sepM - e)) / (sepM * e);
      vx += ex * k;
      vy += ey * k;
    }
  }
  let v = Math.sqrt(vx * vx + vy * vy);
  if (v > cap) {
    vx *= cap / v;
    vy *= cap / v;
    v = cap;
  }
  out.headingDeg = v > bp.stopMaxMps ? bearingDeg(0, 0, vx, vy) : NaN;
  out.speed01 = v / bp.speedMaxMps;
}
