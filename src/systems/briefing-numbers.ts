// Briefing の数値（v0.4.0。v0.6.3 で world-setup から切り出し。中身はそのまま）。world-setup.ts が再 export する（今までの import のため）。
// v0.11.0 S2: 英語の時は文の句の鍵（*Ja）に英語の句が入る（isEn() ? 英語 : 日本語。数・鍵の有る無しは同じ）。行に組むのは core/briefing-en の briefingRowsEn。
import { NO_WEAPON_BRIEFING_JA, allyBriefingJa, bearingJa, compassJa, landingBriefingJa, patrolAirDetectJa, patrolWeaponBriefingJa, ptGunBriefingJa, radarBriefingJa, type BriefingNumbers } from '../core/briefing';
import { dawnConditionEn, dawnConditionJa } from '../core/dawn-air';
import { EVAC_FUEL_NOTE_JA, EVAC_RAID_HAZARD_JA, EVAC_REPASS_JA, EVAC_SUCCESS_TAIL_JA, EVAC_WEAPON_JA, evacAfterRaidHazardJa, evacClockJa, evacDayRowEn, evacDayRowJa, evacEnemyRowEn, evacEnemyRowJa } from '../core/evac-briefing';
import { DAWN_STRIKE_EVENT_ID } from '../core/air-strike-data';
import { EVAC_EVENT_ID } from '../core/evac-data';
import { bearingDeg } from '../core/ship-ai';
import { enemyDetectRangeM, playerVisRangeM } from '../core/visibility';
import { ANCHOR_BRIEF_HINT_JA } from '../ui/anchor-texts';
import { armsBriefingEn, armsBriefingJa } from '../ui/arms-lines';
import { rescueClockBriefingJa, rescueDayRowJa, rescueWeaponBriefingJa } from '../ui/rescue-texts';
import { PT_NAME_DEFAULT_JA } from '../config/pt-config';
import type { WorldSetup } from './world-setup';
import { isEn } from '../i18n/lang';
import {
  ANCHOR_BRIEF_HINT_EN,
  EVAC_FUEL_NOTE_EN,
  EVAC_RAID_HAZARD_EN,
  EVAC_REPASS_EN,
  EVAC_SUCCESS_TAIL_EN,
  EVAC_WEAPON_EN,
  NO_WEAPON_EN,
  airDetectEn,
  allyEn,
  anchoredAtEn,
  dirEn,
  dirsEn,
  evacAfterRaidEn,
  evacClockEn,
  landingEn,
  patrolWeaponEn,
  ptGunEn,
  radarEn,
  rescueClockEn,
  rescueWeaponEn,
  sightEn,
} from '../i18n/en/briefing';

