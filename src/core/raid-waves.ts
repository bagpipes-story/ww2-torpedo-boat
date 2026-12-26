// 殴り込みモード（v0.13.13）の全体方針「波状攻撃」＝縦深の波。ユーザーの要望（2026-12-25）「包囲殲滅と波状攻撃の攻める線が同じで違いがわかりません。…波状攻撃の動きを抜本的に見直す必要がありそうです」。
// 回り込まず、味方のいる側（axis＝旗艦から見た隊の重心の方位）から、横に並んだ 2〜3 隊の波が interval_s おきに前後に重なって寄る:
//   前の波（wave 0）: 煙幕を取っておいて全速で寄り、front_fire_range_m（遠め）で撃って、煙幕を張っている間はみな同じ向き（艦隊の艦尾の側）へ cross_deg だけ斜めに離れ、
//     煙幕が切れたら真っ直ぐ下がる（v0.13.14 IP1。ユーザーの案。寄る間に張ると、冷却で離れる間に張れない）。旗艦は雷跡を梳いて（core/ship-ai の evade）遅くなり、向きが決まる。
//   後ろの波（wave 1〜）: 静音で standoff_m まで詰め、艦隊へ艇首を向けて待ち、前の波が撃って interval_s 後に着くように全速で出て、spread_deg おきに左右へ開いた方位から fire_range_m（近く）で撃つ
//     ＝前の波の魚雷に艦首か艦尾を向けた旗艦の横腹に、左右どちらへ曲がっていても当たる。撃ったらふだんの離脱（煙幕・真っ直ぐ）。さらに後ろに波がいれば、撃つ距離 ＋ screen_smoke_m から煙幕を張る。
//   煙が守るのは前の波の離脱（前の波の 9 隻のうち沈む艇は煙なし 2.9・煙あり 1.9 隻。後ろの波が照らされる割合と命中は煙の有無で同じ＝次の波はほぼ隠れない。角度は浅いほど沈まず、勝ちは変わらない）。強さの元は、旗艦がよけて遅い間に次の波が撃つこと。
// 波の数は隊 ÷ wave_size の切り上げ（2 隊以上なら 2 つ以上: 2＝1＋1・4＝2＋2・6＝3＋3・8＝3＋3＋2）。近い隊ほど前の波・波の中は今いる方位の順（交差しない）。1 隊だけなら後ろの波の扱い（近くで撃つ）。
// 待つ波を縛るのは、まだ撃っていない前の波と最後に撃った秒（w.waveLastS）だけ＝前の波が沈む・人が乗る・撃ち終えるなら次が出る。待つ間に照らされた隊は止まって撃たれずにすぐ出る（側面の役と同じ扱い）。
// 夜明けが近ければ core/raid-deadline が突撃させる。乱数なし・毎ステップ確保しない・Phaser 非依存。stepRaidWaves は core/raid-doctrine が締め切りの前に、raidWaveStep と raidWaveWithdrawDeg は core/raid-policy が呼ぶ。
import type { BoatInput } from './boat-motion';
import { RAID_ROLE_WAVE } from './raid-data';
import { raidBeginAttack, raidFlagDist2 } from './raid-policy';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_RUN_IN, type RaidBoat, type RaidSquad, type RaidWorld } from './raid-types';
import { raidSquadTorpedoes } from './raid-units';
import { bearingDeg } from './ship-ai';
import { startSmoke } from './smoke';
import { interceptHeadingDeg, velocityFromHeading } from './torpedo-solver';
import { degToRad, wrapDeg180, wrapDeg360 } from './units';

/** 出る合図を待っている波の隊 */
function waiting(sq: RaidSquad): boolean {
  return sq.role === RAID_ROLE_WAVE && sq.phase === RAID_PH_APPROACH && !sq.manual && sq.leader >= 0 && !sq.released && raidSquadTorpedoes(sq) > 0;
}

function fireRangeM(w: RaidWorld, sq: RaidSquad): number {
  const wv = w.setup.rules.doctrines.waves;
  return sq.wave === 0 ? wv.frontFireRangeM : wv.fireRangeM;
}

/** もう撃つ距離の内にいるか（人が旗艦の近くで降りた隊。待たせると止まって艇首を返す） */
function inFireRange(w: RaidWorld, sq: RaidSquad): boolean {
  const r = fireRangeM(w, sq);
  return raidFlagDist2(w, sq.boats[sq.leader]!) <= r * r;
}

/** 味方の側の軸から測った隊長艇の方位（旗艦から見て。−180〜180） */
function offAxisDeg(w: RaidWorld, sq: RaidSquad): number {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const lb = sq.boats[sq.leader]!.state;
  return wrapDeg180(bearingDeg(f.x, f.y, lb.x, lb.y) - w.waveAxisDeg);
}

