// Briefing の英語の部品（v0.11.0 S2）。日本語の句（core/briefing・core/dawn-air・core/evac-briefing・core/progress・ui/arms-lines・ui/rescue-texts・ui/anchor-texts）は 1 字も変えず、
// 英語の時だけ systems/briefing-numbers と core/briefing-en がここの句を使う（BriefingNumbers の *Ja の鍵には英語の時は英語が入る）。
// data の名（敵・危険・砲・味方・見越し点の段）は id か data の日本語の値をキーに英語を引く（無ければ日本語のまま＝英語の画面の台本が漢字・かなで落とす）。
// 句の中の数と単位（m・s・gal・kt・本数・回）の間は NBSP（Phaser の折り返しは ASCII の空白だけで切る＝「4000⏎m」「4⏎torpedoes」と割れない）。値の import は ./format だけ（R8）。
import { NBSP, SEP, count, listEn, plural } from './format';

/** 8 方位と中央（core/briefing の compassJa・bearingJa・core/dawn-withdraw の retireDirJa の語をキーに） */
const DIR_EN: Readonly<Record<string, string>> = {
  北: 'north',
  北東: 'northeast',
  東: 'east',
  南東: 'southeast',
  南: 'south',
  南西: 'southwest',
  西: 'west',
  北西: 'northwest',
  中央: 'center',
};

/** 方角の語（日本語の 8 方位か中央）を英語に。知らない語はそのまま */
export function dirEn(ja: string): string {
  return DIR_EN[ja] ?? ja;
}

/** 方角を並べる（'west and northwest'・'north, east and northeast'） */
export function dirsEn(ja: readonly string[]): string {
  return listEn(ja.map(dirEn));
}

/** 敵の名（Briefing の敵の行。enemies.json の id ごと＝日本語の name_ja の注記を落とした形の英語） */
export const ENEMIES_EN: Readonly<Record<string, string>> = {
  ijn_destroyer: 'Destroyer',
  us_destroyer: 'US destroyer',
  ijn_light_cruiser: 'Light cruiser',
  ijn_transport: 'Transport',
  ijn_destroyer_mutsuki: 'Destroyer',
  ijn_destroyer_mutsuki_enemy: 'Destroyer',
  ijn_subchaser: 'Subchaser',
  ijn_battleship_fuso: 'Battleship',
  ijn_cruiser_mogami: 'Heavy cruiser',
  daihatsu_barge: 'Daihatsu barge',
  ijn_seaplane_jake: 'Recon floatplane',
  ijn_f1m2_pete: 'Observation floatplane',
  ijn_a6m2n_rufe: 'Floatplane fighter',
  us_carrier_aircraft: 'US carrier aircraft',
  us_henderson_aircraft: 'US land-based aircraft',
  us_patrol_bomber: 'US flying boat',
  us_tacloban_aircraft: 'US land-based aircraft',
  us_pt_enemy: 'US PT boat',
  de_sboat_enemy: 'German S-boat',
  ijn_battleship_kongo: 'Battleship',
  ijn_battleship_yamato: 'Battleship',
  ijn_cruiser_myoko: 'Heavy cruiser',
  ijn_cruiser_nagara: 'Light cruiser',
  ijn_seaplane_tender_nisshin: 'Seaplane tender',
};

/** 危険の名（risk_events.json の id ごと。日本語の label_ja の注記を落とした形の英語） */
export const RISKS_EN: Readonly<Record<string, string>> = {
  grounding: 'Grounding',
  enemy_ship_gunfire_or_ram: 'Enemy gunfire and ramming',
  enemy_aircraft: 'Enemy aircraft',
  friendly_fire: 'Friendly fire',
  harbor_fire_explosion: 'Harbor fire and explosion',
  shore_battery: 'Shore batteries',
  mine: 'Mines',
  collision_accident: 'Collision',
  storm: 'Storm',
  scuttled_to_avoid_capture: 'Scuttling to avoid capture',
  lost_in_transit: 'Lost in transit',
  unknown: 'Unknown',
  engine_failure: 'Engine trouble from sustained full speed',
  dawn_air_strike: 'Dawn air raid',
  patrol_air: 'Night patrol aircraft',
  unten_air_raid: 'Harbor air raid',
  radio_failure: 'Radio failure',
};