/** Briefing の数値（?debug の上書き込みで Mission と同じ値）: 視程、巡航・静音で見つかる距離（雨なし）、夜明け、割当、魚雷、帰投地点と海域 */
export function briefingNumbers(s: WorldSetup, aimAssistJa: string = '', ptNameJa: string = PT_NAME_DEFAULT_JA): BriefingNumbers {
  const f = s.vis.speedFactor;
  return {
    // 見越し点マーカーの解放の状態（v0.5.2）。無ければ鍵ごと省く（Briefing を作るときの 1 回だけ）。米PT の任務（v0.6.3。魚雷を撃たない）はマーカーが無いので出さない
    ...(aimAssistJa && !s.ptBoats && !s.patrolAir && !s.evac ? { aimAssistJa } : {}),
    // 米PT の任務（v0.6.3）は条件の武器の句: 砲の名から（実機 1 回目から jp_05 は T-14 の 13mm、v0.6.4 の jp_01 は T-38 の 25mm）か撃たない（none）。他の任務は鍵ごと省く
    ...(s.ptBoats ? { weaponJa: isEn() ? (s.guns ? ptGunEn(s.guns.label) : NO_WEAPON_EN) : s.guns ? ptGunBriefingJa(s.guns.label) : NO_WEAPON_BRIEFING_JA } : {}),
    // 夜の哨戒機の任務（v0.6.7。jp_02）: 機銃の句（v0.6.8。v0.6.7 は武器なし）と航跡の出る速さ（静音の上限）、月の行の空からの見え方（航跡・動く船体・停止）。見越し点マーカーは出さない（狙う艦が無い）。他の任務は鍵ごと省く
    ...(s.patrolAir ? patrolPart(s.patrolAir.gate) : {}),
    // もう一つの兵装の一言（v0.6.8。魚雷と機銃は全任務で両方使える）: 艦の任務は「機銃は艦に効かない」、大発の任務は「魚雷は大発の下を抜ける」。WorldSetup だけから（ui/arms-lines）。無い任務は鍵ごと省く
    ...secondaryPart(s),
    // 輸送隊の任務（v0.6.4 レビュー ux-6。jp_01）と揚陸の任務（v0.6.9。jp_04。spec R8/F10）は帰投地点の方角を自艇の出発点から（中心からの「南東」は出発点からは東・上陸の先頭からは北東だった）。他の任務は鍵ごと省く
    ...(s.convoy || s.landing ? { homeFromJa: dirOf(bearingJa(bearingDeg(s.playerStart.x, s.playerStart.y, s.mission.returnPoint.x, s.mission.returnPoint.y))) } : {}),
    // 停泊して揚陸する輸送船の任務（v0.6.9。jp_04）: 条件の最後の句（帰投の輪で待てる・揚陸の秒・沈むまでの本数・教え「輸送船から離れて戦え」・米PT の魚雷は自艇の下を抜ける）。他の任務は鍵ごと省く
    ...(s.landing ? { landingJa: isEn() ? landingEn(s.landing.params.unloadS, s.landing.params.hitsToSink) : landingBriefingJa(s.landing.params.unloadS, s.landing.params.hitsToSink) } : {}),
    // 味方の駆逐艦 卯月（v0.6.10 S7。jp_04。LD4・LD16）: 敵の行の後ろに「輸送船の北東に味方の卯月。走るPTを照らして撃つ」（方角は泊地から卯月へ。今夜の泊地の南北のずれでも北東）。無い任務・&noally は鍵ごと省く
    ...(s.landing && s.allyDestroyer ? { allyJa: allyPhrase(s.allyDestroyer.labelJa, bearingJa(bearingDeg(s.landing.params.x, s.landing.params.y, s.allyDestroyer.x, s.allyDestroyer.y))) } : {}),
    // 空襲下の退避（v0.6.11 S6。jp_03。spec-v0611-r2 §10.5）: 成功の尾・時の行・敵の波・危険の名前（昼の言い方）・条件の時計と燃料と機銃ともう一度来る編隊。見越し点マーカーは出さない（狙う艦が無い）。他の任務は鍵ごと省く
    ...evacPart(s),
    // 止まった艦の任務（v0.8.1 S4。us_06。spec-v0810 §3.7 D-O6）: 敵の行の括弧「（南西に停泊）」＝自艇の出発点から見た隊の先頭の艦（今夜の揺らぎ込み）。無い任務は鍵ごと省く
    ...(s.anchors && s.destroyer ? { enemyAtJa: anchoredPhrase(bearingJa(bearingDeg(s.playerStart.x, s.playerStart.y, s.destroyer.starts[0]!.x, s.destroyer.starts[0]!.y))) } : {}),
    // 岸の陰（v0.8.1 IP1。us_06。実機 1 回目「浜の方へ向かえばいいという指示やヒントも無い」）: 危険の行の尾に寄り方の手がかり（HUD の 2 行目の手がかりと同じ言葉）。無い任務・&nobackdrop は鍵ごと省く
    ...(s.backdrop && s.anchors ? { hazardTailJa: isEn() ? ANCHOR_BRIEF_HINT_EN : ANCHOR_BRIEF_HINT_JA } : {}),
    // レーダー（v0.8.0 S4。us_04。spec-v0800 §4.9）: 月の行の尾（射程と、陸の反射のある海域なら「陸のそばは映らない」）。無い任務・?debug&noradar は鍵ごと省く
    ...(s.radar ? { radarJa: radarPhrase(s.radar.shipRangeM, s.radar.landClutterM > 0 && (s.shores !== undefined || s.mission.coast !== null)) } : {}),
    // 救助の任務（v0.8.5 S4。us_07。spec-v0850 §8.1）: 時の行（昼）・条件の「救助の時間 300 秒」・機銃の句（砲が 3 種なので「1挺」と言わない。魚雷は S ボートの下を抜ける）。他の任務は鍵ごと省く
    ...rescuePart(s, ptNameJa),
    visM: playerVisRangeM(s.vis),
    detectCruiseM: enemyDetectRangeM(s.baseDetectM, f.cruise, s.vis, false),
    detectSilentM: enemyDetectRangeM(s.baseDetectM, f.silent, s.vis, false),
    durationS: s.durationS,
    dawnJa: isEn() ? dawnConditionEn(s.dawnAir, s.night.mirrored) : dawnConditionJa(s.dawnAir, s.night.mirrored),
    fuelGal: s.fuelAllotmentGal,
    torpedoes: s.torpedoCapacity,
    gunsLabel: s.guns ? s.guns.label : '',
    enemyFromJa: isEn() ? enemyFromEn(s) : enemyFromJa(s),
    homeX: s.mission.returnPoint.x,
    homeY: s.mission.returnPoint.y,
    boundsW: s.mission.bounds.width,
    boundsH: s.mission.bounds.height,
  };
}

