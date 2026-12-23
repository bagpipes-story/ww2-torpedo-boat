// ストアの英語（v0.11.0 S2 は Briefing の「装備」の切り替え。S6 でストアの画面＝品の説明・札・主ボタン・殴り込みの味方の名と説明）。data/store.json は変えない（品は id ごと）。
// 値の import は ./format だけ（R8）。
import { NBSP, SEP, count, plural, pts } from './format';
import { classUpgradeRowsEn } from './store-raid';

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

// ---------- ストアの画面（v0.11.0 S6。scenes/store-scene・ui/store-entries-en・ui/store-texts-en） ----------

/** 品の説明（store.json の items の id ごと。日本語の desc_ja の英語。数は日本語と同じ物を含む＝tests/i18n-raid-store） */
export const STORE_DESC_EN: Readonly<Record<string, string>> = {
  fuel_tank: `Mission fuel allotment ×1.25 (never above a full tank). All 3 US boats (us_01 to us_07)`,
  smoke_large: `Smoke lasts 5${NBSP}s → 8${NBSP}s and recharges in 20${NBSP}s → 15${NBSP}s. The 3 US boats with smoke`,
  torp_mk13: `On the Mk 8 missions (us_02, us_04) carries Mk 13 instead (33.5${NBSP}kt, range 5,760${NBSP}m, 3% duds; the historical record). Elco 80 and Higgins`,
  torp_rack6: 'Torpedoes 4 → 6. Rack-launching Elco 80 and Higgins (us_02 to us_07)',
  gun_37mm: `37mm M4 in the bow (75 rds/min, 1 hit = 8 damage). Magazine 50 → 80. For the Elco 77 (us_01), which has no heavy gun. Sustained fire can sink transports (not other ships)`,
  gun_40mm: `40mm Bofors (75 rds/min, damage 8). Elco 77: new heavy gun; Elco 80, Higgins: 150 → 225 rds/min. Magazine +30. Hits barges, S-boats, planes and transports (no other ships)`,
  engine_tuned: `Top speed 39 → 41${NBSP}kt, acceleration ×1.1. Same fuel use at the same speed; quiet limit still 18${NBSP}kt. Elco 77 and Elco 80 (us_01 to us_06). The us_01 VIP boat speeds up too`,
  radar_so: `Shows ship positions only, as green rings (no type or course, nothing near land, the enemy can't tell). us_01, us_02. PTs got radar from mid-1943: not on these 2 nights`,
  crew_veteran: `A seasoned crew: gun reload 3.2${NBSP}s → 2.0${NBSP}s, extinguish hold 1${NBSP}s → 0.6${NBSP}s (casualty penalties unchanged). Fits every US boat`,
};

/** 魚雷の短い名（torpedoes.json の id ごと。ui/store-texts の torpedoShortName の英語＝「〜を積む」の句） */
export const TORPEDO_SHORT_EN: Readonly<Record<string, string>> = { us_mk13: 'Mk 13 torpedoes', us_mk8: 'Mk 8 torpedoes', us_mk15: 'Mk 15 torpedoes' };

/** 殴り込みの味方（store.json の allies の id ごと）: 名・短い名（補強は編成の画面の見出し）・説明 */
const ALLY_DD_TAIL = 'Fires torpedoes to both sides, then shells escort destroyers. Sunk by 2-3 main-gun hits or 1 Type 93 torpedo. Not lost if sunk';
/** 応急修理の段（v0.13.0 IP1。IP2 で 1 段ごとに元の船体の 0.5 倍を足す形に。data の desc_ja と同じ数＝tests/raid-dd-levels） */
const dcDesc = (prev: number, total: string, hull: string, before: string, after: string): string =>
  `Friendly destroyer hull ${total} of stock (Lv${prev} ${hull}; battleship main-gun hits to sink ${before} → ${after}). 1 Type 93 torpedo still sinks one. Always active once owned`;
