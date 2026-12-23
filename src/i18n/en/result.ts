// 結果の画面（Result）の英語（v0.11.0 S3b）。日本語は ui/result-heading・ui/result-lines（v0.11.0 S3b で scenes/result-scene から移した文）・ui/result-body・
// ui/dawn-lines・ui/hud-lines・ui/arms-lines・ui/torpedo-defense-lines・config/result-text-config・config/achieved-config・config/menu-config・
// core/kpi-record・systems/kpi-storage・core/sortie・ui/store-texts・config/trophy-config。組み立ては ui/result-lines-en・ui/result-body-en・ui/dawn-lines-en
// （日本語の行と同じ分かれ・同じ大きさと色）。任務の固有の行（僚艇・大発・レーダー・海峡・報告・止まった艦・救助・日本の任務）は S4・S5 まで日本語の関数のまま。
// 数と単位の間は NBSP。値の import は ./format だけ（R8）。
import type { MissionEndReason } from '../../core/mission-flow';
import { NBSP, SEP, count, listEn } from './format';

/** 秒（'12 s'・'3.4 s'。数の書き方は呼ぶ側） */
const sec = (x: number | string): string => `${x}${NBSP}s`;

// ---------- 見出し（44 px） ----------

/** 頭の語（任務達成／任務未達。v0.9.0 IP2 の色は日本語と同じ＝達成は青・未達は警告の色） */
export const RESULT_HEAD_EN = { achieved: 'Mission complete', notAchieved: 'Mission incomplete' } as const;

/** 終わりの理由（ui/result-heading の REASON_LABEL） */
export const REASON_EN: Readonly<Record<MissionEndReason, string>> = {
  returned: 'Returned home',
  cleared: 'Enemy fleet gone (friendly skies · no return needed)',
  adrift: 'Adrift, out of fuel',
  grounded: 'Aground on a shoal',
  rammed: 'Rammed by a destroyer',
  destroyed: 'Sunk by gunfire',
  friendly_fire: 'Sunk by friendly aircraft',
  storm: 'Sunk by heavy seas (hull broken)',
  bombed: 'Sunk by enemy bombs',
  air_strike: 'Sunk in the dawn air raid',
  barge_fire: 'Sunk by barge machine guns',
  shore_battery: 'Sunk by a shore battery',
  pt_fire: 'Sunk by PT gunfire',
  mine: 'Sunk by a mine',
};

/** 空襲下の退避（jp_03）の言い換え（ui/result-heading の EVAC_REASON_LABEL。昼の任務に「夜明け」と言わない） */
export const EVAC_REASON_EN: Readonly<Partial<Record<MissionEndReason, string>>> = {
  returned: 'Took cover',
  air_strike: 'Sunk in the air raid',
  destroyed: 'Sunk by fire',
};

/** 止まった艦の任務（us_06）の言い換え（ui/anchor-result の ANCHOR_REASON_LABEL） */
export const ANCHOR_REASON_EN: Readonly<Partial<Record<MissionEndReason, string>>> = { rammed: 'Collided with an enemy ship' };

/** 見出しの尾（夜明け・空襲の後の秒・ハード・史実・カスタム） */
export const HEAD_TAIL_EN = {
  dawn: (s: number): string => ` (dawn +${sec(s)})`,
  raid: (s: number): string => ` (raid +${sec(s)})`,
  hard: ' (Hard)',
  historical: ' (Hist.)',
  custom: ' (Custom)',
} as const;

/** 救助の任務（us_07）の見出しの言い換え（ui/rescue-result の rescueReasonJa）と尾（「（救助の後 N 秒）」） */
export const RESCUE_HEAD_EN = {
  success: 'Rescue complete',
  short: (delivered: number, objective: number): string => `Returned (${delivered} delivered${SEP}short of ${objective})`,
  strafed: (name: string): string => `Strafed and sunk by ${name}`,
  tail: (s: number): string => ` (rescue +${sec(s)})`,
} as const;

/** 未達の見出しの下の 1 行の頭（後ろは Briefing の「Success」の文） */
export const RESULT_CONDITION_EN = 'Required: ';