/** 艇の砲の名（boats.json の gun_battery.label_ja の値ごと） */
const GUN_LABEL_EN: Readonly<Record<string, string>> = {
  '40mm・37mm・20mm・12.7mm': '40mm/37mm/20mm/12.7mm',
  '12.7mm連装×2': '2 twin 12.7mm',
  '40mm・20mm・12.7mm': '40mm/20mm/12.7mm',
  '25mm機銃': '25mm gun',
  '13mm機銃': '13mm gun',
};

/** 砲の名を英語に（表に無ければ中黒で分けた 1 つずつを表で英語に〔無ければ「機銃」を gun・「連装」を twin〕して / でつなぐ＝ストアの重い砲を足した名〔config/custom-loadout〕も英語の字だけ。v0.11.0 S7） */
export function gunLabelEn(ja: string): string {
  return GUN_LABEL_EN[ja] ?? ja.split(/\u30fb/).map((p) => GUN_LABEL_EN[p] ?? p.replace(/\u6a5f\u9283/g, ' gun').replace(/\u9023\u88c5/g, ' twin')).join('/');
}

/** 味方の駆逐艦の呼び名（missions_seed の ally の label_ja の値ごと） */
const ALLY_EN: Readonly<Record<string, string>> = { 卯月: 'Uzuki' };

/** PT の隊の名（Briefing の機銃の句。enemies.json の id ごと。無い id は米PT） */
const PT_NAMES_EN: Readonly<Record<string, string>> = { de_sboat_enemy: 'S-boats' };
export const PT_NAME_DEFAULT_EN = 'PT boats';

/** PT の隊の名（英語。複数形） */
export function ptNameEn(enemyId: string): string {
  return PT_NAMES_EN[enemyId] ?? PT_NAME_DEFAULT_EN;
}

/** 見越し点の段の名（hit_rate_model.json の aim_assist.levels の id ごと） */
export const AIM_LEVELS_EN: Readonly<Record<string, string>> = {
  none: 'None',
  lead_marker: 'Lead marker',
  lead_marker_time: 'Lead marker + time',
};

/** Briefing の行のラベル */
export const BRIEF_LABELS_EN = {
  objective: 'Goal',
  success: 'Success',
  moon: 'Moon',
  time: 'Time',
  enemy: 'Enemy',
  hazards: 'Hazards',
  terms: 'Terms',
  note: 'History',
} as const;

/** 月の行の頭（core/visibility の MoonPhase） */
export function moonEn(m: string): string {
  return m === 'dark' ? 'New moon' : m === 'half' ? 'Half moon' : m === 'day' ? 'Day' : 'Full moon';
}

/** 見える距離と見つかる距離（月の行・救助の時の行） */
export function sightEn(visM: number, cruiseM: number, silentM: number): string {
  return `Sight ${Math.round(visM)}${NBSP}m${SEP}Spotted at ${Math.round(cruiseM)}${NBSP}m cruising / ${Math.round(silentM)}${NBSP}m quiet`;
}

/** 夜の哨戒機の任務（jp_02）の空からの見え方 */
export function airDetectEn(wakeM: number, nearM: number): string {
  return `From the air: wake ${Math.round(wakeM)}${NBSP}m / moving hull ${Math.round(nearM)}${NBSP}m / stopped: unseen`;
}

/** レーダーの尾（us_04〜06） */
export function radarEn(shipRangeM: number, landClutter: boolean): string {
  return `Radar${NBSP}${Math.round(shipRangeM)}${NBSP}m${landClutter ? ' (blind near land)' : ''}`;
}

/** 成功の行の尾（帰投地点の方角。dir は英語の方角） */
export function homeTailEn(dir: string): string {
  return ` (home: blue ring, ${dir})`;
}

/** 敵の行の括弧（来る方角・停泊の方角。英語の方角の句） */
export const enemyFromEn = (dirs: string): string => ` (from the ${dirs})`;
export const anchoredAtEn = (dir: string): string => `anchored to the ${dir}`;