/** 友軍艦の改装（v0.13.1 S2。data の desc_ja と同じ数＝tests/i18n-raid-store。名は「Dock N: → 艦級」） */
const REFIT_CLS_EN = { cl: 'light cruiser', ca: 'heavy cruiser', bb: 'battleship', av: 'seaplane tender' } as const;
const REFIT_DESC_EN = {
  cl: (n: number): string => `Refits Dock ${n}'s destroyer as a Cleveland-class light cruiser (no torpedoes): 6-inch guns vs enemy destroyers, light cruisers and tenders. Hull 900; 2 Type 93 torpedoes sink it`,
  ca: (n: number): string => `Refits Dock ${n}'s light cruiser as a Baltimore-class heavy cruiser (no torpedoes): 8-inch guns up to cruisers, and the flagship on stages where it is a heavy cruiser. Hull 1,100; 2 Type 93 torpedoes sink it`,
  bb: (n: number): string => `Refits Dock ${n}'s heavy cruiser as a North Carolina-class battleship: 16-inch guns up to battleships and the flagship; flagship hits cut the torpedoes still needed. Hull 2,200; 3 Type 93 torpedoes sink it. Pick 1: this or the seaplane tender`,
  av: (n: number): string => `Refits Dock ${n}'s heavy cruiser as the seaplane tender Curtiss: it trails your ships at a safe distance (and moves in with its 5-inch guns once they are gone) while 2 Black Cats drop flares and bombs to draw enemy lookouts and spot for your ships' guns. Pick 1: this or the battleship`,
} as const;
const refitRows = (): Record<string, { readonly name: string; readonly short: string; readonly desc: string }> => {
  const out: Record<string, { readonly name: string; readonly short: string; readonly desc: string }> = {};
  for (let n = 1; n <= 4; n++) {
    for (const t of ['cl', 'ca', 'bb', 'av'] as const) {
      const name = `Dock ${n}: ${REFIT_CLS_EN[t]}`;
      out[`raid_dock_${n}_${t}`] = { name, short: name, desc: REFIT_DESC_EN[t](n) };
    }
  }
  return out;
};
const squadDesc = (n: number): string => `Adds 1 squad of 3 PT boats. Choose up to ${n} squads in Setup (the doctrine assigns roles; board with [Switch]). Not lost if sunk (back for the next sortie)`;
export const RAID_ALLY_EN: Readonly<Record<string, { readonly name: string; readonly short: string; readonly desc: string }>> = {
  raid_squad_2: { name: 'Squad 2', short: 'Squad 2', desc: squadDesc(2) },
  raid_squad_3: { name: 'Squad 3', short: 'Squad 3', desc: squadDesc(3) },
  raid_squad_4: { name: 'Squad 4', short: 'Squad 4', desc: squadDesc(4) },
  raid_squad_5: { name: 'Squad 5', short: 'Squad 5', desc: squadDesc(5) },
  raid_squad_6: { name: 'Squad 6', short: 'Squad 6', desc: squadDesc(6) },
  raid_squad_7: { name: 'Squad 7', short: 'Squad 7', desc: squadDesc(7) },
  raid_squad_8: { name: 'Squad 8', short: 'Squad 8', desc: squadDesc(8) },
  raid_destroyer_1: { name: 'Destroyer 1', short: 'Destroyer 1', desc: `Adds 1 US destroyer (Fletcher class; automatic). ${ALLY_DD_TAIL}` },
  raid_destroyer_2: { name: 'Destroyer 2', short: 'Destroyer 2', desc: `Adds 1 more Fletcher (up to 2 per sortie). ${ALLY_DD_TAIL}` },
  raid_destroyer_3: { name: 'Destroyer 3', short: 'Destroyer 3', desc: `Adds 1 more Fletcher (up to 3 per sortie). ${ALLY_DD_TAIL}` },
  raid_destroyer_4: { name: 'Destroyer 4', short: 'Destroyer 4', desc: `Adds 1 more Fletcher (up to 4 per sortie). ${ALLY_DD_TAIL}` },
  raid_dd_far: {
    name: 'Long-range attack',
    short: 'Long-range attack',
    desc: `Friendly destroyers fire torpedoes from 3,800${NBSP}m, but only when lit (otherwise they close to 3,300${NBSP}m as before). Always active once owned`,
  },
  raid_dd_repair: {
    name: 'Damage control Lv1',
    short: 'Damage control Lv1',
    desc: `Friendly destroyer hull ×1.5 of stock (300 → 450; battleship main-gun hits to sink 2-3 → 3-4). 1 Type 93 torpedo still sinks one. Always active once owned`,
  },
  raid_dd_repair_2: { name: 'Damage control Lv2', short: 'Damage control Lv2', desc: dcDesc(1, '×2', '450 → 600', '3-4', '3-5') },
  raid_dd_repair_3: { name: 'Damage control Lv3', short: 'Damage control Lv3', desc: dcDesc(2, '×2.5', '600 → 750', '3-5', '4-7') },
  raid_dd_repair_4: { name: 'Damage control Lv4', short: 'Damage control Lv4', desc: dcDesc(3, '×3', '750 → 900', '4-7', '5-8') },
  raid_dd_repair_5: { name: 'Damage control Lv5', short: 'Damage control Lv5', desc: dcDesc(4, '×3.5', '900 → 1,050', '5-8', '6-9') },
  ...refitRows(),
  ...classUpgradeRowsEn(), // v0.13.1 IP3: 艦級の補強（i18n/en/store-raid）
};

