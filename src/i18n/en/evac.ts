// 空襲下の退避（jp_03。v0.6.11）の英語（v0.11.0 S4b）: 隊と隠れ場所と島の名（data の label_ja の値ごと）・2 行目・予告・3 行目・帯・地図の札・任務の行・Result。
// 日本語は ui/evac-lines・ui/evac-announce・ui/evac-result・ui/evac-markers・ui/objective-specs のまま（使う所で isEn() ? 英語 : 日本語）。値の import は ./format・./hud・./objective だけ（R8）。
// 語: 壕 cave・陰 cover（Briefing と夜明けの空襲の行と同じ）・隊 Squad（殴り込みの隊と同じ）・隊長艇 leader・僚艇 wingman（jp_03 の隊の中の 2 隻）・空襲が去る the raid ends。
import { NBSP, SEP, count } from './format';
import { dirShortEn } from './hud';
import { OBJECTIVE_FAIL_EN, OBJECTIVE_TAG_EN } from './objective';

const m = (n: number): string => `${n}${NBSP}m`;

/** 隊の名（data の evac.groups[].label_ja） */
const GROUP_EN: Readonly<Record<string, string>> = { 第1隊: 'Squad 1', 第2隊: 'Squad 2', 第3隊: 'Squad 3', 第4隊: 'Squad 4', 第5隊: 'Squad 5', 第6隊: 'Squad 6' };
/** 短い隊の名（［切替］の丸の 2 段目＝「Squad 4」は 84 px で弦 76 px を超える・予告の行＝3 隊を並べても W 1280 で 16 px 以上。tests/i18n-jp-s4b） */
const GROUP_SHORT_EN: Readonly<Record<string, string>> = { 第1隊: 'Sq 1', 第2隊: 'Sq 2', 第3隊: 'Sq 3', 第4隊: 'Sq 4', 第5隊: 'Sq 5', 第6隊: 'Sq 6' };
/** 隠れ場所の名（data の evac.shelters[].label_ja）と短い名（840 px を超える行だけ。日本語の shortPlaceJa と同じ役） */
const SHELTER_EN: Readonly<Record<string, string>> = { 中の壕: 'Mid cave', 西の壕: 'West cave', 東の壕: 'East cave', '屋我地の陰（東）': 'Yagaji cover (E)' };
const SHELTER_SHORT_EN: Readonly<Record<string, string>> = { '屋我地の陰（東）': 'Cover (E)' };
/** 島の名（data の evac_raid.north_shore_label_ja） */
const ISLAND_EN: Readonly<Record<string, string>> = { 屋我地島: 'Yagaji Island' };
/** 表の鍵（tests が data と比べる） */
export const EVAC_EN_KEYS = { groups: Object.keys(GROUP_EN), shelters: Object.keys(SHELTER_EN), islands: Object.keys(ISLAND_EN) } as const;

/** 表に無い名は一般の語（日本語を出さない） */
export const evacGroupNameEn = (ja: string): string => GROUP_EN[ja] ?? 'Squad';
export const evacShelterNameEn = (ja: string): string => SHELTER_EN[ja] ?? 'Shelter';
export const evacShelterShortEn = (ja: string): string => SHELTER_SHORT_EN[ja] ?? evacShelterNameEn(ja);
export const evacIslandEn = (ja: string): string => ISLAND_EN[ja] ?? 'Island';
/** ［切替］の丸の字（次の隊の名。日本語の「切替\n第4隊」） */
export const evacSwitchLabelEn = (ja: string): string => `Switch\n${evacGroupShortEn(ja)}`;
/** 短い隊の名（［切替］の丸と、狙いを並べる予告の行） */
export const evacGroupShortEn = (ja: string): string => GROUP_SHORT_EN[ja] ?? 'Sq';
/** 方角（日本語の 8 方位）の短い字 */
export const evacFromEn = (ja: string): string => dirShortEn(ja);