// ---------- 得点（44 px と 20 px） ----------

export const scoreEn = (total: number): string => `Score ${total}`;
/** ストアの点（ui/store-texts の storeResultPartJa。formatted は 3 桁ごとの , を付けた文） */
export function storePartEn(credited: string, granted: string | null, total: string, saved: boolean): string {
  return `${SEP}Store +${credited}${granted === null ? '' : `${SEP}opening bonus +${granted}`} (total ${total} pts${saved ? '' : ', not saved'})`;
}

/** 得点の行の語（帰投・達成・命中など） */
export const POINTS_EN = {
  return: 'Home',
  cover: 'Cover',
  /** 空襲下の退避（jp_03）の状況の行の頭（得点の項は Cover） */
  coverStatus: 'Took cover',
  objective: 'Objective',
  report: 'Report',
  sunk: 'Sunk',
  hits: 'Hits',
  kills: 'Kills',
  transport: 'Transport',
  rescued: 'Rescued',
  landed: 'Landed',
  unloaded: 'Unloading',
  evasion: 'Evasion',
  fuel: 'Fuel',
  crew: 'Crew',
} as const;
/** 夜明け・空襲・救助の後の帰投点の倍率 */
export const afterFactorEn = (kind: 'dawn' | 'raid' | 'rescue', factor: number): string => ` (after ${kind} ×${factor})`;
export const EVADE_AFTER_DAWN_EN = ' (after dawn)';

/** ご褒美（v0.9.0 IP3） */
export const rewardEn = (names: readonly string[]): string => `Reward received: ${listEn(names)}`;

// ---------- 状況の行（20 px） ----------

/** 帰投: あり／なし／不要 */
export const RETURN_EN = { yes: 'yes', no: 'no', notNeeded: 'not needed' } as const;
export const SHIPS_EN = {
  destroyer: 'Destroyer',
  destroyers: 'Destroyers',
  fleet: 'Fleet',
  transport: 'Transport',
  sunk: 'sunk',
  withdrew: 'withdrew',
  afloat: 'afloat',
} as const;
export const shipsSunkOfEn = (label: string, sunk: number, total: number): string => `${label}: ${sunk}/${total} sunk`;
export const HEAD_EN = {
  bargesMet: 'Barges: quota met',
  bargesMissed: 'Barges: quota missed',
  vipDelivered: 'VIP: delivered',
  vipLost: 'VIP: lost',
  vipShort: 'VIP: not delivered',
} as const;
export function statusLineEn(head: string, home: string, ret: string, hp: number, hpMax: number, crewAlive: number, crewTotal: number, fuelPct: number, firstLaunchPct: number, elapsedS: number): string {
  const first = Number.isNaN(firstLaunchPct) ? '' : ` (${firstLaunchPct}% at first launch)`;
  return `${head === '' ? '' : `${head}   `}${home}: ${ret}   HP ${hp}/${hpMax}   Crew ${crewAlive}/${crewTotal}   Fuel ${fuelPct}%${first}   ${sec(elapsedS)}`;
}

// ---------- 味方機・暴風・乗員・帰投地点（20 px） ----------

export const FRIENDLY_RESULT_EN = {
  none: 'Friendly plane: never came',
  id: (reactS: string, periodS: number): string => `ID ${sec(reactS)} (window ${sec(periodS)})`,
  strafedThenId: (n: number, id: string): string => `Friendly plane: friendly fire ${n}× → ${id}`,
  idOnly: (id: string): string => `Friendly plane: ${id}`,
  gaveUp: (n: number): string => `Friendly plane: friendly fire ${n}× (no ID)`,
  ended: (n: number): string => `Friendly plane: ended mid-ID (friendly fire ${n}×)`,
} as const;

export const STORM_RESULT_EN = {
  none: 'Storm: never entered',
  inside: (insideS: string, safeKt: number, overS: string, meanKt: number, slams: number, damage: number): string =>
    `Storm: inside ${sec(insideS)} (over ${safeKt}${NBSP}kt for ${sec(overS)})${SEP}mean ${meanKt}${NBSP}kt${SEP}${count(slams, 'slam')}${slams > 0 ? ` (HP −${damage})` : ''}`,
} as const;

