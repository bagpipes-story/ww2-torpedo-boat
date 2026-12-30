// 殴り込みの世界（core/raid-types の RaidWorld）→ 計器の値（v0.13.20。core/hud-view）。乗っている隊の隊長艇の舵輪・船体・火・煙幕、見つかり方（隊が見つかっている・照らされている）、
// 見つかる距離（一番近い敵の艦が隊長艇を見つける距離＝世界と同じ式。機銃の閃光の間と、レーダーの見張り艦が浮いている面ではその距離まで広がる・煙でその艦との線が切れていれば縮む）、旗艦の命中。敵の艦はどれも見えている戦い（殴り込みの決め）なので、近さは一番近い艦で決める。読むだけ・確保しない。
import { bearingDeg } from '../core/hud-telemetry';
import {
  CLOCK_DAWN, DOING_ASSAULT, DOING_ATTACK, DOING_DECOY, DOING_FLANK, DOING_MANUAL, DOING_NONE, DOING_STEALTH, DOING_WAVE, DOING_WITHDRAW, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_NEAR_RATIO, STEALTH_SAFE, STEALTH_SEEN, STEALTH_SMOKE, SWITCH_AUTO, SWITCH_NONE, TALLY_ESCORTS, TALLY_NONE, type HudView,
} from '../core/hud-view';
import { raidLeaderOf, raidNextSquad } from '../core/raid-manual';
import { RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE } from '../core/raid-data';
import { RAID_END_NONE, RAID_FLAGSHIP, RAID_PH_ATTACK, RAID_PH_WITHDRAW, type RaidBoat, type RaidSquad, type RaidWorld } from '../core/raid-types';
import { raidBoatActive, raidSmokeBlocked, raidSquadActive } from '../core/raid-units';
import type { SpeedStep } from '../core/boat-motion';
import { mpsToKt } from '../core/units';
import { speedFactorForBand } from '../core/visibility';
import type { RaidBattle } from '../systems/raid-battle';

const BAND: Readonly<Record<SpeedStep, number>> = { stop: 0, silent: 1, cruise: 2, full: 3 };
/** 隊の役（RAID_ROLE_*）→ 札の語 */
const ROLE_DOING: Readonly<Record<number, number>> = { [RAID_ROLE_ASSAULT]: DOING_ASSAULT, [RAID_ROLE_STEALTH]: DOING_STEALTH, [RAID_ROLE_DECOY]: DOING_DECOY, [RAID_ROLE_FLANK]: DOING_FLANK, [RAID_ROLE_WAVE]: DOING_WAVE };
/** 乗っている隊が今している事: 人の舵 → 撃つ・離れる段 → 方針の役 */
const doingOf = (sq: RaidSquad): number => (sq.manual ? DOING_MANUAL : sq.phase === RAID_PH_ATTACK ? DOING_ATTACK : sq.phase === RAID_PH_WITHDRAW ? DOING_WITHDRAW : (ROLE_DOING[sq.role] ?? DOING_NONE));

export function writeRaidView(v: HudView, b: RaidBattle, gunHeld: boolean): void {
  const w = b.w;
  const st = w.setup;
  const i = b.boarded;
  const sq = i >= 0 ? w.squads[i]! : null;
  const lead = sq ? raidLeaderOf(sq) : null;
  const usable = sq !== null && w.end === RAID_END_NONE;
  const bp = st.boat;
  v.silentKt = mpsToKt(bp.silentMaxMps);
  v.cruiseKt = mpsToKt(bp.cruiseMaxMps);
  v.maxKt = mpsToKt(bp.speedMaxMps);
  v.hasFuel = false;
  v.clockKind = CLOCK_DAWN;
  v.clockS = Math.max(0, Math.ceil(st.stage.durationS - w.nowS));
  v.clock01 = Math.min(1, w.nowS / st.stage.durationS);
  v.clockPast = false;
  v.hpMax = st.damage.maxHp;
  v.squadNo = i;
  v.squadMax = st.rules.player.boatsPerSquad;
  v.squadBoats = sq ? raidSquadActive(sq) : 0;
  const f = w.ships[RAID_FLAGSHIP]!;
  v.flagHits = f.hitsTaken;
  v.flagOf = f.kit.hitsToSink;
  v.doing = sq ? doingOf(sq) : DOING_NONE;
  v.noBoat = lead === null;
  v.nextSquad = nextOf(w, b);
  v.autoHelm = usable && !sq.manual;
  let down = 0;
  for (let k = 1; k < w.ships.length; k++) if (w.ships[k]!.sinking) down++;
  v.tally = w.ships.length > 1 ? TALLY_ESCORTS : TALLY_NONE;
  v.tallyOf = w.ships.length - 1;
  v.tallySunk = down;
  v.gunOk = usable;
  v.firing = usable && gunHeld && sq.manual;
  v.magMax = 0;
  v.torpOk = usable;
  let most = 0;
  if (sq) for (const bt of sq.boats) if (raidBoatActive(bt) && bt.torpedoesLeft > most) most = bt.torpedoesLeft;
  v.tubes = st.torpedoCount;
  v.aboard = most;
  if (lead) {
    v.seat = lead.unit;
    v.headingDeg = lead.state.headingDeg;
    v.speedKt = mpsToKt(lead.state.speedMps);
    v.band = BAND[lead.band];
    v.hp = Math.max(0, lead.damage.hp);
    v.fire = lead.damage.fireLeftS > 0;
    v.engine = lead.damage.engineDamaged;
    v.smokeLeftS = Math.max(0, sq!.smoke.activeLeftS);
    v.smokeCoolS = Math.max(0, sq!.smoke.cooldownLeftS);
    v.smokeTotalS = st.smoke.durationS;
    v.smokeCoolTotalS = st.smoke.cooldownS;
    look(v, w, lead);
  } else none(v);
}