/** 今夜いない危険（英語の名） */
export function absentEn(labels: readonly string[]): string {
  return labels.length === 0 ? '' : ` (none tonight: ${labels.join(', ')})`;
}

/** 条件の時計と夜明けの句（core/dawn-air の dawnConditionEn が括弧の中身を作る） */
export const dawnClockEn = (durationS: number, tail: string): string => `Dawn in ${Math.round(durationS)}${NBSP}s${tail}`;
export const DAWN_SKY_ENEMY_EN = 'then air raids';
export const DAWN_SKY_OWN_EN = 'daytime sky is friendly';
export const DAWN_SKY_MOSTLY_EN = 'daytime sky mostly friendly';
export const dawnRetireEn = (dir: string): string => `enemy withdraws ${dir}`;
export const DAWN_HIDE_EN = 'barges hide ashore';
/** 括弧で包む（空と艦の句。どちらも無ければ ''） */
export function dawnTailEn(sky: string, ships: string): string {
  return sky && ships ? ` (${sky}; ${ships})` : sky || ships ? ` (${sky}${ships})` : '';
}

export const fuelEn = (gal: string): string => `Fuel ${gal}${NBSP}gal`;
export const torpedoesEn = (n: number): string => `${n}${NBSP}${plural(n, 'torpedo', 'torpedoes')}`;
export const gunsEn = (labelJa: string): string => `Guns${NBSP}${gunLabelEn(labelJa)}`;

/** もう一つの兵装の一言（ui/arms-lines の ARMS_BRIEFING_*_JA の英語） */
export const ARMS_SHIP_EN = 'Gun has no effect on ships';
export const ARMS_BARGE_EN = 'Torpedoes pass under barges';
export const ARMS_TRANSPORT_EN = 'Gun can sink transports';

/** 米PT の任務の武器の句 */
export const ptGunEn = (labelJa: string): string => `One ${gunLabelEn(labelJa)} (firing reveals you; torpedoes pass under PTs)`;
export const NO_WEAPON_EN = 'Torpedoes pass under PT boats (do not fire)';
export const patrolWeaponEn = (quietKt: number): string => `Gun rarely hits aircraft (stop and hide; turn at the drop)${SEP}Wake above ${Math.round(quietKt)}${NBSP}kt`;

/** 停泊して揚陸する輸送船の任務（jp_04） */
export const landingEn = (unloadS: number, hits: number): string =>
  `You can wait in the home ring${SEP}Unloading ${Math.round(unloadS)}${NBSP}s (sinks after ${hits}${NBSP}${plural(hits, 'hit')}; fight away from it; PT torpedoes pass under you too)`;
export const allyEn = (labelJa: string, dir: string): string => `Friendly ${ALLY_EN[labelJa] ?? labelJa} (${dir} of the transport) lights up and shoots moving PTs`;

/** 岸の陰の手がかり（ui/anchor-texts の ANCHOR_BRIEF_HINT_JA の英語） */
export const ANCHOR_BRIEF_HINT_EN = 'approach from the shore shadow south of the anchored ships';

/** 見越し点の段の状態（core/progress の aimAssistStatusJa の英語。名は AIM_LEVELS_EN） */
export const aimHistoricalEn = (name: string): string => `Historical mode: no ${name.toLowerCase()}`;
export const aimUnlockEn = (name: string, left: number, done: number): string => `${name}: unlocks after ${count(left, 'more mission')} (${done}${NBSP}done)`;
export const aimOffEn = (name: string): string => `${name} off (switch it on the mission list)`;
export const aimOnEn = (name: string, next: string, left: number): string => `${name} available${next ? ` (${next.toLowerCase()} in ${count(left, 'more mission')})` : ''}`;

