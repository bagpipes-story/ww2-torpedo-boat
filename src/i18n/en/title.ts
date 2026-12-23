// Title の英語（v0.11.0 S1）。日本語は config/menu-config・title-layout-config・title-hint-config・achieved-config・store-layout-config・raid-menu-config と core/briefing の
// 任務の行の状態のまま（使う所で isEn() ? 英語 : 日本語 か pick(日本語, 英語)）。値の import は ./format だけ（R8）。字の幅は Menlo の 0.602 em で、作る時に収まらなければ
// 英語だけ縮める（0.8 倍まで＝tests/i18n-title が字の大きさの下限 16 px と幅を見る）。
import { SEP, count, pts } from './format';

const TYPES: Readonly<Record<string, string>> = {
  escort_vip: 'Escort',
  intercept_destroyer: 'Torpedo attack',
  barge_hunt: 'Barge hunt',
  recon_and_attack: 'Recon',
  rescue: 'Rescue',
  escort_convoy: 'Escort',
  patrol_and_evade: 'Patrol',
  evacuate_under_air_raid: 'Evacuation',
  attack_and_survive: 'Torpedo attack',
};

export const EN_TITLE = {
  /** タブの 2 行目 */
  tabSub: 'Tap to switch',
  tabSelected: 'Selected',
  /** 開いているタブの「選択中 ・ 達成 3/7」 */
  tabAchieved: (sub: string, done: number, total: number): string => `${sub}${SEP}Cleared ${done}/${total}`,
  /** 未解放のタブ（解放の条件＝米PT の 3 任務を帰投で。漂流・座礁で終えた任務は数えない＝Return。missions は 18 px で 16 px を割るので runs） */
  campaignLockedSub: (prereq: string, done: number, total: number): string => `Return from ${total} ${prereq} runs ${done}/${total}`,
  /** 任務の中身の頭（「Mission 3 / 7 · Torpedo attack · August 1, 1943」）と種類の語（missions_seed の type ごと。v0.13.3） */
  meta: (no: number, total: number, type: string, date: string): string => `Mission ${no} / ${total}${SEP}${TYPES[type] ?? type}${SEP}${date}`,
  condLabel: 'To clear',
  next: 'NEXT',
  cta: 'Briefing →',
  /** 任務の行の右の状態（出撃できる＝押すと Briefing・準備中の版） */
  statusPlayable: 'Briefing →',
  statusLater: (version: string): string => `Coming in ${version}`,
  /** 行の右上の印 */
  achieved: '✓ Cleared',
  /** 操作の一言（キャンペーンごと。無いキャンペーンは hint） */
  hint: 'Controls: stick (bottom left) drives · torpedo: bottom-right corner · gun: left of it · smoke: top right',
  hintByCampaign: {
    jp_hard: 'Controls: stick drives · torpedo: bottom-right (destroyers only) · gun: left of it · no smoke, stay dark and quiet',
  } as Readonly<Record<string, string>>,
  /** 下の 3 つの切り替え */
  diffNormal: 'Difficulty: Normal',
  diffHard: 'Difficulty: Hard',
  diffSub: 'Hard adds more enemies',
  histTitle: (on: boolean): string => `Historical mode: ${on ? 'On' : 'Off'}`,
  histSub: (on: boolean, evasion: number, dudPct: number | null): string => (!on ? 'Tap to switch' : dudPct === null ? `Enemy evasion ×${evasion}` : `Enemy evasion ×${evasion}${SEP}Duds ${dudPct}%`),
  markerTitle: (state: 'on' | 'off' | 'locked'): string => `Lead marker: ${state === 'on' ? 'On' : state === 'off' ? 'Off' : 'Locked'}`,
  markerSub: 'Not in historical mode',
  markerLockedSub: (left: number): string => `Unlocks in ${count(left, 'more mission')}`,
  /** 右上の「曲」「音」 */
  soundOn: 'Sound: On',
  soundOff: 'Sound: Off',
  soundSub: 'Unmute device',
  musicOn: 'Music: On',
  musicOff: 'Music: Off',
  /** 左上の入口 */
  store: 'Store',
  storePoints: (n: number, formatted: string): string => pts(n, formatted),
  raid: 'Raid',
  /** 届いた面（「届いた面 18 面」。200 × 80 のボタンの 18 px に収まる短い形） */
  raidReached: (stage: number): string => (stage === 1 ? 'Stage 1' : `Stages 1-${stage}`),
  /** 言語のボタン（英語の画面では題が「日本語」＝ src/i18n の外の字。2 行目） */
  langSub: 'Language',
} as const;
