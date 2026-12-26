// 殴り込みモード（v0.10.0 S0・S0b で全体方針と面。data/raid.json）の Boot の検査 V-G1〜V-G8（壊れていれば Boot で止まる。例外は鍵を名指す日本語）。window を読まない（tests と scripts から読める）。
// V-G1 形（core/raid-data の raidRulesFromData: 鍵はちょうど表のとおり・数の範囲・方針の語は 5 つの順・面は手作りの 10（v0.10.4 S0 で 5 → 10））
// V-G2 名指した記録がある: 艇（運動・魚雷 1 本以上・煙幕・被害）・魚雷・味方の駆逐艦と、面ごとの旗艦と護衛（AI と反撃の記録・hull_hp）。旗艦は ship_class が battleship か heavy_cruiser
//   （v0.10.1 IP2: 護衛の雷撃の魚雷と艦の記録・面の艦の主砲 ship_guns の形・ship_fire.priority_gun_ids は面の艦の guns にある・torpedo_attack.ship_ids は面の艦）
//   （v0.10.3 IP3: 味方の駆逐艦の砲が撃つ allies.gun_target_ids は面の艦で、どの面の旗艦でもない）
// V-G3 置き方: 出発点は隊の上限・味方の駆逐艦の上限の数だけあり海域の中・面ごとの艦隊の出発（揺らぎと東西の入れ替え込み）と護衛の位置は縁の向き直しの余白の内側・手持ちの隊は上限以下
// V-G4 方針の距離の筋: 撃つ距離 ≤ 魚雷の射程（v0.10.1 IP2: 護衛の雷撃の fire_range_m も）・奇襲は fire_range_m < blown_fire_range_m < standoff_m < quiet_m・陽動の輪は flash_reveal_m の内で旗艦が逃げる turn_away_m の外・側面の円も turn_away_m の外・
// 筋は separation_m < lane_spacing_m ≤ 円 ÷ 4（v0.10.3 IP2）
//   （v0.10.1 IP1: 着いた扱いの角 arrive_deg ≤ arrive_ahead_deg ≤ arc_step_deg・寄る時の転舵の許し run_in_turn_deg ≥ 90）
// V-G5 1 面の奇襲の道: 静音の艇が standoff_m の円の上で護衛にも旗艦にも見つからない・正横は護衛の位置から静音で見つかる距離より遠い（空いている）・艦隊は静音の艇より遅い
//   （2 面からは道を塞ぐ・レーダーで見つける・速い旗艦が面の難しさ＝検査しない）
// V-G6 帯と面の狙い: 帯の編成は上限の内・id が重ならない。面の狙い（全戦力の一番良い方針の勝ち）は 2 面から先へ上限が下がり続ける
// V-G7 魚雷への射撃（hit_rate_model.json の historical_mode.torpedo_defense＝core/torpedo-defense の V-TD1）と、6 面からの伸び（上限・下限が最後の手作りの面の値の外側）
// V-G8 味方の駆逐艦は面の艦の主砲 1 門の命中 enemy.ship_fire.ally_main_hits 発（2〜3 発）で沈む（v0.10.3 IP3。補強の無い船体で見る＝validateRaidAllyHits。Boot と tests が base の data で 1 回）
// V-G10 11 面からの艦の変化ごとの面（v0.10.4 S3。config/raid-endless-data）
// V-G11 艦の傷みの効き（v0.13.1 IP7-2。config/raid-damage-data）: 中破・大破の境は絵と同じ値・大破の艦がどの面でも艦隊の速さに付いて行ける・大破の護衛が位置の遊びの内に落ち着ける
// V-G12 追加装備 allies.fittings は買っていない値（v0.13.9。config/raid-fittings-data の validateRaidFittings＝Boot と tests が base の data で 1 回・出撃の写しでは見ない）
// V-G9 夜の水上機（v0.10.4 S2。ユーザーの決め U-A12）: 1 面には無い・機（enemies.json）と段階（risk_events.json）の記録が任務と同じ式で組める・積む艦は戦艦・重巡・水上機母艦・
//   照明弾で見つかる距離は光の半径以上で奇襲の円（standoff_m − arrive_band_m）より内・回避の反応 ＋ 振る秒は爆撃進路の始まりから着弾までを覆う・最初の発進 ＋ 哨戒点まで ＋ 60 秒が夜明けより前
import type { RaidRules, RaidStageRule } from '../core/raid-data';
import { isEnemyAircraftEventRecord, isSeaplaneDataRecord, seaplaneParamsFromData, type SeaplaneParams } from '../core/seaplane-data';
import { raidRulesFromData } from '../core/raid-data';
import { isBoatDamageDataRecord } from '../core/gunnery';
import { isBoatSmokeDataRecord, smokeParamsFromData } from '../core/smoke';
import { torpedoDefenseParamsFromData, type TorpedoDefenseParams } from '../core/torpedo-defense';
import { ktToMps, wrapDeg180 } from '../core/units';
import { getBoatRecord, getBoatTorpedoCount, getEnemyRecord, getEnemyShipGuns, getTorpedoRecord, getVisibilityParams, type GameData } from './game-data';
import { getAntiAircraftParams, getBoatGunParams } from './loadout-data';
import { checkRaidDamage } from './raid-damage-data';
import { checkRaidEndless } from './raid-endless-data';