/** 空襲下の退避（jp_03。core/evac-briefing の英語） */
export const EVAC_SUCCESS_TAIL_EN = ' (raid ends: active squad in a cave or cover)';
export const EVAC_FUEL_NOTE_EN = ' (not used during the raid)';
export const EVAC_WEAPON_EN = 'Wingmen fire too (guns rarely hit aircraft)';
export const EVAC_REPASS_EN = 'A formation comes back if there is time before the next wave';
export const EVAC_RAID_HAZARD_EN = 'Harbor raid (warned; flights hit separate squads)';
export const evacAfterRaidEn = (planes: number): string => `Post-raid pursuit (${count(planes, 'aircraft', 'aircraft')})`;
export const evacClockEn = (durationS: number): string => `Raid ends in ${Math.round(durationS)}${NBSP}s`;
export function evacDayRowEn(caves: number, covers: number): string {
  return covers > 0
    ? `Only ${count(caves, 'cave')} and ${count(covers, 'cover', 'covers')} hide you${SEP}cover can be spotted`
    : `Only ${count(caves, 'cave')} hide you`;
}
/** 波と編隊（'4 waves (2-plane flights ×3 at once → 3-plane ×3 → 3-plane ×3 → 4-plane ×3)'。日本語と同じく機の数が先・× は同時の編隊の数） */
export function evacEnemyRowEn(planes: readonly number[], flights: number): string {
  let rest = '';
  for (let i = 1; i < planes.length; i++) rest += ` → ${planes[i]}-plane ×${flights}`;
  return `${count(planes.length, 'wave')} (${planes[0] ?? 0}-plane ${plural(flights, 'flight')} ×${flights} at once${rest})`;
}

/** 救助の任務（us_07。ui/rescue-texts の英語） */
export const rescueClockEn = (durationS: number, tail: string): string => `Rescue time ${Math.round(durationS)}${NBSP}s${tail}`;
export const rescueWeaponEn = (labelJa: string, ptName: string): string => `Guns ${gunLabelEn(labelJa)} (firing reveals you; torpedoes pass under ${ptName})`;

/** Briefing の金の杯の語（ハード × 史実 × 装備デフォルトで達成。ハードの違いの無い任務は史実 × デフォルト） */
export const BRIEF_TROPHY_EN = { hard: 'Hard · Hist. · Default', plain: 'Hist. · Default' } as const;

/** Briefing の副題（日付 · 場所 · 難易度 · 史実モード）とボタン */
export const BRIEF_EN = {
  hard: `${SEP}Hard`,
  hardSame: `${SEP}Hard (same as Normal)`,
  historical: `${SEP}Historical mode`,
  sortie: 'Sortie',
  sortieWait: 'Choose one first',
  back: '← Missions',
  /** 敵・危険が無い時 */
  none: 'None',
} as const;

/** 出撃準備の海図の語（v0.13.5。帰投の輪の語は HUD の印 MARKER_EN.home と同じ・上陸地点は i18n/en/pt の CONVOY_LABEL_EN。陸と艦の名は data の名ごとの表） */
export const CHART_EN = { start: 'Start', home: 'Home', north: 'N', lane: 'Swept channel', cover: 'Cover' } as const;

/** 見える距離だけ（夜の哨戒機の任務の月の行の頭。空からの見え方が続く） */
export const sightOnlyEn = (visM: number): string => `Sight ${Math.round(visM)}${NBSP}m`;

/** 出撃前の港内空襲の 2 択（core/sortie の英語。今の遊べる任務には出ない＝危険に harbor_fire_explosion を持つ任務が無い） */
export const RAID_EN = {
  alert: 'Before sortie: air-raid alarm! Fire has reached a boat being refueled. What now?',
  calm: 'Before sortie: all clear (no air raid tonight)',
  disperseTitle: 'Disperse and take cover',
  stayTitle: 'Stay, refuel, fight the fire',
  disperseDetail: (pct: number): string => `Fuel ${pct}%${SEP}no hits`,
  stayDetail: (pct: number, hp: number, fire: boolean): string => `Fuel 100%${SEP}${pct}% chance of HP −${hp}${fire ? ' and fire' : ''}`,
  dispersed: (pct: number): string => `Dispersed. Sortie with ${pct}% fuel`,
  stayNoHit: 'No hits. Sortie with 100% fuel',
  stayHitFire: (hp: number): string => `Near miss! HP −${hp}, sortie still burning — hold "Extinguish" right away`,
  stayHit: (hp: number): string => `Near miss! Sortie with HP −${hp}`,
} as const;
