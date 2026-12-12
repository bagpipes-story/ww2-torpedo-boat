// 一時停止の画面の英語（v0.11.0 S2）。日本語は config/menu-config の PAUSE_*_JA と config/raid-hud-config の RAID_PAUSE_*_JA のまま（使う所で pick）。
// 音と曲のボタンは Title と同じ語（./title の EN_TITLE）。値の import は ./format だけ（R8）。

export const PAUSE_EN = {
  title: 'Paused',
  note: 'Mission paused (dawn clock, enemies, air raids and fuel all stop)',
  resume: 'Resume',
  quit: 'Quit mission',
  quitSub: 'Hold 1 s · back to missions',
  /** 殴り込み（行き先は編成の画面） */
  raidQuit: 'Quit sortie',
  raidQuitSub: 'Hold 1 s · back to setup',
  raidNote: 'Raid paused (dawn clock and enemies stop)',
  doctrineLabel: 'Doctrine (squads not yet attacking switch first)',
} as const;