/** 2 行目の句（ui/evac-lines の evacLine の英語） */
export const EVAC_LINE_EN = {
  fall: (held: boolean): string => (held ? 'Bomb away! Release, then turn!' : 'Bomb away! Turn!'),
  settleEarly: (n: number): string => `All boats hidden${SEP}Evacuation done before the raid ends (${n} left)`,
  settle: (n: number): string => `1st raid over${SEP}${n} boats left, final`,
  lost: (g: string, planes: number): string => `Planes lost ${g}! ${planes} turning back`,
  sinkAll: (total: number): string => `Leader sunk! All ${total} boats lost`,
  sinkNoSeat: (n: number): string => `Leader sunk! No transfer after the raid (${n} left)`,
  sinkGone: (g: string, n: number, targeted: boolean): string => `${g} wiped out (${n} left)${targeted ? `${SEP}Flight on ${g} leaves` : ''}`,
  sinkSeat: (n: number, targeted: boolean): string => `Leader sunk! Moved to a wingman (${n} left)${targeted ? `${SEP}Flight still chasing` : ''}`,
  sinkLeader: (g: string, n: number, targeted: boolean): string => `${g} leader sunk${SEP}Wingman leads (${n} left)${targeted ? `${SEP}Flight follows ${g}` : ''}`,
  sinkWing: (g: string, n: number): string => `${g} wingman sunk (${n} left)`,
  down: (g: string, left: number): string => (left > 0 ? `1 plane down (flight on ${g}: ${left} left)` : `1 plane down (flight on ${g} all down)`),
  outside: (g: string, chasers: number): string => `${g} to a cave or cover${chasers > 0 ? ` (${chasers} planes chasing)` : ''}`,
  outsideNear: (head: string, p: string, distM: number): string => `${head}${SEP}${p} ${m(distM)}`,
  taken: (gone: string, g: string, keep: boolean, held: boolean): string =>
    `${gone ? `${gone} wiped out${SEP}` : ''}Took over ${g}${keep ? `${SEP}Same course and speed` : ''}${SEP}${held ? 'Release, then push to steer' : 'Push to steer'}`,
  noEntry: (p: string): string => `${p} found${SEP}Leave the ring, then re-enter`,
  found: (p: string, g: string): string => `${p} found! Move ${g}`,
  full: (p: string, free: number, g: string, afloat: number): string => `${p} full (free ${free}${SEP}${g} has ${afloat})`,
  hauling: (p: string, n: string, pct: string, stop: boolean): string => `${p}: rail haul ${n}${pct}${SEP}Leader last${SEP}${stop ? 'Push to stop and lower' : 'Push to lower'}`,
  haulPct: (pct: number): string => ` (${pct}%)`,
  entering: (g: string, p: string): string => `${g} entering ${p}${SEP}Stop till wingmen close up`,
  hidden: (g: string, p: string): string => `${g} hidden in ${p}${SEP}[Switch] to the next squad`,
  fire: (g: string): string => `${g} leader on fire${SEP}Switch over and douse`,
  gun: (n: number): string => `Wingmen fire too (${n} boats on AA)`,
  coverHold: (wave: number): string => `Cover can be spotted on warnings${SEP}Done after the wave ${wave} warning`,
  wait: (g: string, p: string, held: boolean): string => `${g} waiting in ${p}${SEP}${held ? 'Release, then push to leave' : 'Push to leave'}`,
  noShelter: 'No shelter left · Switch to check other squads',
  normal: (g: string, p: string, free: number, distM: number): string => `Steering ${g}${SEP}Nearest ${p} free ${free}${SEP}${m(distM)}`,
} as const;

/** 予告の行（ui/evac-announce の英語）: 「Wave 4: 4 planes ×3 from E · Target Sq 1 (you), Sq 4」（隊は短い名＝3 隊と尾 2 つでも W 1280 で 16 px 以上） */
export const EVAC_ANNOUNCE_EN = {
  planesWave: (planes: number, flights: number): string => `${planes} planes ×${flights}`,
  planesOne: (planes: number): string => `${count(planes, 'plane')}`,
  planesSame: (planes: number, n: number): string => `${planes} planes ×${n}`,
  planesRange: (lo: number, hi: number, n: number): string => `${lo}-${hi} planes ×${n}`,
  head: (wave: number, planes: string, repass: boolean): string => `Wave ${wave}: ${planes}${repass ? ' back' : ''}`,
  from: (dir: string): string => ` from ${dir}`,
  you: ' (you)',
  aim: (list: string): string => `${SEP}Target ${list}`,
  none: `${SEP}No target`,
  lost: (list: string): string => `${SEP}${list} unseen`,
  hidden: (g: string): string => `${SEP}${g} hidden`,
  noTarget: (n: number): string => `${SEP}${count(n, 'flight')} no target`,
  join: ', ',
  /** 予告の中央の帯 */
  bannerRepass: (wave: number): string => `Wave ${wave} — Flight is back`,
  bannerWave: (wave: number, planes: number, flights: number): string => `Wave ${wave} — Raid ${planes} planes ×${flights}`,
} as const;