export function crewResultEn(lost: number, turnPct: number, accelPct: number, douseS: string, halfFactor: number | null): string {
  const perf = turnPct === accelPct ? `turn & accel −${turnPct}%` : `turn −${turnPct}%${SEP}accel −${accelPct}%`;
  const half = halfFactor === null ? '' : `${SEP}home pts ×${halfFactor} (half crew or fewer)`;
  return `Crew ${count(lost, 'casualty', 'casualties')}: ${perf}${SEP}douse ${sec(douseS)}${half}`;
}

export const RING_EN = {
  short: (m: number): string => `${m}${NBSP}m short of the home point`,
  sankInside: 'Sank inside the home ring (awaiting torpedoes)',
} as const;

// ---------- 敵の水上機（20 px。ui/hud-lines の seaplaneResultLine） ----------

export const PLANE_RESULT_EN = {
  none: 'Plane: never came',
  /** 見失わせた回数（減速までの秒。NaN は帯に隠れた＝もう静か）。「lost it」は「こちらが見失った」と読めるので evaded（v0.11.0 S3b の見直し） */
  lost: (n: number, slowS: string | null): string => `evaded ${n}× (${slowS === null ? 'already quiet' : `${sec(slowS)} to slow`})`,
  notLost: 'evaded 0×',
  head: (lost: string): string => `Plane: ${lost === '' ? '' : `${lost} → `}`,
  downed: (bombs: number, hits: number): string => `shot down (${count(bombs, 'bomb')}, ${count(hits, 'hit')})`,
  attacks: (n: number, partial: boolean): string => `${count(n, 'attack')}${partial ? ' +1 partial' : ''}${SEP}`,
  bombed: (flareS: string, shells: number, bombs: number, hits: number, dodge: string): string =>
    `flare ${sec(flareS)}${SEP}${count(shells, 'shell')}${SEP}${count(bombs, 'bomb')}, ${count(hits, 'hit')}${SEP}turns ${dodge}${NBSP}s`,
  ended: (bombs: number, hits: number): string => `ended mid-attack (${count(bombs, 'bomb')}, ${count(hits, 'hit')})`,
  approaches: (n: number, lost: string): string => `Plane: ${count(n, 'approach', 'approaches')}${SEP}${lost}`,
} as const;

// ---------- 夜明け（20 px。ui/dawn-lines の dawnResultLine） ----------

export const DAWN_RESULT_EN = {
  before: (cleared: boolean, leftS: number): string => `${cleared ? 'Enemy fleet gone' : 'Back home'} ${sec(leftS)} before dawn`,
  after: (s: number): string => `Dawn +${sec(s)}`,
  noPlanes: (label: string): string => `${label} (no enemy planes)`,
  raid: (waves: number): string => `Raid: ${count(waves, 'wave')}`,
  bombsVip: (bombs: number, own: number, escort: number): string => `${count(bombs, 'bomb')} (you ${own}, VIP boat ${escort})`,
  hitsVip: (own: number, escort: number): string => `hits: you ${own}, VIP boat ${escort}`,
  bombs: (bombs: number): string => count(bombs, 'bomb'),
  hits: (hits: number): string => count(hits, 'hit'),
  dodge: (list: string): string => `turns ${list}${NBSP}s`,
  shipsWithdrew: (dir: string, ships: number, transport: boolean): string => `${count(ships, 'destroyer')}${transport ? ' + transport' : ''} withdrew ${dir}`,
  transportWithdrew: (dir: string): string => `transport withdrew ${dir}`,
  bargesHid: (n: number): string => `${count(n, 'barge')} hid ashore`,
} as const;

// ---------- 出撃前の空襲（20 px。core/sortie の raidResultLine） ----------

export const RAID_RESULT_EN = {
  none: 'Before sortie: no air raid',
  head: 'Before sortie: harbor raid → ',
  dispersed: (title: string, pct: number): string => `${title} (sortied with ${pct}% fuel)`,
  stayNoHit: (title: string): string => `${title} (no hits)`,
  stayHit: (title: string, hp: number): string => `${title} → near miss HP −${hp}`,
  fire: (s: string | null): string => (s === null ? ', fire' : `, fire ${sec(s)}`),
} as const;