/** 空襲下の退避の差し替えの鍵（v0.6.11 S6。setup.evac の任務だけ。Briefing を作るときの 1 回だけ）。§2 の敵機の数は dawn_strike の count（?debug&nostrike でも危険の行は同じ文） */
function evacPart(s: WorldSetup): Partial<BriefingNumbers> {
  const ev = s.evac;
  if (!ev) return {};
  const planes = s.mission.dawnStrike ? s.mission.dawnStrike.count : 0;
  if (isEn()) {
    return {
      successTailJa: EVAC_SUCCESS_TAIL_EN,
      dayRowJa: evacDayRowEn(ev.params),
      enemyRowJa: evacEnemyRowEn(ev.raid),
      clockJa: evacClockEn(s.durationS),
      fuelNoteJa: EVAC_FUEL_NOTE_EN,
      weaponJa: EVAC_WEAPON_EN,
      ...(ev.raid.passesMax > 1 ? { repassJa: EVAC_REPASS_EN } : {}),
      hazardLabelsJa: { [EVAC_EVENT_ID]: EVAC_RAID_HAZARD_EN, [DAWN_STRIKE_EVENT_ID]: evacAfterRaidEn(planes) },
    };
  }
  return {
    successTailJa: EVAC_SUCCESS_TAIL_JA,
    dayRowJa: evacDayRowJa(ev.params),
    enemyRowJa: evacEnemyRowJa(ev.raid),
    clockJa: evacClockJa(s.durationS),
    fuelNoteJa: EVAC_FUEL_NOTE_JA,
    weaponJa: EVAC_WEAPON_JA,
    ...(ev.raid.passesMax > 1 ? { repassJa: EVAC_REPASS_JA } : {}),
    hazardLabelsJa: { [EVAC_EVENT_ID]: EVAC_RAID_HAZARD_JA, [DAWN_STRIKE_EVENT_ID]: evacAfterRaidHazardJa(planes) },
  };
}

/** 救助の任務の差し替えの鍵（v0.8.5 S4。setup.rescue の任務だけ。Briefing を作るときの 1 回だけ）。ptNameJa は PT の隊の名（記録の name_short_ja） */
function rescuePart(s: WorldSetup, ptNameJa: string): Partial<BriefingNumbers> {
  if (!s.rescue) return {};
  const f = s.vis.speedFactor;
  if (isEn()) {
    return {
      dayRowJa: sightEn(playerVisRangeM(s.vis), enemyDetectRangeM(s.baseDetectM, f.cruise, s.vis, false), enemyDetectRangeM(s.baseDetectM, f.silent, s.vis, false)),
      clockJa: rescueClockEn(s.durationS, dawnConditionEn(s.dawnAir, s.night.mirrored)),
      ...(s.guns ? { weaponJa: rescueWeaponEn(s.guns.label, ptNameJa) } : {}),
    };
  }
  return {
    dayRowJa: rescueDayRowJa(playerVisRangeM(s.vis), enemyDetectRangeM(s.baseDetectM, f.cruise, s.vis, false), enemyDetectRangeM(s.baseDetectM, f.silent, s.vis, false)),
    clockJa: rescueClockBriefingJa(s.durationS, dawnConditionJa(s.dawnAir, s.night.mirrored)),
    ...(s.guns ? { weaponJa: rescueWeaponBriefingJa(s.guns.label, ptNameJa) } : {}),
  };
}

/** Briefing を作るときの 1 回だけ（確保はここだけ） */
function secondaryPart(s: WorldSetup): { secondaryJa?: string } {
  const j = isEn() ? armsBriefingEn(s) : armsBriefingJa(s);
  return j ? { secondaryJa: j } : {};
}

