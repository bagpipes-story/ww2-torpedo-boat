// 殴り込みモード（v0.10.0 S0。data/raid.json）の Boot の検査 V-G1〜V-G6（壊れていれば Boot で止まる。例外は鍵を名指す日本語）。window を読まない（tests と scripts から読める）。
// V-G1 形（core/raid-data の raidRulesFromData: 鍵はちょうど表のとおり・数の範囲・方針の語は enabled の 4 つだけ＝包囲連携 envelop は reserved）
// V-G2 名指した記録がある: 艇（運動・魚雷 1 本以上・煙幕・被害）・魚雷・旗艦と護衛と味方の駆逐艦（AI と反撃の記録・hull_hp）。旗艦は ship_class が battleship か heavy_cruiser
// V-G3 置き方: 出発点は隊の上限・味方の駆逐艦の上限の数だけあり海域の中・艦隊の出発（揺らぎと東西の入れ替え込み）と護衛の位置は縁の向き直しの余白の内側・手持ちの隊は上限以下
// V-G4 方針の距離の筋: 強襲の撃つ距離 ≤ 魚雷の射程・奇襲は fire_range_m < blown_fire_range_m < standoff_m < quiet_m・陽動の輪は flash_reveal_m の内・魚雷の扇は撃つ距離で旗艦の長さより狭くない
// V-G5 奇襲の道: 静音の艇が standoff_m の円の上で護衛にも旗艦にも見つからない（今の見つける式で）・正横は護衛の位置から静音で見つかる距離より遠い（空いている）
// V-G6 帯: 編成は上限の内・id が重ならない。プールの上限（艇 × 魚雷 ＋ 駆逐艦 × 魚雷）は 16 bit の内
import type { RaidRules } from '../core/raid-data';
import { raidRulesFromData } from '../core/raid-data';
import { isBoatDamageDataRecord } from '../core/gunnery';
import { isBoatSmokeDataRecord, smokeParamsFromData } from '../core/smoke';
import { ktToMps, wrapDeg180 } from '../core/units';
import { getBoatRecord, getBoatTorpedoCount, getEnemyRecord, getTorpedoRecord, getVisibilityParams, type GameData } from './game-data';

type Rec = Record<string, unknown>;
export const RAID_FLAGSHIP_CLASSES = ['battleship', 'heavy_cruiser'] as const;

function bad(code: string, msg: string): never {
  throw new Error(`raid.json ${code}: ${msg}（CLAUDE.md §2「殴り込みモード」）`);
}

/** 記録の hull_hp（味方の駆逐艦の砲への耐久・味方の駆逐艦の HP） */
export function raidHullHp(data: GameData, enemyId: string): number {
  const r = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === enemyId);
  const hp = r?.['hull_hp'];
  if (!(typeof hp === 'number' && hp > 0)) return bad('V-G2', `enemies.json の ${enemyId}.hull_hp が無い`);
  return hp;
}

/** data/raid.json の値（V-G1 を通す） */
export function getRaidRules(data: GameData): RaidRules {
  return raidRulesFromData(data.raid);
}