// ---------- 本文の魚雷の枝（24 px と 20 px。ui/result-body） ----------

export function torpedoTotalsEn(hits: number, fired: number, duds: number, misses: number, unfired: number): string {
  return `Hits ${hits} / Fired ${fired} (${count(duds, 'dud')}, ${count(misses, 'miss', 'misses')}${unfired > 0 ? `, ${unfired} not fired` : ''})`;
}
export const NO_LAUNCH_EN = 'No torpedoes fired';
export const bandRowEn = (band: string, hits: number, shots: number, duds: number, kpi: string | null): string =>
  `${band}: ${hits} / ${shots}${duds > 0 ? ` (${count(duds, 'dud')})` : ''}${kpi === null ? '' : `   ${kpi}`}`;
/** 史実モードで敵の銃撃に壊された魚雷（ui/torpedo-defense-lines） */
export const torpedoDefenseResultEn = (n: number): string => `Torpedoes destroyed by enemy fire: ${n}`;

/** 通算の命中率（core/kpi-record・systems/kpi-storage） */
export const KPI_EN = {
  none: 'Total 0',
  entry: (hits: number, shots: number, pct: number, min: number, max: number): string => `Total ${hits}/${shots} = ${pct}% (target ${min}-${max}%)`,
  legend: (maxDeg: number, total: number, added: number, perBand: number, saved: boolean): string =>
    `Total = all well-aimed shots (lead within ${maxDeg}°)${SEP}${total} in all (+${added} tonight)${SEP}judged at ${perBand} per band${saved ? '' : `${SEP}not saved`}`,
  historical: 'Historical mode: not counted in the all-time hit rate (that tunes Normal)',
  campaign: "This mission's torpedoes aren't counted in the all-time hit rate (it tunes the US PT campaign)",
  custom: 'Custom gear: not counted in the all-time hit rate (that tunes default gear)',
} as const;

/** 兵装の新しい道（ui/arms-lines の armsResultLineJa） */
export const ARMS_RESULT_EN = {
  ship: (rounds: number, hits: number): string => `Gun at ships ${count(rounds, 'round')} (${count(hits, 'hit')}, no effect)`,
  shipTransport: (rounds: number, hits: number, onTransport: number, sunk: boolean): string =>
    `Gun at ships ${count(rounds, 'round')} (${count(hits, 'hit')}, ${onTransport} on transport${sunk ? ', sunk' : ''})`,
  aa: (rounds: number, downs: number, suffix: string): string => `AA ${count(rounds, 'round')}, ${downs} down${suffix}`,
  allSeaplanes: (n: number): string => ` (${n === 1 ? 'seaplane' : 'seaplanes'})`,
  someSeaplanes: (n: number): string => ` (incl. ${count(n, 'seaplane')})`,
  allPatrol: (n: number): string => ` (${n === 1 ? 'patrol plane' : 'patrol planes'})`,
  somePatrol: (n: number): string => ` (incl. ${count(n, 'patrol plane')})`,
  torpedoes: (n: number, noShip: boolean): string => `${count(n, 'torpedo', 'torpedoes')}${noShip ? ' (no target)' : ''}`,
} as const;

// ---------- ボタン（config/menu-config の RESULT_*） ----------

export const RESULT_BUTTONS_EN = { list: 'Missions', retry: 'Retry', retrySub: 'Same mission · new night' } as const;

// ---------- 結果の画面の語（v0.13.6。日本語は config/result-layout-config） ----------

export const RESULT_SCREEN_EN = {
  log: 'Action log',
  logSub: 'All the numbers',
  close: 'Close log',
  listSub: 'Pick the next mission',
  night: 'How it went',
  record: 'Detailed record',
  safe: 'All hands safe',
  time: 'Time',
  ident: (no: number, total: number, title: string): string => `Mission ${no} / ${total}${SEP}${title}`,
} as const;
