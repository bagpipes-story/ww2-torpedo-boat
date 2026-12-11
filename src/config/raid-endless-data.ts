// 殴り込みの 11 面からの伸び（v0.10.4 S3。data/raid.json の endless.steps と sim.endless。形は core/raid-endless）の Boot の検査 V-G10。config/raid-data の validateRaid が呼ぶ。
// V-G10: 艦の変化ごとに組んだ面（11〜10+steps）が (a) 手作りの面にいる艦だけ（絵・主砲の V-G8・砲の組がもう確かめてある） (b) 替える護衛は面の艦の内で、水上機を積む艦とレーダーの艦は替えない
// (c) 同じ艦は class_max まで（class_max の id は記録にある）・艦の数は ships_max まで (d) 面の検査（V-G2・V-G3 の出発の余白と速さ）と、尾で速くなっても護衛が付いて来られる
// (e) 位置の間隔: 2 倍の絵の船体が之字の ±z の姿で、位置を保つ遊びの 2 倍より離れる (f) 奇襲と側面の隊が待つ弧の、静音の艇が護衛に見つからない余白は最後の手作りの面以上
// （最後の面は尾で見張りが伸びた後の倍率でも） (g) sim.endless の補強はストアの殴り込みの補強。Phaser 非依存・起動時に 1 回。
import type { RaidRules, RaidStageRule } from '../core/raid-data';
import { raidStageRule } from '../core/raid-data';
import { raidCorridorMargin, raidStationClearance, type RaidCorridorArc, type RaidHullAt } from '../core/raid-endless';
import { getEnemyRecord, getVisibilityParams, type GameData } from './game-data';

type Rec = Record<string, unknown>;
/** 奇襲の道の弧を見る間（度） */
const RAID_CORRIDOR_STEP_DEG = 1;
/** 奇襲の道の余白を比べる時の許し（m。浮動小数の誤差） */
const RAID_CORRIDOR_EPS_M = 1e-6;

function bad(msg: string): never {
  throw new Error(`raid.json V-G10: ${msg}（CLAUDE.md §2「殴り込みモード」）`);
}

/**
 * 奇襲と側面の隊が待つ弧（standoff_m の円の上。両舷は raidCorridorMargin が見る）: 隊は自分の筋の点（正横 ＋ 筋のずれ。core/raid-station の raidLaneDeg）の
 * 艦首の側 arrive_ahead_deg までで着いた扱いになり待つ＝一番前の筋の点から arrive_ahead_deg 前 〜 一番後ろの筋の点。筋の数は一番多い場合
 * （陽動＋奇襲で陽動の 1 隊のほかがみな同じ側＝squads_max − 1。筋のずれは (k − (n − 1) / 2) × lane_spacing_m）
 */
export function raidCorridorArcs(r: RaidRules): RaidCorridorArc[] {
  const st = r.doctrines.stealth;
  const lanes = Math.max(1, r.player.squadsMax - 1);
  const laneHalfM = ((lanes - 1) / 2) * st.laneSpacingM;
  const radii = [...new Set([st.standoffM, r.doctrines.flank.standoffM])];
  return radii.map((radiusM) => {
    const halfDeg = ((laneHalfM / radiusM) * 180) / Math.PI;
    return { radiusM, fromDeg: 90 - st.arriveAheadDeg - halfDeg, toDeg: 90 + halfDeg };
  });
}

/** 面の護衛の奇襲の道の余白（m）: 見張りの倍率 detectionMultiplier の時に静音の艇を見つける距離で、どの弧でも一番狭い所 */
export function raidStageCorridorMargin(data: GameData, r: RaidRules, sg: RaidStageRule, detectionMultiplier: number): number {
  const vis = getVisibilityParams(data, r.sea.moon, false);
  const silent = vis.speedFactor.silent * vis.moonFactor * detectionMultiplier;
  const stations = sg.escorts.map((e) => e.station);
  const detectM = sg.escorts.map((e) => getEnemyRecord(data, e.enemyId).detection.base_detect_m * silent);
  let worst = Infinity;
  for (const arc of raidCorridorArcs(r)) worst = Math.min(worst, raidCorridorMargin(stations, detectM, arc, RAID_CORRIDOR_STEP_DEG));
  return worst;
}

/** 面の艦の位置の一番狭い間隔（m。0 以上なら重ならない）と、その 2 隻の番号（0＝旗艦） */
export function raidStageSpacing(data: GameData, r: RaidRules, sg: RaidStageRule): { readonly clearanceM: number; readonly a: number; readonly b: number } {
  const scale = data.hitRateModel.world.ship_hit_scale;
  const hulls: RaidHullAt[] = [sg.flagship.enemyId, ...sg.escorts.map((e) => e.enemyId)].map((id, i) => {
    const rec = getEnemyRecord(data, id);
    const st = i === 0 ? { bearingDeg: 0, rangeM: 0 } : sg.escorts[i - 1]!.station;
    return { lengthM: rec.length_m * scale, beamM: rec.beam_m * scale, bearingDeg: st.bearingDeg, rangeM: st.rangeM };
  });
  let best = { clearanceM: Infinity, a: -1, b: -1 };
  for (let i = 0; i < hulls.length; i++) {
    for (let j = i + 1; j < hulls.length; j++) {
      const c = raidStationClearance(hulls[i]!, hulls[j]!, r.enemy.stationSlackM, sg.zigzagDeg);
      if (c < best.clearanceM) best = { clearanceM: c, a: i, b: j };
    }
  }
  return best;
}

