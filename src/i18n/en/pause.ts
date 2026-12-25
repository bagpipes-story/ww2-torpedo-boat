// 一時停止の画面の英語（v0.11.0 S2）。日本語は config/menu-config の PAUSE_*_JA と config/raid-hud-config の RAID_PAUSE_*_JA のまま（使う所で pick）。
// 音と曲のボタンは Title と同じ語（./title の EN_TITLE）。値の import は ./format だけ（R8）。
import { NBSP } from './format';

export const PAUSE_EN = {
  title: 'Paused',
  note: 'Clock, enemies, raids and fuel all stopped',
  resume: 'Resume',
  quit: 'Quit mission',
  quitSub: 'Hold 1 s → missions',
  /** 殴り込み（行き先は編成の画面） */
  raidQuit: 'Quit sortie',
  raidQuitSub: 'Hold 1 s → setup',
  raidNote: 'Dawn clock and both sides stopped',
  doctrineNote: 'A new doctrine applies to squads that have not started their attack run',
  /** 今の状態の升（v0.13.12。config/pause-config の PAUSE_CELL_JA と同じ鍵） */
  cell: {
    rescue: 'Rescue time', rescueAfter: 'After rescue', raid: 'Raid ends in', raidAfter: 'After raid', dawn: 'Dawn in', dawnAfter: 'After dawn',
    hp: 'Boat HP', leaderHp: 'Leader HP', crew: 'Crew', fuel: 'Fuel', torpedoes: 'Torpedoes', hits: 'Hits', kills: 'Kills', fire: 'Fire', engine: 'Engine hit',
    escorts: 'Escorts', boats: 'PT boats', squadTorpedoes: 'Torps left', allies: 'Allied ships',
  },
  unit: { torpedo: '', ship: '' },
  tag: { hard: 'Hard', hist: 'Historical mode', custom: 'Custom gear' },
  flag: (name: string, left: number): string => (left > 0 ? `Flagship ${name} · ${left} more ${left === 1 ? 'hit' : 'hits'}` : `Flagship ${name} · Sunk`),
  doctrine: (name: string): string => `Doctrine: ${name}`,
  chart: {
    head: 'Where you are', own: 'You', homeIn: 'Inside the home ring', home: (m: string): string => `Home ${m}${NBSP}m`,
    detect: (m: string): string => `Red ring: seen at ${m}${NBSP}m · Dots: track`,
    track: 'Dots: your track so far',
  },
  map: { head: 'Situation', flag: (m: string): string => `Flagship ${m}${NBSP}m`, note: 'Red enemy · Blue ally · Amber your squad' },
} as const;