type Rec = Record<string, unknown>;
export const RAID_FLAGSHIP_CLASSES = ['battleship', 'heavy_cruiser'] as const;
/** v0.10.4 S2: 水上機を積める艦の ship_class（V-G9） */
export const RAID_FLOATPLANE_CLASSES = ['battleship', 'heavy_cruiser', 'seaplane_tender'] as const;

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

/** 魚雷への射撃の値（hit_rate_model.json の historical_mode.torpedo_defense。V-TD1 を通す。rateFactor は殴り込みの面の倍率・任務は 1） */
export function getTorpedoDefenseParams(data: GameData, rateFactor = 1): TorpedoDefenseParams {
  return torpedoDefenseParamsFromData((data.hitRateModel.historical_mode as unknown as Rec)['torpedo_defense'], rateFactor);
}

/** 魚雷の記録の wake_visible（雷跡が見える＝魚雷への射撃の的になる） */
export function torpedoWakeVisible(data: GameData, torpedoId: string): boolean {
  const r = (data.torpedoes.torpedoes as readonly Rec[]).find((t) => t['id'] === torpedoId);
  if (typeof r?.['wake_visible'] !== 'boolean') throw new Error(`torpedoes.json の ${torpedoId}.wake_visible が無い`);
  return r['wake_visible'];
}

/**
 * v0.10.4 S2: 殴り込みの夜の水上機の値（enemies.json の enemy.air.plane_id と risk_events.json の enemy.air.event_id の params。任務と同じ凍結の式 seaplaneParamsFromData＝V-G9 の検査込み）。
 * boat は殴り込みの艇の静音の上限 kt（航跡の閾値）と当たりの半長・半幅
 */
export function getRaidAirPlane(data: GameData, r: RaidRules, timeScale: number, boat: { silentMaxKt: number; halfLengthM: number; halfBeamM: number }): SeaplaneParams {
  const a = r.enemy.air;
  const plane = (data.enemies.enemies as readonly unknown[]).find((e) => (e as Rec)['id'] === a.planeId);
  if (!plane || !isSeaplaneDataRecord(plane)) return bad('V-G9', `enemy.air.plane_id ${a.planeId} は enemies.json の水上機の記録（speed_kt / altitude_m / flare / bomb / detection）`);
  const ev = data.riskEvents.events.find((e) => e.id === a.eventId);
  if (!ev || !isEnemyAircraftEventRecord(ev)) return bad('V-G9', `enemy.air.event_id ${a.eventId} は risk_events.json の params のある水上機の出来事`);
  return seaplaneParamsFromData(plane, ev, timeScale, boat);
}