/** 全速で撃つ距離まで寄る実秒の見積もり（旗艦が今の速度のまま動くとして近づく速さで割る ＋ 今の速さから全速へ増速する間の遅れ） */
function etaS(w: RaidWorld, sq: RaidSquad): number {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const lb = sq.boats[sq.leader]!.state;
  const bp = w.setup.boat;
  const dx = lb.x - f.x;
  const dy = lb.y - f.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const h = degToRad(f.headingDeg);
  const toward = d > 0 ? ((Math.sin(h) * dx - Math.cos(h) * dy) / d) * f.speedMps : 0;
  const closing = Math.max(bp.speedMaxMps + toward, bp.speedMaxMps * w.setup.rules.doctrines.waves.minClosingFrac);
  const lack = Math.max(0, bp.speedMaxMps - lb.speedMps);
  return (Math.max(0, d - fireRangeM(w, sq)) / closing + (lack * lack) / (2 * bp.speedMaxMps * bp.accelMps2)) / w.setup.timeScale;
}

/** 横に並ぶ隊の数（波 1 つの幅）: 夜の始まりは 2 隊以上なら 2 つ以上の波に分ける（2＝1＋1・3＝2＋1・4＝2＋2・6＝3＋3・8＝3＋3＋2）。前の波がもう出た後（after）は wave_size で割るだけ。編成の画面の線（core/raid-plan）も同じ関数 */
export const raidWaveWidth = (squads: number, waveSize: number, after = false): number => Math.ceil(squads / Math.max(squads >= 2 && !after ? 2 : 1, Math.ceil(squads / waveSize)));

/**
 * 波の割り振り: まだ波の決まっていない待つ隊（夜の始まり・方針を替えた・人が降りた）を近い順に波へ、波の中は方位の順に寄る方位（sideDeg）へ。
 * もう波の決まっている隊は、出た隊も待つ隊も替えず、その後ろの番号から（v0.13.14: 待つ隊まで組み直すと、遠くで人が降りた隊と同じ波になった隊が、その隊を待って止まった）。
 * 軸は、待つ隊のどれも波が決まっていない時だけ、その隊のいる側へ取り直す（1 隊が加わるだけなら、待っているほかの波の軸を回さない）
 */
function planWaves(w: RaidWorld): void {
  const wv = w.setup.rules.doctrines.waves;
  const f = w.ships[RAID_FLAGSHIP]!.state;
  let n = 0;
  let planned = false;
  let sx = 0;
  let sy = 0;
  let first = 0;
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (!waiting(sq)) {
      if (sq.role === RAID_ROLE_WAVE && !sq.manual) first = Math.max(first, sq.wave + 1);
      continue;
    }
    if (sq.wave >= 0) {
      planned = true;
      first = Math.max(first, sq.wave + 1);
      continue;
    }
    n++;
    const lb = sq.boats[sq.leader]!.state;
    sx += lb.x;
    sy += lb.y;
  }
  if (n === 0) return;
  if (!planned) {
    w.waveAxisDeg = bearingDeg(f.x, f.y, sx / n, sy / n);
    if (first === 0) w.waveTurnSign = 0;
  }
  const width = raidWaveWidth(n, wv.waveSize, first > 0);
  if (n === 1) first = Math.max(first, 1);
  const base = first;
  for (let k = 0; k < n; k++) {
    let pick = -1;
    let best = Infinity;
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      if (!waiting(sq) || sq.wave >= 0) continue;
      const d2 = raidFlagDist2(w, sq.boats[sq.leader]!);
      if (d2 < best) {
        best = d2;
        pick = i;
      }
    }
    w.squads[pick]!.wave = first + Math.floor(k / width);
  }
  for (let i = 0; i < w.squads.length; i++) {
    const sq = w.squads[i]!;
    if (!waiting(sq) || sq.wave < base) continue; // もう決まっていた隊は替えない
    const mine = offAxisDeg(w, sq);
    let m = 0;
    let rank = 0;
    for (let j = 0; j < w.squads.length; j++) {
      const o = w.squads[j]!;
      if (!waiting(o) || o.wave !== sq.wave) continue;
      m++;
      const p = offAxisDeg(w, o);
      if (p < mine || (p === mine && j < i)) rank++;
    }
    const laneDeg = sq.wave === 0 ? wv.frontLaneDeg : wv.spreadDeg;
    // 後ろの波が 1 隊なら、今いる側へ半分だけ開く。味方の側から keep_deg より外れた隊は今いる側から寄る（回り込まない）
    let off = m === 1 && sq.wave > 0 ? ((mine < 0 ? -1 : 1) * laneDeg) / 2 : (rank - (m - 1) / 2) * laneDeg;
    if (Math.abs(mine) > wv.keepDeg) off = mine;
    sq.sideDeg = wrapDeg360(w.waveAxisDeg + off);
  }
}

