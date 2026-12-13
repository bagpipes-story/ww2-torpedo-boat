// 夜の哨戒機（jp_02「孤島の哨戒」）の英語（v0.11.0 S4a）: 2 行目のモード 31〜34（発見と夜の出撃・捜索・去る・平常）・3 行目の空からの見え方・Result の 2 行。
// 日本語は ui/patrol-lines・ui/patrol-result-lines のまま（使う所で isEn() ? 英語 : 日本語）。旋回・爆撃進路・落下の句は夜明けの空襲と同じ（./hud の strike*En）。
// where は呼ぶ側が「NE 1200 m」（短い方角と距離）を組んで渡す。値の import は ./format だけ（R8）。
import { NBSP, SEP, count } from './format';

const m = (n: number): string => `${n}${NBSP}m`;
const kt = (n: number): string => `${n}${NBSP}kt`;
const sec = (n: number): string => `${n}${NBSP}s`;

export const PATROL_EN = {
  /** 発見と夜の出撃の接近（モード 31） */
  inbound: (radar: boolean, planes: number, where: string): string => `${radar ? 'Radar contact!' : 'Spotted!'} ${count(planes, 'plane')}${SEP}${where}${SEP}Full speed, turn at the drop`,
  /** 捜索（モード 32） */
  radar: (planes: number, where: string): string => `Caught on radar! ${count(planes, 'plane')}${SEP}${where}${SEP}Stopping won't hide you`,
  wake: (where: string, s: number): string => `Wake seen! Plane ${where}${SEP}Stop within ${sec(s)}`,
  sweep: (where: string, s: number): string => `Plane searching ${where}${SEP}Stop within ${sec(s)} (stopped = unseen)`,
  nowWake: (where: string, lockM: number): string => `Stop now! Plane ${where}${SEP}Wakes seen at ${m(lockM)}`,
  nowHull: (where: string, nearM: number): string => `Stop now! Plane ${where}${SEP}Moving hulls seen at ${m(nearM)}`,
  hold: (where: string): string => `Stay stopped${SEP}Plane ${where}${SEP}Stopped = unseen`,
  orbit: (s: number): string => `Plane searching nearby${SEP}Stay stopped ${sec(s)} more (moving = seen)`,
  /** 去る（モード 33） */
  lost: `Plane gave up and left${SEP}It will search again`,
  bombed: (bombs: number, hits: number, hp: string): string => `Plane leaving${SEP}${count(bombs, 'bomb')}, ${count(hits, 'hit')}${hp}${SEP}It will search again`,
  hp: (n: number): string => ` (HP −${n})`,
  /** 平常（モード 34。dir は全部の語） */
  normalRadar: (planes: number, dir: string): string => `On radar${SEP}${count(planes, 'plane')} coming from the ${dir}`,
  normalWake: (s: number, quietKt: number): string => `Wake showing${SEP}Plane here in ${sec(s)} (fades at ${kt(quietKt)} or less)`,
  normalOff: (tag: string): string => `${tag}Night patrol plane gone${SEP}Return home`,
  hunt: (s: number, quietKt: number): string => `Plane searching${SEP}Next sweep in ${sec(s)}${SEP}Above ${kt(quietKt)}, your wake draws it sooner`,
  /** 3 行目（空からの見え方。日本語の「空から ・ 」は「Air: 」＝20 px で日本語の一番長い文 約 424 px の内） */
  statusSortie: `Spotted${SEP}Full speed, turn at drop`,
  statusRadar: 'Air: on radar',
  statusWake: (d: number): string => `Air: wake seen at ${m(d)}`,
  statusHull: (d: number): string => `Air: moving hull seen at ${m(d)}`,
  statusDawn: 'Air: dawn raid (seen even stopped)',
  statusHidden: 'Air: stopped, unseen',
  /** Result の 2 行 */
  search: (passes: number, radar: number, wake: number, hides: number, found: string, cut: string): string =>
    `Night patrol plane: ${count(passes, 'search', 'searches')} (radar ${radar}${SEP}wake ${wake})${SEP}Hid ${hides}×${SEP}${found}${cut}`,
  foundAfterRadar: (n: number): string => `Spotted ${n}× (after radar)`,
  notFoundAfterRadar: 'Never spotted after radar',
  cut: (n: number): string => `${SEP}Cut short ${n}×`,
  bombNone: 'Night bombing: none',
  bombs: (bombs: number, hits: number, hp: string, dodge: string): string => `Night bombing: ${count(bombs, 'bomb')}, ${count(hits, 'hit')}${hp}${dodge}`,
  dodge: (list: string): string => `${SEP}Turn after drop ${list}${NBSP}s`,
} as const;
