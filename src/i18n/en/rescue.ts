// 救助の任務（us_07「D-Day・生存者救助」）の英語（v0.11.0 S5）: ui/rescue-texts の 2 行目の出来事と常の文・4 行目の任務の行・呼びかけの頭・左上の時計・救助の時間の終わりの帯、
// 端の印・世界の札（群の人数・艦の名）、ui/rescue-result の Result の本文の 4 行と味方の艇の行・状況の頭・救助の時間の行。日本語は ui/rescue-texts・ui/rescue-result・
// config/rescue-hud-config のまま（使う所で isEn() ? 英語 : 日本語）。艦・艇・隊の名は data と記録の値ごとの表（無ければ一般の語）。値の import は src/i18n の中だけ（R8）。
// 昼の任務なので「夜明け」「空襲」と言わない（日本語と同じ）。数は日本語と同じ順（tests/i18n-us-s5）。
import { NBSP, SEP, count } from './format';
import { dirShortEn } from './hud';
import { OBJECTIVE_DONE_EN, OBJECTIVE_TAG_EN } from './objective';

const m = (n: number): string => `${n}${NBSP}m`;
const kt = (n: number): string => `${n}${NBSP}kt`;
const sec = (n: number): string => `${n}${NBSP}s`;

/** 艦・艇の名（missions_seed の rescue.ships の label_ja・friendly_boats.label_ja の値ごと） */
const NAME_EN: Readonly<Record<string, string>> = { フィッチ: 'Fitch', コリー: 'Corry', 味方の艇: 'Friendly boats' };
export const rescueNameEn = (ja: string): string => NAME_EN[ja] ?? 'Destroyer';
/** 隊の名（記録の name_short_ja＝telemetry の ptNames.nameJa の値ごと。単数。無ければ PT） */
const BOAT_EN: Readonly<Record<string, string>> = { Sボート: 'S-boat' };
export const rescueBoatEn = (ja: string): string => BOAT_EN[ja] ?? 'PT';
const boats = (ja: string, n: number): string => count(n, rescueBoatEn(ja));
/** 残りを拾う他艦（config/rescue-hud-config の RESCUE_OTHER_SHIPS_JA）と帰投の輪の呼び名（RESCUE_HOME_JA） */
export const RESCUE_OTHERS_EN = 'Hobson and Butler';
export const RESCUE_HOME_EN = 'the offshore rally point';

/** 2 行目の出来事（ui/rescue-texts の rescue*Ja） */
export const RESCUE_LINE_EN = {
  picked: (n: number, aboard: number, cap: number): string => `Picked up ${n}${SEP}Aboard ${aboard}/${cap}${aboard >= cap ? `${SEP}Full` : ''}`,
  transfer: (fitchJa: string, n: number, delivered: number): string => `${n} delivered to ${rescueNameEn(fitchJa)}${SEP}Total ${delivered}`,
  objective: (n: number): string => `${n} delivered${SEP}${OBJECTIVE_DONE_EN}`,
  objectiveFriendly: (n: number, k: number): string => `${n} delivered${SEP}${OBJECTIVE_DONE_EN}${SEP}${count(k, 'friendly boat')} coming to help`,
  shell: (n: number): string => `Shell near the survivors${SEP}${n} lost${SEP}Smoke to blind the battery`,
  seaShell: (n: number): string => `Battery shelling the survivors${SEP}${n} lost${SEP}Hurry and pick up`,
  mine: (dirJa: string, d: number, n: number): string => `Mine! ${n > 1 ? `${n} mines${SEP}` : ''}${dirShortEn(dirJa)} ${m(d)}${SEP}Outside the channel`,
  blow: (hp: number): string => `Mine hit! HP −${hp}${SEP}Use the channel`,
  sboat: (nameJa: string, n: number, dirJa: string, fitchJa: string, cover: number): string =>
    `${boats(nameJa, n)} from ${dirShortEn(dirJa)}${SEP}${rescueNameEn(fitchJa)}'s guns drive them off within ${m(cover)}`,
  retreat: (fitchJa: string, nameJa: string): string => `${rescueNameEn(fitchJa)}'s guns${SEP}The ${rescueBoatEn(nameJa)}s pulled back`,
  wave2: (nameJa: string, n: number, dirJa: string, fitchJa: string, cover: number): string =>
    `Second wave: ${boats(nameJa, n)} from ${dirShortEn(dirJa)}${SEP}${rescueNameEn(fitchJa)}'s guns drive them off within ${m(cover)}`,
} as const;

/** 常の文の本文（ui/rescue-texts の rescueStandingBodyJa） */
export const RESCUE_STANDING_EN = {
  transfer: (fitchJa: string, k: number): string => `Transferring to ${rescueNameEn(fitchJa)}${SEP}Keep ${kt(k)} or less in the ring`,
  pick: (n: number, k: number): string => `Picking up${SEP}${n} in this group${SEP}Keep ${kt(k)} or less`,
  full: (fitchJa: string): string => `Full${SEP}To ${rescueNameEn(fitchJa)}'s ring (use the channel)`,
  ring: (fitchJa: string, k: number): string => `${rescueNameEn(fitchJa)}'s ring${SEP}Transfer at ${kt(k)} or less (Quiet helps)`,
  near: (n: number, k: number): string => `${count(n, 'survivor')}${SEP}Ease in at ${kt(k)} or less (Quiet helps)`,
  done: `${OBJECTIVE_DONE_EN}${SEP}You may keep picking up`,
  aboard: (fitchJa: string): string => `Transfer at ${rescueNameEn(fitchJa)}'s ring or keep picking up (home counts too)`,
  plain: `To the survivors${SEP}Use the channel`,
} as const;