/** 波の 1 ステップ: 割り振り → 前の波から順に、波が撃つ秒（前の波の撃つ秒 ＋ interval_s か、波の一番遅い隊が着く秒の遅い方）に合わせて、全速で出ないと間に合わない隊と、照らされた隊と、もう撃つ距離の内にいる隊（人が近くで降りた）へ合図（released） */
export function stepRaidWaves(w: RaidWorld): void {
  const intervalS = w.setup.rules.doctrines.waves.intervalS;
  planWaves(w);
  let last = -1;
  for (let i = 0; i < w.squads.length; i++) if (w.squads[i]!.role === RAID_ROLE_WAVE) last = Math.max(last, w.squads[i]!.wave);
  let next = w.waveLastS + intervalS;
  for (let k = 0; k <= last; k++) {
    let eta = -1;
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      if (sq.role === RAID_ROLE_WAVE && sq.wave === k && !sq.manual && sq.leader >= 0 && sq.phase <= RAID_PH_RUN_IN) eta = Math.max(eta, etaS(w, sq));
    }
    if (eta < 0) continue;
    const at = Math.max(next, w.nowS + eta);
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      if (waiting(sq) && sq.wave === k && (sq.lit || inFireRange(w, sq) || w.nowS + etaS(w, sq) >= at - w.setup.stepS)) sq.released = true;
    }
    next = at + intervalS;
  }
}

/** 後ろにまだ撃っていない波がいるか（いれば寄る間から煙幕を張る） */
function hasFollower(w: RaidWorld, sq: RaidSquad): boolean {
  for (let i = 0; i < w.squads.length; i++) {
    const o = w.squads[i]!;
    if (o.role === RAID_ROLE_WAVE && o.wave > sq.wave && o.leader >= 0 && o.phase <= RAID_PH_RUN_IN && !o.manual) return true;
  }
  return false;
}

/** 波の隊の 1 ステップ（寄る前・寄る段）。艇首はいつも寄る点（旗艦から sideDeg の方位・撃つ距離の内）へ＝列のまま艦隊を向いて待つ。撃つ段へ移ったステップは out を書かない（core/raid-squads が艇ごとに狙う） */
export function raidWaveStep(w: RaidWorld, sq: RaidSquad, lead: RaidBoat, out: BoatInput): void {
  const po = w.setup.rules.doctrines;
  const wv = po.waves;
  const bp = w.setup.boat;
  const f = w.ships[RAID_FLAGSHIP]!;
  const r = fireRangeM(w, sq);
  const d2 = raidFlagDist2(w, lead);
  let speedMps = bp.speedMaxMps;
  if (sq.phase === RAID_PH_APPROACH && !sq.released) {
    // 待つ波: 遠くは巡航・quiet_m の内は静音で詰め、standoff_m で止まる（艦隊が離れればまた詰める）
    speedMps = d2 <= wv.standoffM * wv.standoffM ? 0 : d2 <= po.stealth.quietM * po.stealth.quietM ? bp.silentMaxMps * po.stealth.silentSpeedFrac : bp.speedCruiseMps;
  } else {
    sq.phase = RAID_PH_RUN_IN;
    // 前の波は張らない: 煙幕は撃った後に斜めに離れる間（離脱の頭の startSmoke）に使う
    if (sq.wave > 0 && d2 <= (r + wv.screenSmokeM) * (r + wv.screenSmokeM) && hasFollower(w, sq)) startSmoke(sq.smoke, w.setup.smoke);
    if (d2 <= r * r) {
      raidBeginAttack(w, sq, lead);
      w.waveLastS = w.nowS;
      // 前の波の転舵の向き: 軸から見て艦隊の艦尾の側（波のみなが同じ向き＝斜めの煙の筋が並ぶ）
      if (sq.wave === 0 && w.waveTurnSign === 0) w.waveTurnSign = wrapDeg180(f.aiState.patrolHeadingDeg - w.waveAxisDeg) >= 0 ? -1 : 1;
      return;
    }
  }
  const a = degToRad(sq.sideDeg);
  const tx = f.state.x + Math.sin(a) * r * wv.aimInsideFrac;
  const ty = f.state.y - Math.cos(a) * r * wv.aimInsideFrac;
  const v = w.scratch.vel;
  velocityFromHeading(f.state.headingDeg, f.state.speedMps, v);
  out.headingDeg = interceptHeadingDeg(lead.state.x, lead.state.y, bp.speedMaxMps, tx, ty, v.x, v.y) ?? bearingDeg(lead.state.x, lead.state.y, tx, ty);
  out.speed01 = speedMps / bp.speedMaxMps;
}

/**
 * 前の波が離脱する針路（away は旗艦から真っ直ぐ遠ざかる針路）: 撃った後の煙幕を張っている間は cross_deg だけ斜めに離れ（みな同じ向き＝斜めの煙の筋が並ぶ）、煙幕が切れたら真っ直ぐ下がる。
 * 見つかって張り直す 2 回目からの煙幕（冷却の後）では曲がらない。ほかの隊は away のまま
 */
export function raidWaveWithdrawDeg(w: RaidWorld, sq: RaidSquad, awayDeg: number): number {
  const slant = sq.role === RAID_ROLE_WAVE && sq.wave === 0 && sq.smoke.activeLeftS > 0 && w.nowS - sq.firstFireS < w.setup.smoke.cooldownS;
  return slant ? awayDeg + w.waveTurnSign * w.setup.rules.doctrines.waves.crossDeg : awayDeg;
}