/** 3 行目（20 px ≤ 596 px）: 「Squad 3 HP 60/60/— · next 0:18」 */
export const EVAC_STATUS_EN = {
  sunk: '—',
  join: '/',
  settled: 'final',
  noWave: 'no waves',
  next: (mss: string): string => `next ${mss}`,
  line: (g: string, hp: string, next: string): string => `${g} HP ${hp}${SEP}${next}`,
} as const;

/** 決着（240 秒）の中央の帯 */
export const EVAC_BANNER_EN = {
  earlyHead: 'All boats hidden · Evacuation done early',
  head: '1st raid over',
  final: (s: number, t: number, q: number): string => `${s}/${t} left, final (${q}+ to win)`,
  open: (s: number, t: number, q: number): string => `${s}/${t} left (${q}+ to win${SEP}−1 if your leader sinks)`,
  strike: (strike: string): string => `${strike}${SEP}To a cave or cover`,
} as const;

/** 地図の札（ui/evac-markers）: 隠れ場所の空き・レールで上げている艇 */
export const EVAC_MARKER_EN = {
  shelter: (p: string, free: number, slots: number): string => `${p} free ${free}/${slots}`,
  haul: (n: number, pct: number): string => `Boat ${n} ${pct}%`,
} as const;

/** 4 行目の任務の行: 「[Mission] Afloat 18/18 (6 to win) · Hidden 15」（Left は向きとも読めるので Afloat） */
export const OBJECTIVE_EVAC_EN = (s: number, t: number, q: number, hidden: number, fail: boolean, settled: boolean): string =>
  `${OBJECTIVE_TAG_EN}Afloat ${s}/${t} (${q} to win)${SEP}Hidden ${hidden}${fail ? `${SEP}${OBJECTIVE_FAIL_EN}` : settled ? `${SEP}Raid over` : ''}`;

/** Result の本文の頭の 4 行・時の 2 行・得点の項（ui/evac-result の英語） */
export const EVAC_RESULT_EN = {
  head: (s: number, t: number, h: number, tail: string): string => `Afloat ${s}/${t} (historical ${h})${SEP}${tail}`,
  hid: (q: number): string => `Hid with ${q}+ left`,
  short: (q: number): string => `Failed (${q}+ to win)`,
  unhidden: 'Failed (your squad ended unhidden)',
  places: (cave: number, cover: number, out: number, sunk: number, byGroup: string): string => `Cave ${cave}${SEP}Cover ${cover}${SEP}Out ${out} / Sunk ${sunk}${SEP}By squad ${byGroup}`,
  byGroupJoin: ',',
  flights: (lost: number, aimed: number, again: number, downed: number, chase: number): string =>
    `Shook off ${lost}/${aimed} attacks (incl. ${again} returns)${SEP}Shot down ${downed}${chase > 0 ? ` (${chase} in pursuit)` : ''}`,
  record: (came: number, bombs: number, hits: number, sw: number, promo: number): string =>
    `Bomb runs ${came}${SEP}Bombs ${bombs}${SEP}Boat hits ${hits}${SEP}Switches ${sw}${SEP}Leader changes ${promo}`,
  allSunk: (total: number, leftS: number): string => `All ${total} boats sunk before the raid ended (${leftS}${NBSP}s left)`,
  sinking: 'Raid end: your leader was sinking',
  sure: (n: number): string => `${SEP}${n} left, final`,
  early: (mss: string, p: string, g: string, sure: string): string => `All boats hidden${SEP}Done before the raid ended (${mss} left)${SEP}In ${p} (${g})${sure}`,
  hidden: (p: string, g: string, sure: string): string => `Raid end: in ${p} (${g})${sure}`,
  hauling: (p: string, g: string, sure: string): string => `Raid end: hauling up at ${p} (${g})${sure}`,
  entering: (p: string, g: string, sure: string): string => `Raid end: entering ${p} (${g})${sure}`,
  outside: (g: string, sure: string, after: string, less: number, s: number): string => `Raid end: outside (${g})${sure}${SEP}${after}${less > 0 ? ` (leader −${less}: ${s})` : ''}`,
  hidLater: 'hid later',
  adrift: 'adrift out of fuel before hiding',
  sunk: 'sunk before hiding',
  strike: (waves: number, bombs: number, hits: number, dodge: string): string => `Pursuit: ${count(waves, 'wave')}${SEP}${count(bombs, 'bomb')}${SEP}${count(hits, 'hit')}${dodge}`,
  dodge: (list: string): string => `${SEP}turns ${list}${NBSP}s`,
  score: (obj: number, del: number, n: number, per: number): string => `Objective ${obj}${SEP}Boats left ${del} (${n} × ${per})`,
} as const;