/** v0.10.4 S2: 夜の水上機を切った data の写し（どの面も floatplanes を null。?debug&raid の &noair と模擬の A/B。base は書き換えない） */
export function raidDataNoAir(data: GameData): GameData {
  const raid = JSON.parse(JSON.stringify(data.raid)) as Rec;
  for (const st of raid['stages'] as Rec[]) st['floatplanes'] = null;
  return { ...data, raid } as unknown as GameData;
}

/** V-G9（v0.10.4 S2）: 夜の水上機 */
function checkAir(data: GameData, r: RaidRules): void {
  const a = r.enemy.air;
  if (r.stages[0]!.floatplanes !== null) bad('V-G9', '1 面に水上機は置かない（stages[0].floatplanes は null）');
  const boat = getBoatRecord(data, r.player.boatId);
  const world = data.hitRateModel.world;
  const p = getRaidAirPlane(data, r, world.time_scale, { silentMaxKt: boat.speed_bands_kt.silent_max, halfLengthM: (boat.length_m * world.hit_scale) / 2, halfBeamM: (boat.beam_m * world.hit_scale) / 2 });
  const st = r.doctrines.stealth;
  const ring = Math.min(st.standoffM, r.doctrines.flank.standoffM) - st.arriveBandM;
  if (!(a.flareRevealM >= Math.sqrt(p.flareRadius2) && a.flareRevealM < ring)) bad('V-G9', `enemy.air.flare_reveal_m（${a.flareRevealM}）は照明弾の光の半径（${Math.sqrt(p.flareRadius2)} m）以上で、奇襲と側面の円（${ring} m）より内`);
  const toImpact = p.overpassS + p.bombFallFeelS;
  if (!(a.dodgeReactS + a.dodgeHoldS >= toImpact)) bad('V-G9', `enemy.air の dodge_react_s ＋ dodge_hold_s は爆撃進路の始まりから着弾まで（${toImpact.toFixed(2)} 秒）を覆う`);
  // v0.10.4 IP4（U-A15）: 殴り込みの機銃が水上機を撃つ距離は任務の対空の射程より短くしない
  const missionAa = getAntiAircraftParams(data).rangeM;
  if (!(a.aaRangeM >= missionAa)) bad('V-G9', `enemy.air.aa_range_m（${a.aaRangeM}）は任務の対空の射程 anti_aircraft.range_m（${missionAa} m）以上`);
  for (const sg of r.stages) {
    const fp = sg.floatplanes;
    if (fp === null) continue;
    const at = `stages[${sg.id - 1}].floatplanes`;
    const ids = [sg.flagship.enemyId, ...sg.escorts.map((e) => e.enemyId)];
    for (const s of fp.sources) {
      const cls = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === ids[s.escort])?.['ship_class'];
      if (!(RAID_FLOATPLANE_CLASSES as readonly unknown[]).includes(cls)) bad('V-G9', `${at} の escort ${s.escort}（${ids[s.escort]}・${String(cls)}）は ${RAID_FLOATPLANE_CLASSES.join(' / ')}`);
    }
    const dur = sg.durationS ?? r.sea.durationS;
    if (!(fp.firstLaunchS + p.patrolFromS + 60 < dur)) bad('V-G9', `${at} の最初の発進 ＋ 哨戒点まで（${p.patrolFromS} 秒）＋ 60 秒は夜明け（${dur} 秒）より前`);
  }
  // v0.10.4 S2b: 11 面からの伸びの上限は最後の手作りの面の値以上（面ごとに減らない）・殴り込みの艇に機銃（対空）がある
  const last = r.stages[r.stages.length - 1]!.floatplanes;
  const g = r.endless.floatplanes;
  if (last !== null) {
    let total = 0;
    for (const s of last.sources) total += s.sorties;
    if (!(g.sortiesMax >= total && g.airborneMax >= last.airborneMax)) bad('V-G9', `endless.floatplane_sorties_max（${g.sortiesMax}）と floatplane_airborne_max（${g.airborneMax}）は最後の手作りの面（発進 ${total}・同時 ${last.airborneMax}）以上`);
  }
  if (getBoatGunParams(data, r.player.boatId) === null) bad('V-G9', `player.boat_id ${r.player.boatId} に gun_battery が無い（機銃で水上機を撃つ。v0.10.4 S2b）`);
}

