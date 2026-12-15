// 大発掃討（us_03）の英語（v0.11.0 S5）: ui/hud-lines の大発の 2 行目（射撃・撃つ前の手引き・沿岸砲・逃げる・撃破と上陸）と平常の狩り場の手引き・Result の大発の行と本文の 1 行目・
// 4 行目の任務の行・世界の沿岸砲の札。日本語は ui/hud-lines・ui/result-body・ui/objective-specs・config/hunt-config のまま（使う所で isEn() ? 英語 : 日本語）。
// 組み立ては ui/barge-lines-en。値の import は src/i18n の中だけ（R8）。数は日本語と同じ順（tests/i18n-us-s5）。
import { NBSP, SEP } from './format';
import { dirsShortInOrderEn } from './hud';
import { OBJECTIVE_DONE_EN, OBJECTIVE_FAIL_EN, OBJECTIVE_TAG_EN } from './objective';

const m = (n: number): string => `${n}${NBSP}m`;
const kt = (n: number): string => `${n}${NBSP}kt`;
const sec = (n: number): string => `${n}${NBSP}s`;

/** 撃破の数（日本語の「撃破 a/b」） */
export const bargeKillsEn = (a: number, b: number): string => `Kills ${a}/${b}`;

/** 2 行目（ui/hud-lines の gunLine・bargeSightedLine・batteryLine・bargeRunLine・bargeEventLine） */
export const BARGE_LINE_EN = {
  fireFast: (k: number): string => `Firing${SEP}Too fast to hit${SEP}Max ${kt(k)}`,
  fireFar: (d: number, eff: number): string => `Firing${SEP}${m(d)}${SEP}Too far: ${m(eff)} max`,
  fire: (d: number, kills: string): string => `Firing${SEP}${m(d)}${SEP}${kills}`,
  lands: (s: number): string => `${SEP}Lands ${sec(s)}`,
  reload: (s: number, kills: string): string => `Reloading${SEP}${sec(s)} left${SEP}${kills}`,
  arc: `Out of arc${SEP}Turn broadside (not bow/stern)`,
  range: (r: number): string => `Out of range${SEP}Close to ${m(r)}`,
  smoke: `Smoke in the way${SEP}Can't fire`,
  unseen: `No barge in sight${SEP}Can't fire`,
  sightSeen: (d: number): string => `Barge ${m(d)}${SEP}Spotted!${SEP}Broadside, fire`,
  sightFast: (d: number, det: number, k: number): string => `Barge ${m(d)}${SEP}Fast! Seen at ${m(det)}${SEP}Max ${kt(k)}`,
  sightQuiet: (d: number, eff: number): string => `Barge ${m(d)}${SEP}Unseen${SEP}Broadside, fire at ${m(eff)}`,
  batteryFire: `Shore guns firing!${SEP}Leave the arc (go N) or smoke`,
  batteryArc: `In shore-gun arc${SEP}Go N before they see you`,
  run: (s: number, kills: string): string => `Barges run for shore${SEP}Land in ${sec(s)}${SEP}${kills}`,
  killed: (a: number, b: number): string => `Barge destroyed! ${a}/${b}`,
  landed: (n: number): string => `Barge landed${SEP}Got away (${n})`,
} as const;

/** 平常の狩り場の手引き（telemetry の bargeHint＝「大発は南の岸沿いを東から」の 2 つの 8 方位を書いてある順に） */
export function bargeHintEn(ja: string): string {
  const [shore, from] = dirsShortInOrderEn(ja);
  return `Barges come along the ${shore ?? 'S'} shore from the ${from ?? 'E'}`;
}

/** Result（ui/hud-lines の bargeResultLines・ui/result-body の大発の 1 行目） */
export const BARGE_RESULT_EN = {
  head: (sunk: number, total: number, quota: number, beached: number): string => `Barges destroyed ${sunk} / ${total} (quota ${quota}${SEP}landed ${beached})`,
  noShots: 'No gunfire',
  shots: (n: number, hits: number, pct: number, firstM: number, band: string): string => `Gun ${n} rounds${SEP}Hits ${hits} (${pct}%)${SEP}First fire at ${m(firstM)} (${band})`,
  noKills: 'No kills',
  killAt: (d: number): string => `Kills at ${m(d)}`,
  killRange: (a: number, b: number): string => `Kills at ${a}-${m(b)}`,
  seenAt: (d: number): string => `Barges saw you at ${m(d)}`,
  unseenTillFire: 'Unseen until you fired',
  unseen: 'Unseen',
  line2: (kill: string, seen: string, mgHits: number, mgDamage: number): string => `${kill}${SEP}${seen}${SEP}13mm hits ${mgHits} (HP −${mgDamage})`,
  noBattery: 'Shore guns: never in arc',
  battery: (s: number, shots: number, hits: number, damage: number): string => `Shore guns: in arc ${sec(s)}${SEP}${shots} shells${SEP}Hits ${hits} (HP −${damage})`,
} as const;

/** 任務の行（ui/objective-specs の BARGE_OBJECTIVE）: 「[Mission] Barge kills 2/3 · Landed 1 · Left 3」 */
export const OBJECTIVE_BARGE_EN = {
  done: (a: number, q: number, left: number): string => `${OBJECTIVE_TAG_EN}Barge kills ${a}/${q}${SEP}${OBJECTIVE_DONE_EN}${SEP}Left ${left}`,
  going: (a: number, q: number, beached: number, left: number, fail: boolean): string => `${OBJECTIVE_TAG_EN}Barge kills ${a}/${q}${SEP}Landed ${beached}${SEP}Left ${left}${fail ? `${SEP}${OBJECTIVE_FAIL_EN}` : ''}`,
} as const;

/** 世界の沿岸砲の札（config/hunt-config の BATTERY_LABEL） */
export const BATTERY_LABEL_EN = 'Shore battery';
