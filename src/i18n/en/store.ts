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

/** 品の名（store.json の items の id ごと。日本語の name_ja の英語。v0.11.0 S3b は Result のご褒美の行だけが読む＝ストアの画面は S6） */
export const STORE_NAME_EN: Readonly<Record<string, string>> = {
  fuel_tank: 'Extra fuel tank',
  smoke_large: 'Large smoke generator',
  torp_mk13: 'Mk 13 torpedoes (racks)',
  torp_rack6: '6 torpedo racks',
  gun_37mm: '37mm M4 cannon',
  gun_40mm: '40mm Bofors',
  engine_tuned: 'Engine overhaul (high-octane)',
  radar_so: 'SO radar',
  crew_veteran: 'Veteran crew',
};

/** Briefing の「装備: デフォルト／カスタム」のボタン */
export const LOADOUT_EN = {
  defaultTitle: 'Gear: Default',
  customTitle: 'Gear: Custom',
  defaultSub: 'Stock gear · Tap to switch',
  /** 入らない時の「ほか n」 */
  more: (n: number): string => `+${n} more`,
} as const;