/** ストアの画面の語（日本語は config/store-layout-config・config/trophy-config・ui/store-texts・ui/store-entries・scenes/store-scene のまま） */
export const STORE_EN = {
  title: 'Store',
  lead: 'Mission points become store points to trade for gear',
  tabGear: 'Boat gear',
  tabAlly: 'Raid',
  /** 題の代わりの一言（タブのある時） */
  leadTabbed: `Store${SEP}Mission and raid points buy boat gear and allies`,
  allyLead: `Store${SEP}Add squads, deploy and refit dock ships, upgrade each class`,
  back: '← Missions',
  backRaid: '← Setup',
  hint: 'Pick "Gear: Custom" in the briefing to use equipped gear (historical too)\nPoints and gear are saved only here (Safari and Home Screen app differ)',
  allyHint: (hit: string, escort: string, win: string): string =>
    `Raid nights earn points too (hit ${hit}${SEP}escort sunk ${escort}${SEP}victory ${win})\nPoints and allies are saved only here (Safari and Home Screen app differ)`,
  wallet: (n: number, formatted: string): string => pts(n, formatted),
  price: (n: number, formatted: string): string => pts(n, formatted),
  /** 足りない点（主ボタンの 2 行目） */
  shortBy: (n: number, formatted: string): string => `${pts(n, formatted)} short`,
  confirmSub: (n: number, formatted: string): string => `${pts(n, formatted)}${SEP}Tap again`,
  buy: 'Buy',
  confirm: 'Confirm',
  unequip: 'Unequip',
  equip: 'Equip',
  equipped: 'Equipped',
  unequipped: 'Unequipped',
  nowEquipped: 'Now equipped',
  nowUnequipped: 'Now unequipped',
  saveFailed: 'Could not save (private browsing or storage full). Nothing was bought',
  /** 殴り込みの味方 */
  owned: 'Owned',
  ownedSub: 'Choose it in Setup',
  upgradeOwnedSub: 'Always active',
  have: 'Owned',
  after: (name: string): string => `After ${name}`,
  buyFirst: (name: string): string => `Buy ${name} first`,
  /** 説明の 2 行目（効く任務・使う所） */
  worksIn: (ids: readonly string[]): string => `Works in: ${ids.join(', ')}`,
  worksInNone: 'Works in: none',
  usedSquad: 'Used in: Raid (squad count in Setup)',
  usedDestroyer: 'Used in: Raid (destroyer count in Setup)',
  /** 札の 2 行目（効き） */
  fuel: (f: number): string => `Fuel allotment ×${f}`,
  smoke: (d: number, c: number): string => `Smoke ${d}${NBSP}s${SEP}recharge ${c}${NBSP}s`,
  carries: (name: string): string => `Carries ${name}`,
  torpedoCount: (n: number): string => `${n}${NBSP}${plural(n, 'torpedo', 'torpedoes')}`,
  crew: (reload: string, douse: number): string => `Reload ${reload}${NBSP}s${SEP}douse ${douse}${NBSP}s`,
  gun: (label: string, rpm: number, add: number): string => `${label} +${rpm} rds/min${SEP}magazine +${add}`,
  engine: (kt: number, accel: number): string => `Top speed +${kt}${NBSP}kt${SEP}accel ×${accel}`,
  radar: (meters: string, sweep: number): string => `Ship range ${meters}${NBSP}m${SEP}sweep ${sweep}${NBSP}s`,
  /** 殴り込みの味方の札の 2 行目 */
  squadSub: (boats: number, upTo: number): string => `${boats} PT boats${SEP}up to ${count(upTo, 'squad')}`,
  destroyerSub: (torps: number, upTo: number): string => `${torps} torpedoes${SEP}up to ${upTo} ${plural(upTo, 'ship')}`,
  /** ご褒美（config/trophy-config の storeRewardJa・storeRewardProgressJa・STORE_REWARD_ACTION_JA） */
  rewardCard: (total: number): string => `Reward: all ${total} Hard${SEP}Hist.${SEP}Default`,
  rewardProgress: (done: number, total: number): string => `Trophies ${done}/${total}`,
  rewardAction: 'Reward',
} as const;