/** Boot の検査（V-G1〜V-G6）。通れば値を返す */
export function validateRaid(data: GameData): RaidRules {
  const r = getRaidRules(data);
  const pl = r.player;
  // V-G2
  const boat = getBoatRecord(data, pl.boatId);
  const boatRec = data.boats.boats.find((b) => b.id === pl.boatId) as unknown as Rec;
  if (!(getBoatTorpedoCount(data, pl.boatId) >= 1)) bad('V-G2', `player.boat_id ${pl.boatId} は魚雷を 1 本以上積む艇`);
  if (!isBoatSmokeDataRecord(boatRec) || smokeParamsFromData(boatRec) === null) bad('V-G2', `player.boat_id ${pl.boatId} は煙幕のある艇（離脱と陽動が使う）`);
  if (!isBoatDamageDataRecord(boatRec)) bad('V-G2', `player.boat_id ${pl.boatId} に hull_hp・damage が無い`);
  const torp = getTorpedoRecord(data, pl.torpedoId);
  getTorpedoRecord(data, r.allies.torpedoId);
  const flag = getEnemyRecord(data, r.enemy.flagship.enemyId);
  const flagClass = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === r.enemy.flagship.enemyId)?.['ship_class'];
  if (!(RAID_FLAGSHIP_CLASSES as readonly unknown[]).includes(flagClass)) bad('V-G2', `enemy.flagship.enemy_id ${r.enemy.flagship.enemyId} の ship_class（${String(flagClass)}）は ${RAID_FLAGSHIP_CLASSES.join(' / ')}`);
  const escorts = r.enemy.escorts.map((e) => getEnemyRecord(data, e.enemyId));
  for (const id of [r.enemy.flagship.enemyId, ...r.enemy.escorts.map((e) => e.enemyId), r.allies.enemyId]) raidHullHp(data, id);
  getEnemyRecord(data, r.allies.enemyId);
  // V-G3
  if (pl.squadsStart > pl.squadsMax) bad('V-G3', 'player.squads_start は squads_max 以下');
  if (pl.startXM.length !== pl.squadsMax) bad('V-G3', `player.start_x_m は squads_max（${pl.squadsMax}）と同じ数`);
  if (r.allies.startXM.length !== r.allies.destroyersMax) bad('V-G3', `allies.start_x_m は destroyers_max（${r.allies.destroyersMax}）と同じ数`);
  const inSea = (x: number, y: number): boolean => x >= 0 && x <= r.sea.widthM && y >= 0 && y <= r.sea.heightM;
  for (const x of pl.startXM) if (!inSea(x, pl.startYM)) bad('V-G3', `player の出発点（${x}, ${pl.startYM}）が海域の外`);
  for (const x of r.allies.startXM) if (!inSea(x, r.allies.startYM)) bad('V-G3', `allies の出発点（${x}, ${r.allies.startYM}）が海域の外`);
  const em = r.sea.exitMarginM;
  for (const x of pl.startXM) if (!(x > em && x < r.sea.widthM - em && pl.startYM > em && pl.startYM < r.sea.heightM - em)) bad('V-G3', `player の出発点（${x}, ${pl.startYM}）は離脱の縁（exit_margin_m ${em}）より内側`);
  const margin = Math.max(flag.patrol.edge_turn_margin_m, ...escorts.map((e) => e.patrol.edge_turn_margin_m));
  const s = r.enemy.start;
  const j = r.enemy.jitter;
  // 旗艦と護衛の位置（艦首 s.heading_deg からの方位）の出発点が、揺らぎの四隅で余白の内側（東西の入れ替えは鏡なので同じ）
  for (const st of [{ bearingDeg: 0, rangeM: 0 }, ...r.enemy.escorts.map((e) => e.station)]) {
    const a = ((s.headingDeg + st.bearingDeg) * Math.PI) / 180;
    const x = s.x + Math.sin(a) * st.rangeM;
    const y = s.y - Math.cos(a) * st.rangeM;
    if (!(x - j.xM >= margin && x + j.xM <= r.sea.widthM - margin && y - j.yM >= margin && y + j.yM <= r.sea.heightM - margin)) bad('V-G3', `艦隊の出発（位置 ${st.bearingDeg}°・${st.rangeM} m・揺らぎ ± 込み）が縁の向き直しの余白 ${margin} m の内側に収まらない`);
  }
  if (Math.abs(wrapDeg180(s.headingDeg - 90)) !== 0 && Math.abs(wrapDeg180(s.headingDeg - 270)) !== 0) bad('V-G3', 'enemy.start.heading_deg は 90 か 270（東西へ進む。東西の入れ替えで鏡に映す）');
  // V-G4
  const po = r.policies;
  const torpRange = Math.max(...torp.settings.map((x) => x.range_m));
  if (po.assault.fireRangeM > torpRange) bad('V-G4', 'policies.assault.fire_range_m が魚雷の射程より遠い');
  const st = po.stealth;
  if (!(st.fireRangeM < st.blownFireRangeM && st.blownFireRangeM < st.standoffM && st.standoffM < st.quietM)) bad('V-G4', 'policies.stealth は fire_range_m < blown_fire_range_m < standoff_m < quiet_m');
  if (!(po.decoy.orbitM + po.decoy.orbitBandM <= po.decoy.flashRevealM)) bad('V-G4', 'policies.decoy は orbit_m + orbit_band_m ≤ flash_reveal_m（輪の上の閃光が見える）');
  if (!(po.aimErrorSilentDeg <= po.aimErrorFullDeg)) bad('V-G4', 'policies.aim_error_silent_deg は aim_error_full_deg 以下');
  // V-G5
  const vis = getVisibilityParams(data, r.sea.moon, false);
  const silent = vis.speedFactor.silent * vis.moonFactor * r.enemy.detectionMultiplier;
  const flagSees = flag.detection.base_detect_m * silent;
  if (!(st.standoffM > flagSees)) bad('V-G5', `policies.stealth.standoff_m（${st.standoffM}）は静音の艇が旗艦に見つかる ${flagSees} m より遠い`);
  if (!(st.fireRangeM < flagSees)) bad('V-G5', `policies.stealth.fire_range_m（${st.fireRangeM}）は静音の艇が旗艦に見つかる ${flagSees} m の内（陽動がいなければ撃つ前に見つかる）`);
  r.enemy.escorts.forEach((e, i) => {
    const sees = escorts[i]!.detection.base_detect_m * silent;
    if (!(st.standoffM - e.station.rangeM > sees)) bad('V-G5', `enemy.escorts[${i}] は standoff_m の円の上の静音の艇を見つける（位置 ${e.station.rangeM} m ＋ ${sees} m）`);
    for (const beam of [90, 270]) {
      const off = Math.abs(wrapDeg180(e.station.bearingDeg - beam));
      // 正横の線（旗艦から外へ）までの護衛の位置の距離
      const dist = off >= 90 ? e.station.rangeM : e.station.rangeM * Math.sin((off * Math.PI) / 180);
      if (!(dist > sees * r.enemy.engagedLookoutFactor)) bad('V-G5', `enemy.escorts[${i}] の位置が正横の道（${beam}°）から ${Math.round(dist)} m で、気を取られた護衛の見つける ${sees * r.enemy.engagedLookoutFactor} m の内（奇襲の道が無い）`);
    }
  });
  // V-G6
  const ids = new Set<string>();
  for (const b of r.bands) {
    if (ids.has(b.id)) bad('V-G6', `sim.bands の id ${b.id} が重なる`);
    ids.add(b.id);
    if (b.squads > pl.squadsMax || b.destroyers > r.allies.destroyersMax) bad('V-G6', `sim.bands ${b.id} の編成が上限を超える`);
  }
  if (!(pl.squadsMax * pl.boatsPerSquad + r.allies.destroyersMax < 0x7fff)) bad('V-G6', 'unit の数が多すぎる');
  if (!(ktToMps(r.enemy.fleetSpeedKt) < boat.speed_bands_kt.silent_max * ktToMps(1) * st.silentSpeedFrac)) bad('V-G5', 'enemy.fleet_speed_kt は静音の艇（silent_max × silent_speed_frac）より遅い（後ろから追いつける）');
  return r;
}