/** 乗れる隊が無い（みな沈んだか海域を出て、味方の艦だけが戦っている）: 前の艇の値を残さない */
function none(v: HudView): void {
  v.stealth = STEALTH_CLEAR;
  v.speedKt = v.band = v.hp = v.smokeLeftS = v.smokeCoolS = v.hold01 = v.detectM = 0;
  v.fire = v.engine = v.smoked = false;
  v.enemyDeg = v.litDeg = NaN;
}

/** ［切替］の先（systems/raid-battle の switchSquad と同じ決め） */
function nextOf(w: RaidWorld, b: RaidBattle): number {
  if (w.end !== RAID_END_NONE) return SWITCH_NONE;
  const n = raidNextSquad(w, b.boarded);
  if (n >= 0 && n !== b.boarded) return n;
  return b.boarded >= 0 && w.squads[b.boarded]!.manual ? SWITCH_AUTO : SWITCH_NONE;
}

/** 見つかり方: 一番近い艦との距離と、その艦が隊長艇を見つける距離（core/raid-enemy の lookAndChoose と同じ式。空の陽動は入れない） */
function look(v: HudView, w: RaidWorld, lead: RaidBoat): void {
  const vis = w.setup.vis;
  let best = Infinity;
  let base = 0;
  let nx = 0;
  let ny = 0;
  v.litDeg = NaN;
  let hold = 0;
  v.enemyDeg = NaN;
  for (const s of w.ships) {
    if (s.sinking) continue;
    const dx = s.state.x - lead.state.x;
    const dy = s.state.y - lead.state.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) {
      best = d2;
      base = s.kit.baseDetectM;
      nx = s.state.x;
      ny = s.state.y;
      v.enemyDeg = bearingDeg(dx, dy);
    }
    hold = Math.max(hold, s.seenLeftS[lead.unit]!);
    if (s.gunnery.light.illuminating && s.target === lead.unit) v.litDeg = bearingDeg(dx, dy);
  }
  if (best === Infinity) {
    v.stealth = STEALTH_CLEAR;
    v.detectM = v.hold01 = 0;
    v.smoked = false;
    return;
  }
  v.smoked = raidSmokeBlocked(w, nx, ny, lead.state.x, lead.state.y);
  const sg = w.setup.stage;
  v.detectM = base * vis.moonFactor * vis.detectionMultiplier * sg.detectionMultiplier * speedFactorForBand(lead.band, vis.speedFactor);
  if (lead.flashLeftS > 0) v.detectM = Math.max(v.detectM, w.setup.rules.doctrines.decoy.flashRevealM);
  if (v.smoked) v.detectM *= vis.smokeFactor;
  let near = best < (v.detectM * STEALTH_NEAR_RATIO) ** 2;
  const picket = sg.radarShip < 0 ? null : w.ships[sg.radarShip]!;
  if (picket !== null && !picket.sinking) {
    // レーダーに映れば、速さにも煙幕にも依らず全部の艦に見える（core/raid-enemy の radarSeen）
    v.detectM = Math.max(v.detectM, sg.radarRangeM);
    if ((picket.state.x - lead.state.x) ** 2 + (picket.state.y - lead.state.y) ** 2 < (sg.radarRangeM * STEALTH_NEAR_RATIO) ** 2) near = true;
  }
  v.hold01 = Math.min(1, hold / vis.detectHoldS);
  const flare = w.air !== null && w.air.lit[lead.unit] === 1;
  v.stealth = lead.lit ? STEALTH_LIT : flare ? STEALTH_FLARE : hold > 0 ? STEALTH_SEEN : v.smoked ? STEALTH_SMOKE : near ? STEALTH_NEAR : STEALTH_SAFE;
}