/** v0.13.1 S1: ストアの殴り込みのタブのドック（日本語は config/store-dock-config） */
export const DOCK_EN = {
  name: (n: number): string => `Dock ${n}`,
  cls: { dd: 'Destroyer', cl: 'Light cruiser', ca: 'Heavy cruiser', bb: 'Battleship', av: 'Seaplane tender' } as const,
  clsFull: { dd: 'Fletcher-class destroyer', cl: 'Cleveland-class light cruiser', ca: 'Baltimore-class heavy cruiser', bb: 'North Carolina-class battleship', av: 'Seaplane tender Curtiss' } as const,
  empty: 'Empty',
  deployed: 'Deployed',
  deploy: 'Deploy',
  confirm: 'Confirm',
  deployFirst: (name: string): string => `Deploy ${name} first`,
  ownedSub: 'Choose it in Setup',
  where: 'Used in: Raid (pick docks in Setup)',
  /** v0.13.1 S2: 配備したドックの説明（今の艦の値と働き＋次の改装の行） */
  deployedDesc: (n: number, cls: string, stats: string, role: string, next: string): string => `Dock ${n}${SEP}${cls}: ${stats}. ${role}\n${next}`,
  /** v0.13.1 IP3-4: 船体は艦級の応急修理込み・水上機母艦の機の数は搭載機数込み（日本語の dockStatsJa と同じ） */
  stats: (ship: 'dd' | 'cl' | 'ca' | 'bb' | 'av', torpedoes: number, hull: string, cats: number): string =>
    ship === 'dd' ? `${torpedoes}${NBSP}torpedoes, hull ${hull}` : ship === 'cl' ? `6-inch guns, hull ${hull}` : ship === 'ca' ? `8-inch guns, hull ${hull}` : ship === 'bb' ? `16-inch guns, hull ${hull}` : `${cats}${NBSP}Black Cats, hull ${hull}`,
  role: {
    dd: 'Moves on its own, shelling lit enemy destroyers.',
    cl: 'Shells destroyers, light cruisers and tenders. No torpedoes.',
    ca: 'Shells up to cruisers (and a CA flagship). No torpedoes.',
    bb: 'Shells battleships and the flagship; flagship hits cut the torpedoes still needed.',
    av: 'Trails your ships at a safe distance (moves in to fire once they are gone); its Black Cats drop flares and bomb enemy ships, drawing their lookouts and spotting for your ships.',
  } as const,
  next: {
    dd: 'Next refit: Cleveland-class light cruiser = 6-inch guns vs destroyers and light cruisers',
    cl: 'Next refit: Baltimore-class heavy cruiser = 8-inch guns up to cruisers',
    ca: 'Next refit (pick 1; final): battleship North Carolina = 16-inch guns incl. flagship / tender Curtiss = Black Cats',
    bb: 'Final refit (no more refits)',
    av: 'Final refit (no more refits)',
  } as const,
  refitted: 'Refitted',
  refitConfirm: 'Confirm refit',
  /** 主ボタンの題（「軽巡へ改装」。英語は矢印と艦級＝2 行目が値段。戦艦と水上機母艦は 2 つのボタンの 26 px） */
  refitTitle: (cls: string): string => `→ ${cls}`,
  refitState: (price: string): string => `Refit ${price}${NBSP}pts`,
  /** v0.13.1 IP4-1: 替える時の主ボタン（「駆逐艦にする」・「第 1 ドック ・ 無料」。艦級は STORE_RAID_EN.cls の短い名）と替えられる艦の行（艦級は編成の画面と同じ DD・CL…＝説明の幅に 4 つ収める） */
  switchTitle: (cls: string): string => `Use ${cls}`,
  switchSub: (n: number): string => `Dock ${n}${SEP}free`,
  fitsWhere: (classes: readonly string[]): string => `Swap via class tabs (free): ${classes.join(SEP)}`,
};