/** 4 行目の任務の行（ui/rescue-texts の rescueMissionLineJa。20 px で 556 px に縮んで 16 px 以上＝57 字まで: 渡したは Briefing の「Deliver … to Fitch」と同じくフィッチの名で「Fitch 42/40」・達成は「, go home」・海に は Water） */
export const objectiveRescueEn = (aboard: number, cap: number, delivered: number, objective: number, onWater: number): string =>
  `${OBJECTIVE_TAG_EN}${aboard >= cap ? 'Full' : 'Aboard'} ${aboard}/${cap}${SEP}Fitch ${delivered}/${objective}${delivered >= objective ? ', go home' : ''}${SEP}Water ${onWater}`;

/** 呼びかけの頭（ui/rescue-texts の rescueCallHeadJa。後ろは returnHomeEn） */
export const RESCUE_CALL_EN = { fuel: `Low fuel${SEP}`, over: `Rescue time over${SEP}`, delivered: (n: number): string => `${n} delivered${SEP}` } as const;
/** 左上の時計（ui/rescue-texts の rescueClockJa。20 px で 184 px の内） */
export const rescueClockEn = (reached: boolean, mss: string): string => (reached ? `Rescue +${mss}` : `Rescue ${mss}`);
/** 救助の時間の終わりの帯（ui/rescue-texts の rescueBannerLines） */
export const RESCUE_BANNER_EN = {
  title: 'Rescue time is over',
  rest: (friendlyJa: string | null, sboat: string): string => `${friendlyJa === null ? `Boats from ${RESCUE_OTHERS_EN}` : rescueNameEn(friendlyJa)} pick up the rest${sboat}`,
  sboatGone: (nameJa: string, dirJa: string): string => `${SEP}The ${rescueBoatEn(nameJa)}s head ${dirShortEn(dirJa)}`,
  aboard: (n: number, fitchJa: string): string => `Move the ${n} aboard to ${rescueNameEn(fitchJa)}, or take them home to ${RESCUE_HOME_EN}`,
  home: `Return to ${RESCUE_HOME_EN}`,
} as const;

/** 端の印のラベルの頭（config/rescue-hud-config の RESCUE_SURVIVOR_MARKER_JA・RESCUE_BATTERY_MARKER_JA） */
export const RESCUE_MARKER_EN = { survivors: 'Survivors', battery: 'Battery' } as const;
/** 世界の味方の艇の札（1 隻ごと＝単数。systems/friendly-boats-view） */
export const FRIENDLY_BOAT_LABEL_EN = 'Friendly boat';
/** 世界の群の札（systems/rescue-view の「N 名」） */
export const survivorsLabelEn = (n: number): string => `${n}${NBSP}${n === 1 ? 'man' : 'men'}`;

/** Result（ui/rescue-result） */
export const RESCUE_RESULT_EN = {
  toFitch: (fitchJa: string, n: number): string => `to ${rescueNameEn(fitchJa)} ${n}`,
  atHome: (n: number): string => `at home ${n}`,
  shelled: (n: number): string => `shelled ${n}`,
  sunk: (n: number): string => `went down ${n}`,
  aboard: (n: number): string => `aboard ${n}`,
  others: (n: number): string => `by others ${n}`,
  leftTo: (friendlyJa: string | null, n: number): string => `left to ${friendlyJa === null ? 'other ships' : rescueNameEn(friendlyJa).toLowerCase()} ${n}`,
  inWater: (n: number): string => `left in the water ${n}`,
  survivors: (parts: readonly string[]): string => `Survivors: ${parts.join(SEP)}`,
  friendly: (friendlyJa: string, k: number, n: number): string => `${rescueNameEn(friendlyJa)} (${k}) picked up ${n} (not counted as yours)`,
  hazard: (seen: number, placed: number, blown: number, shots: number, sea: number, hits: number): string =>
    `Mines: seen ${seen}/${placed}${SEP}hit ${blown}${SEP}Battery: ${shots} shells${sea > 0 ? `${SEP}${sea} at survivors` : ''}${SEP}hits ${hits}`,
  sboats: (nameJa: string, n: number, wave2: number, fight: string, fitchJa: string, retreated: number, retired: number, sunk: number): string =>
    `${rescueBoatEn(nameJa)}s ${n}${wave2 > 0 ? ` (second wave ${wave2})` : ''}: ${fight}driven off by ${rescueNameEn(fitchJa)} ${retreated}${SEP}repelled ${retired}${SEP}sunk ${sunk}`,
  fight: (passes: number, hits: number): string => `runs ${passes}${SEP}hits on you ${hits}${SEP}`,
  assumption: 'No S-boats actually came off Utah that morning (game scenario)',
  head: (delivered: number, objective: number): string => `Rescue: delivered ${delivered}/${objective}`,
  timeLeft: (s: number): string => `Rescue time: went home with ${sec(s)} left`,
  timeOver: (s: number, returned: boolean): string => `Rescue time over +${sec(s)}${returned ? `${SEP}Returned` : ''}`,
} as const;
/** tests だけが読む（表の鍵の一覧） */
export const RESCUE_EN_KEYS = { names: Object.keys(NAME_EN), boats: Object.keys(BOAT_EN) } as const;