/** V-G10（validateRaid の最後。checkStage は config/raid-data の面の検査 V-G2・V-G3） */
export function checkRaidEndless(data: GameData, r: RaidRules, checkStage: (sg: RaidStageRule, at: string) => void): void {
  const H = r.stages.length;
  const last = r.stages[H - 1]!;
  const e = r.endless;
  const sh = e.ships;
  const handmade = new Set<string>();
  for (const sg of r.stages) for (const id of [sg.flagship.enemyId, ...sg.escorts.map((x) => x.enemyId)]) handmade.add(id);
  const keep = new Set<number>(last.floatplanes === null ? [] : last.floatplanes.sources.map((s) => s.escort));
  if (last.radarPicket !== null) keep.add(last.radarPicket.escort);
  const recordHits = getEnemyRecord(data, last.flagship.enemyId).torpedo_hits_to_sink;
  const tailDet = e.detectionMultiplierAdd > 0 ? e.detectionMultiplierMax : last.detectionMultiplier;
  const enemyIds = new Set((data.enemies.enemies as readonly Rec[]).map((e) => e['id']));
  for (const cid of sh.classMax.keys()) if (!enemyIds.has(cid)) bad(`endless.class_max の ${cid} は enemies.json の記録の id`);
  if (1 + last.escorts.length > sh.shipsMax) bad(`最後の手作りの面の艦（${1 + last.escorts.length} 隻）は endless.ships_max（${sh.shipsMax}）以下`);
  const baseCorridor = raidStageCorridorMargin(data, r, last, last.detectionMultiplier);
  let escorts = last.escorts.length;
  sh.steps.forEach((step, i) => {
    const at = `endless.steps[${i}]`;
    const id = step.add !== null ? step.add.enemyId : step.replace!.enemyId;
    // (a)
    if (!handmade.has(id)) bad(`${at} の ${id} は手作りの面（1〜${H} 面）にいる艦（絵・主砲・砲の組の検査が済んだ艦）`);
    // (b)
    if (step.replace !== null) {
      const x = step.replace.escort;
      if (!(x >= 1 && x <= escorts)) bad(`${at}.replace.escort（${x}）はその面の護衛（1〜${escorts}）`);
      if (keep.has(x)) bad(`${at}.replace.escort（${x}）は水上機を積む艦かレーダーの艦（替えない）`);
    } else escorts++;
    const sg = raidStageRule(r, H + i + 1, recordHits);
    // (c)
    const ids = [sg.flagship.enemyId, ...sg.escorts.map((x) => x.enemyId)];
    if (ids.length > sh.shipsMax) bad(`${at} の面の艦（${ids.length} 隻）は endless.ships_max（${sh.shipsMax}）以下`);
    for (const [cid, max] of sh.classMax) {
      const n = ids.filter((x) => x === cid).length;
      if (n > max) bad(`${at} の面の ${cid}（${n} 隻）は endless.class_max（${max}）以下`);
    }
    // (d)
    checkStage(sg, at);
    for (const x of sg.escorts) {
      const kt = getEnemyRecord(data, x.enemyId).speed_max_kt;
      if (!(kt > e.fleetSpeedMaxKt)) bad(`${at} の ${x.enemyId}（最大 ${kt} kt）は endless.fleet_speed_max_kt（${e.fleetSpeedMaxKt}）より速い（尾で速くなる艦隊に付いて来る）`);
    }
    // (e)
    const sp = raidStageSpacing(data, r, sg);
    if (sp.clearanceM < 0) bad(`${at} の面の艦 ${sp.a} 番と ${sp.b} 番の位置が近すぎる（2 倍の絵の船体と位置の遊び込みで ${Math.round(sp.clearanceM)} m）`);
    // (f)
    const det = i === sh.steps.length - 1 ? Math.max(sg.detectionMultiplier, tailDet) : sg.detectionMultiplier;
    const cm = raidStageCorridorMargin(data, r, sg, det);
    if (cm < baseCorridor - RAID_CORRIDOR_EPS_M) bad(`${at} の面の奇襲の道の余白（${Math.round(cm)} m）が最後の手作りの面（${Math.round(baseCorridor)} m）より狭い`);
  });
  // (g)
  const ups = new Set(((data.store as unknown as Rec)['allies'] as readonly Rec[]).filter((a) => a['kind'] === 'upgrade').map((a) => a['id']));
  for (const u of r.simEndless.upgrades) if (!ups.has(u)) bad(`sim.endless.upgrades の ${u} はストアの殴り込みの補強（store.json の allies の kind upgrade）`);
}