/** 夜の哨戒機の任務の武器の句と空からの見え方（v0.11.0 S2 で切り出し。中身は同じ・英語の時は英語） */
function patrolPart(g: { quietKt: number; wakeDetectM: number; nearM: number }): Partial<BriefingNumbers> {
  if (isEn()) return { weaponJa: patrolWeaponEn(g.quietKt), airDetectJa: airDetectEn(g.wakeDetectM, g.nearM) };
  return { weaponJa: patrolWeaponBriefingJa(g.quietKt), airDetectJa: patrolAirDetectJa(g.wakeDetectM, g.nearM) };
}

/** 方角の語（英語の時は英語） */
function dirOf(ja: string): string {
  return isEn() ? dirEn(ja) : ja;
}

/** 味方の駆逐艦の句・停泊の括弧・レーダーの尾（英語の時は英語。v0.11.0 S2） */
function allyPhrase(labelJa: string, dirJa: string): string {
  return isEn() ? allyEn(labelJa, dirEn(dirJa)) : allyBriefingJa(labelJa, dirJa);
}
function anchoredPhrase(dirJa: string): string {
  return isEn() ? anchoredAtEn(dirEn(dirJa)) : `${dirJa}に停泊`;
}
function radarPhrase(rangeM: number, landClutter: boolean): string {
  return isEn() ? radarEn(rangeM, landClutter) : radarBriefingJa(rangeM, landClutter);
}

/** enemyFromJa の英語（v0.11.0 S2。同じ分かれ方。方角を英語に、並べ方は listEn） */
function enemyFromEn(s: WorldSetup): string {
  if (s.patrolAir) return dirEn(bearingJa(s.patrolAir.gate.fromBearingDeg));
  if (s.evac) return dirEn(bearingJa(s.evac.raid.fromBearingDeg));
  if (s.landing) return dirsEn([...new Set(s.landing.params.runDirJa)]); // 線の順・重なりは 1 つ（joinDirsJa と同じ）
  const e = s.enemyFrom;
  if (s.transit) {
    const col = bearingJa(s.transit.inbound.edge === 'west' ? 270 : 90);
    const cover = e ? compassJa(e.x, e.y, s.mission.bounds.width, s.mission.bounds.height) : col;
    return cover === col ? dirEn(col) : dirsEn([col, cover]);
  }
  if (!e) return '';
  if (s.ptBoats) return dirEn(bearingJa(bearingDeg(s.playerStart.x, s.playerStart.y, e.x, e.y)));
  return dirEn(compassJa(e.x, e.y, s.mission.bounds.width, s.mission.bounds.height));
}

/**
 * 敵の来る方角（8 方位）: 海域の中心から見た敵の出発点（v0.4.6）。米PT（v0.6.3 レビュー）は自艇の出発点から見た 1 隻目の PT の出発点、揚陸の任務（v0.6.9）は泊地から見た全隻の方角
 * （帰り道を東西に横切る線を哨戒するので、中心から見た「東から」は線のどちら寄りかでしかなく、出発点からは南にいた）
 */
function enemyFromJa(s: WorldSetup): string {
  if (s.patrolAir) return bearingJa(s.patrolAir.gate.fromBearingDeg); // 夜の哨戒機（v0.6.7）: 最初の捜索（レーダー）の来る方角
  if (s.evac) return bearingJa(s.evac.raid.fromBearingDeg); // 空襲下の退避（v0.6.11 S6。jp_03）: 港の空襲の来る方角（予告の行の「東から」と同じ）
  if (s.landing) return s.landing.params.fromDirsJa; // 揚陸の任務（v0.6.9。jp_04）: 泊地から見た今夜の PT の出発点（線の順。「北と東」「北・東・北東」。2 行目の平常の行と同じ）
  const e = s.enemyFrom;
  if (s.transit) {
    // 列の通過（v0.8.0 S4。us_04。spec §4.9「西と北西から」）: 列の来る縁の方角と、海域の中心から見た護衛の出発点の方角（同じなら 1 つ）
    const col = bearingJa(s.transit.inbound.edge === 'west' ? 270 : 90);
    const cover = e ? compassJa(e.x, e.y, s.mission.bounds.width, s.mission.bounds.height) : col;
    return cover === col ? col : `${col}と${cover}`;
  }
  if (!e) return '';
  if (s.ptBoats) return bearingJa(bearingDeg(s.playerStart.x, s.playerStart.y, e.x, e.y));
  return compassJa(e.x, e.y, s.mission.bounds.width, s.mission.bounds.height);
}
