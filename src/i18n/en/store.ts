// ストアの英語（v0.11.0 S2 は Briefing の「装備」の切り替えの分だけ。ストアの画面の英語は S5 で足す）。data/store.json は変えない（品は id ごと）。
// 値の import は ./format だけ（R8）。

/** 品の短い名（store.json の items の id ごと。日本語の short_ja の英語） */
export const STORE_SHORT_EN: Readonly<Record<string, string>> = {
  fuel_tank: 'Fuel',
  smoke_large: 'Big smoke',
  torp_mk13: 'Mk 13',
  torp_rack6: '6 racks',
  gun_37mm: '37mm',
  gun_40mm: '40mm',
  engine_tuned: 'Engine',
  radar_so: 'Radar',
  crew_veteran: 'Veterans',
};

/** Briefing の「装備: デフォルト／カスタム」のボタン */
export const LOADOUT_EN = {
  defaultTitle: 'Gear: Default',
  customTitle: 'Gear: Custom',
  defaultSub: 'Historical loadout · Tap to switch',
  /** 入らない時の「ほか n」 */
  more: (n: number): string => `+${n} more`,
} as const;