/** 面ごとの V-G2・V-G3 */
function checkStage(data: GameData, r: RaidRules, sg: RaidStageRule, at = `stages[${sg.id - 1}]`): void {
  const flag = getEnemyRecord(data, sg.flagship.enemyId);
  const flagClass = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === sg.flagship.enemyId)?.['ship_class'];
  if (!(RAID_FLAGSHIP_CLASSES as readonly unknown[]).includes(flagClass)) bad('V-G2', `${at}.flagship.enemy_id ${sg.flagship.enemyId} の ship_class（${String(flagClass)}）は ${RAID_FLAGSHIP_CLASSES.join(' / ')}`);
  const escorts = sg.escorts.map((e) => getEnemyRecord(data, e.enemyId));
  for (const id of [sg.flagship.enemyId, ...sg.escorts.map((e) => e.enemyId)]) raidHullHp(data, id);
  const margin = Math.max(flag.patrol.edge_turn_margin_m, ...escorts.map((e) => e.patrol.edge_turn_margin_m));
  const s = r.enemy.start;
  const j = r.enemy.jitter;
  // 旗艦と護衛の位置（艦首 s.heading_deg からの方位）の出発点が、揺らぎの四隅で余白の内側（東西の入れ替えは鏡なので同じ）
  for (const st of [{ bearingDeg: 0, rangeM: 0 }, ...sg.escorts.map((e) => e.station)]) {
    const a = ((s.headingDeg + st.bearingDeg) * Math.PI) / 180;
    const x = s.x + Math.sin(a) * st.rangeM;
    const y = s.y - Math.cos(a) * st.rangeM;
    if (!(x - j.xM >= margin && x + j.xM <= r.sea.widthM - margin && y - j.yM >= margin && y + j.yM <= r.sea.heightM - margin)) bad('V-G3', `${at} の艦隊の出発（位置 ${st.bearingDeg}°・${st.rangeM} m・揺らぎ ± 込み）が縁の向き直しの余白 ${margin} m の内側に収まらない`);
  }
  if (!(ktToMps(sg.fleetSpeedKt) < ktToMps(flag.speed_max_kt))) bad('V-G3', `${at}.fleet_speed_kt は旗艦の最大速力（${flag.speed_max_kt} kt）より遅い`);
}

/**
 * V-G8（v0.10.3 IP3。ユーザーの要望 2026-12-08「味方の駆逐艦が敵の主砲1発で沈むのが理不尽なので2,3発で沈むようにしてください」）: 面の艦の主砲（記録の ship_guns）の 1 門の命中で、
 * 味方の駆逐艦（補強の無い記録の hull_hp）が沈むまでの発の数が enemy.ship_fire.ally_main_hits の内＝最少は主砲のほかの砲で下限（船体 × ally_floor_ratio）まで削れた船体から・
 * 最多は満ちた船体から。補強「応急修理」は船体を延ばす（最多を超える＝買い足しで強くなる側）ので出撃の写しでは見ない＝Boot と tests が base の data で 1 回
 */
export function validateRaidAllyHits(data: GameData): void {
  const r = getRaidRules(data);
  const sf = r.enemy.shipFire;
  const hull = raidHullHp(data, r.allies.enemyId);
  const floor = hull * sf.allyFloorRatio;
  const [fewest, most] = sf.allyMainHits;
  const ids = new Set<string>();
  for (const sg of r.stages) for (const id of [sg.flagship.enemyId, ...sg.escorts.map((e) => e.enemyId)]) ids.add(id);
  for (const id of ids) {
    for (const g of getEnemyShipGuns(data, id)) {
      const fromFloor = Math.ceil(floor / g.damage);
      const fromFull = Math.ceil(hull / g.damage);
      if (!(fromFloor >= fewest && fromFull <= most)) bad('V-G8', `${id} の主砲 ${g.id}（命中 ${g.damage}）で味方の駆逐艦（船体 ${hull}・下限 ${floor}）が沈むまで ${fromFloor}〜${fromFull} 発（enemy.ship_fire.ally_main_hits は ${fewest}〜${most} 発）`);
    }
  }
}

/** Boot の検査（V-G1〜V-G7・V-G9・V-G10）。通れば値を返す */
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
  torpedoWakeVisible(data, pl.torpedoId);
  torpedoWakeVisible(data, r.allies.torpedoId);
  getEnemyRecord(data, r.allies.enemyId);
  raidHullHp(data, r.allies.enemyId);
  // v0.13.1 S2: 改装の段の記録（艦種は段の名と同じ＝軽巡は light_cruiser…・砲がある・船体がある）
  const rf = r.allies.refits;
  for (const [tier, cls] of [['cl', 'light_cruiser'], ['ca', 'heavy_cruiser'], ['bb', 'battleship'], ['av', 'seaplane_tender']] as const) {
    const id = rf[tier].enemyId;
    getEnemyRecord(data, id);
    raidHullHp(data, id);
    const got = (data.enemies.enemies as readonly Rec[]).find((e) => e['id'] === id)?.['ship_class'];
    if (got !== cls) bad('V-G2', `allies.refits.${tier}.enemy_id ${id} の ship_class は ${cls}（${String(got)}）`);
  }
  const ta = r.enemy.torpedoAttack;
  const taTorp = getTorpedoRecord(data, ta.torpedoId);
  for (const id of ta.shipIds) getEnemyRecord(data, id);
  const stageIds = new Set<string>();
  for (const sg of r.stages) for (const id of [sg.flagship.enemyId, ...sg.escorts.map((e) => e.enemyId)]) stageIds.add(id);
  const stageGunIds = new Set<string>();
  for (const id of stageIds) {
    for (const g of getEnemyRecord(data, id).guns) stageGunIds.add(g.id);
    getEnemyShipGuns(data, id);
  }
  for (const id of r.enemy.shipFire.priorityGunIds) if (!stageGunIds.has(id)) bad('V-G2', `enemy.ship_fire.priority_gun_ids の ${id} は面の艦の guns に無い`);
  for (const id of ta.shipIds) if (!stageIds.has(id)) bad('V-G2', `enemy.torpedo_attack.ship_ids の ${id} は面の艦に無い`);
  // V-G3
  if (pl.squadsStart > pl.squadsMax) bad('V-G3', 'player.squads_start は squads_max 以下');
  if (pl.startXM.length !== pl.squadsMax) bad('V-G3', `player.start_x_m は squads_max（${pl.squadsMax}）と同じ数`);
  if (r.allies.startXM.length !== r.allies.destroyersMax) bad('V-G3', `allies.start_x_m は destroyers_max（${r.allies.destroyersMax}）と同じ数`);
  const inSea = (x: number, y: number): boolean => x >= 0 && x <= r.sea.widthM && y >= 0 && y <= r.sea.heightM;
  for (const x of r.allies.startXM) if (!inSea(x, r.allies.startYM)) bad('V-G3', `allies の出発点（${x}, ${r.allies.startYM}）が海域の外`);
  const em = r.sea.exitMarginM;
  for (const x of pl.startXM) if (!(x > em && x < r.sea.widthM - em && pl.startYM > em && pl.startYM < r.sea.heightM - em)) bad('V-G3', `player の出発点（${x}, ${pl.startYM}）は離脱の縁（exit_margin_m ${em}）より内側`);
  const s = r.enemy.start;
  if (Math.abs(wrapDeg180(s.headingDeg - 90)) !== 0 && Math.abs(wrapDeg180(s.headingDeg - 270)) !== 0) bad('V-G3', 'enemy.start.heading_deg は 90 か 270（東西へ進む。東西の入れ替えで鏡に映す）');
  for (const sg of r.stages) checkStage(data, r, sg);
  // V-G2（v0.10.3 IP3。面の旗艦の艦種の検査の後）: 味方の駆逐艦の砲が撃つ艦は面の艦で、どの面の旗艦でもない
  const flagIds = new Set(r.stages.map((sg) => sg.flagship.enemyId));
  for (const id of r.allies.gunTargetIds) {
    if (!stageIds.has(id)) bad('V-G2', `allies.gun_target_ids の ${id} は面の艦に無い`);
    if (flagIds.has(id)) bad('V-G2', `allies.gun_target_ids の ${id} は面の旗艦（味方の駆逐艦の砲は旗艦を撃たない。v0.10.3 IP3）`);
  }
  // V-G4
  const po = r.doctrines;
  const torpRange = Math.max(...torp.settings.map((x) => x.range_m));
  if (po.assault.fireRangeM > torpRange || po.flank.fireRangeM > torpRange) bad('V-G4', 'doctrines の fire_range_m が魚雷の射程より遠い');
  if (ta.fireRangeM > taTorp.settings[taTorp.default_setting]!.range_m) bad('V-G4', 'enemy.torpedo_attack.fire_range_m が魚雷の射程（既定の速さ）より遠い');
  const allyTorp = getTorpedoRecord(data, r.allies.torpedoId);
  if (r.allies.torpedoRangeM > allyTorp.settings[allyTorp.default_setting]!.range_m) bad('V-G4', 'allies.torpedo_range_m が味方の駆逐艦の魚雷の射程（既定の速さ）より遠い');
  if (!(r.allies.litTorpedoRangeM >= r.allies.torpedoRangeM && r.allies.litTorpedoRangeM <= allyTorp.settings[allyTorp.default_setting]!.range_m)) bad('V-G4', 'allies.lit_torpedo_range_m は torpedo_range_m 以上で味方の駆逐艦の魚雷の射程（既定の速さ）の内（v0.10.3 IP1）');
  const st = po.stealth;
  if (!(st.fireRangeM < st.blownFireRangeM && st.blownFireRangeM < st.standoffM && st.standoffM < st.quietM)) bad('V-G4', 'doctrines.stealth は fire_range_m < blown_fire_range_m < standoff_m < quiet_m');
  // v0.10.1 IP1: 着いた扱い（正横の arrive_deg・艦首の側の arrive_ahead_deg）は円を回らずに側の点を狙う角（arc_step_deg）の内。並んで走る隊は艦隊の正横へ寄るので寄る時の転舵は 90° を超えうる
  if (!(st.arriveDeg <= st.arriveAheadDeg && st.arriveAheadDeg <= st.arcStepDeg)) bad('V-G4', 'doctrines.stealth は arrive_deg ≤ arrive_ahead_deg ≤ arc_step_deg');
  if (!(st.runInTurnDeg >= 90)) bad('V-G4', 'doctrines.stealth.run_in_turn_deg は 90 以上（艦隊と並んで走る隊が正横の旗艦へ寄れる）');
  // v0.10.3 IP2: 筋の間は円の 1/4 以下（筋が正横から大きく外れない）で、離れる距離は筋の間より短い（隣の筋で待つ隊どうしを押し合わない）
  if (!(st.laneSpacingM <= Math.min(st.standoffM, po.flank.standoffM) / 4 && st.separationM < st.laneSpacingM)) bad('V-G4', 'doctrines.stealth は separation_m < lane_spacing_m ≤ standoff_m ÷ 4（筋と離れる距離。v0.10.3 IP2）');
  if (!(po.decoy.orbitM + po.decoy.orbitBandM <= po.decoy.flashRevealM)) bad('V-G4', 'doctrines.decoy は orbit_m + orbit_band_m ≤ flash_reveal_m（輪の上の閃光が見える）');
  if (!(po.decoy.orbitM - po.decoy.orbitBandM > r.enemy.turnAwayM)) bad('V-G4', 'doctrines.decoy の輪（orbit_m − orbit_band_m）は enemy.turn_away_m の外（旗艦を逃がさずに目だけ引く）');
  if (!(po.flank.standoffM > r.enemy.turnAwayM && po.flank.fireRangeM < po.flank.standoffM)) bad('V-G4', 'doctrines.flank は fire_range_m < standoff_m で、standoff_m は enemy.turn_away_m の外');
  // v0.13.13: 波状攻撃は前の波が遠め・後ろの波が近くで撃ち、待つ円は旗艦が逃げ始める距離の外（待つ波が旗艦を逃がさない）
  const wv = po.waves;
  if (!(wv.fireRangeM < wv.frontFireRangeM && wv.frontFireRangeM < wv.standoffM && wv.standoffM > r.enemy.turnAwayM && wv.frontFireRangeM <= torpRange)) bad('V-G4', 'doctrines.waves は fire_range_m < front_fire_range_m < standoff_m で、standoff_m は enemy.turn_away_m の外・魚雷の射程の内');
  if (!(po.aimErrorSilentDeg <= po.aimErrorFullDeg)) bad('V-G4', 'doctrines.aim_error_silent_deg は aim_error_full_deg 以下');
  // V-G5（1 面だけ）
  const s1 = r.stages[0]!;
  const flag1 = getEnemyRecord(data, s1.flagship.enemyId);
  const vis = getVisibilityParams(data, r.sea.moon, false);
  const silent = vis.speedFactor.silent * vis.moonFactor * s1.detectionMultiplier;
  const flagSees = flag1.detection.base_detect_m * silent;
  if (!(st.standoffM > flagSees)) bad('V-G5', `doctrines.stealth.standoff_m（${st.standoffM}）は 1 面で静音の艇が旗艦に見つかる ${flagSees} m より遠い`);
  if (!(st.fireRangeM < flagSees)) bad('V-G5', `doctrines.stealth.fire_range_m（${st.fireRangeM}）は 1 面で静音の艇が旗艦に見つかる ${flagSees} m の内（陽動がいなければ撃つ前に見つかる）`);
  s1.escorts.forEach((e, i) => {
    const sees = getEnemyRecord(data, e.enemyId).detection.base_detect_m * silent;
    if (!(st.standoffM - e.station.rangeM > sees)) bad('V-G5', `stages[0].escorts[${i}] は standoff_m の円の上の静音の艇を見つける（位置 ${e.station.rangeM} m ＋ ${sees} m）`);
    for (const beam of [90, 270]) {
      const off = Math.abs(wrapDeg180(e.station.bearingDeg - beam));
      // 正横の線（旗艦から外へ）までの護衛の位置の距離
      const dist = off >= 90 ? e.station.rangeM : e.station.rangeM * Math.sin((off * Math.PI) / 180);
      if (!(dist > sees * s1.engagedLookoutFactor)) bad('V-G5', `stages[0].escorts[${i}] の位置が正横の道（${beam}°）から ${Math.round(dist)} m で、気を取られた護衛の見つける ${sees * s1.engagedLookoutFactor} m の内（奇襲の道が無い）`);
    }
  });
  if (s1.radarPicket !== null) bad('V-G5', '1 面にレーダーの見張り艦は置かない（奇襲の道が要る）');
  if (!(ktToMps(s1.fleetSpeedKt) < boat.speed_bands_kt.silent_max * ktToMps(1) * st.silentSpeedFrac)) bad('V-G5', 'stages[0].fleet_speed_kt は静音の艇（silent_max × silent_speed_frac）より遅い（後ろから追いつける）');
  // V-G6
  const ids = new Set<string>();
  for (const b of r.bands) {
    if (ids.has(b.id)) bad('V-G6', `sim.bands の id ${b.id} が重なる`);
    ids.add(b.id);
    if (b.squads > pl.squadsMax || b.destroyers > r.allies.destroyersMax) bad('V-G6', `sim.bands ${b.id} の編成が上限を超える`);
  }
  if (!(pl.squadsMax * pl.boatsPerSquad + r.allies.destroyersMax < 0x7fff)) bad('V-G6', 'unit の数が多すぎる');
  if (s1.winMaxPct !== null) bad('V-G6', '1 面の狙いは sim.bands（stages[0].target_win_pct は null）');
  for (let i = 2; i < r.stages.length; i++) {
    const a = r.stages[i - 1]!;
    const b = r.stages[i]!;
    if (a.winMaxPct === null || b.winMaxPct === null || a.winMinPct === null || b.winMinPct === null) bad('V-G6', `stages[${i - 1}]・stages[${i}] の target_win_pct が無い`);
    else if (!(b.winMaxPct < a.winMaxPct && b.winMinPct < a.winMinPct)) bad('V-G6', `stages[${i}].target_win_pct は前の面より低い（面ごとに難しくなる）`);
  }
  // V-G4（帯の編成が確かめられてから。v0.13.13）: 自動が波状攻撃を選ぶ条件。標準の戦力（帯と面の狙いを測る編成の一番多い隊）でも最後の手作りの面（11 面からの伸びの基）でも選ばない＝帯・面の狙い・
  // 11 面からの曲線・友軍艦の装備の較正は前の自動のまま。強襲を選ぶ残りの秒より長い
  const au = po.auto;
  const bandSquads = Math.max(...r.bands.map((b) => b.squads));
  const lastEscorts = r.stages[r.stages.length - 1]!.escorts.length;
  if (!(au.wavesMinSquads > bandSquads)) bad('V-G4', `doctrines.auto.waves_min_squads は帯の編成の隊（${bandSquads}）より多い`);
  if (!(au.wavesMaxEscorts < lastEscorts)) bad('V-G4', `doctrines.auto.waves_max_escorts は最後の手作りの面の護衛（${lastEscorts} 隻）より少ない`);
  if (!(au.wavesCruiserMaxEscorts <= au.wavesMaxEscorts)) bad('V-G4', 'doctrines.auto.waves_cruiser_max_escorts は waves_max_escorts 以下');
  if (!(au.wavesMinLeftS > au.assaultBelowS && au.wavesMinLeftS < r.sea.durationS)) bad('V-G4', 'doctrines.auto.waves_min_left_s は assault_below_s より長く、sea.duration_s より短い');
  // V-G7
  getTorpedoDefenseParams(data);
  const last = r.stages[r.stages.length - 1]!;
  const e = r.endless;
  if (!(e.detectionMultiplierMax >= last.detectionMultiplier && e.fleetSpeedMaxKt >= last.fleetSpeedKt && e.zigzagSMin <= last.zigzagS && e.defenseFactorMax >= last.defenseFactor)) bad('V-G7', 'endless の上限・下限は最後の手作りの面の値の外側（6 面から難しくなり続ける）');
  if (!(e.fleetSpeedMaxKt < getEnemyRecord(data, last.flagship.enemyId).speed_max_kt)) bad('V-G7', 'endless.fleet_speed_max_kt は最後の面の旗艦の最大速力より遅い');
  // V-G9
  checkAir(data, r);
  // V-G10（v0.10.4 S3）: 11 面からの艦の変化ごとの面
  checkRaidEndless(data, r, (sg, at) => checkStage(data, r, sg, `${at} の ${sg.id} 面`));
  checkRaidDamage(data, r); // V-G11（v0.13.1 IP7-2。V-G10 の後＝艦の変化ごとの面が組めると分かってから）
  return r;
}
