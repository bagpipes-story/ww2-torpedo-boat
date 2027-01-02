// 殴り込みのストアの艦級の補強の英語（v0.13.1 IP3。ユーザーの決め U-A22・U-A23）: data/store.json の allies の軽巡・重巡・戦艦・水上機母艦の補強 34 品の名と説明（id ごと）。
// 数は data の desc_ja と同じ（表の値を字で持つ＝日本語と同じ作法。tests/raid-class-upgrades が日本語の数を全部含むかを見る）。値の import は ./format だけ（R8）。
// v0.13.1 IP3-4: ストアの殴り込みのタブの艦級のタブ・見出し・強化の札・説明の列の数の語（STORE_RAID_EN。日本語は config/store-raid-config）。
import type { StoreTrackSecondKind, StoreTrackWords } from '../../config/store-raid-config';
import type { RaidAllyEffectKind, RaidUpgradeClass } from '../../core/raid-allies';
import type { RaidTierId } from '../../core/raid-refit';
import { NBSP, SEP, pts } from './format';

type AllyRowEn = { readonly name: string; readonly short: string; readonly desc: string };

const CLS = { cl: 'Light cruiser', ca: 'Heavy cruiser', bb: 'Battleship', av: 'Tender' } as const;
const CLS_LOWER = { cl: 'light cruiser', ca: 'heavy cruiser', bb: 'battleship', av: 'seaplane tender' } as const;
const TAIL = 'Always active once owned';
/** 2 段目からの「Lv{k-1} 」（Lv1 は空） */
const lv = (k: number): string => (k === 1 ? '' : `Lv${k - 1} `);

/** 応急修理の段（倍率と船体。data の desc_ja と同じ数。v0.13.1 IP3-3 の較正で軽巡・重巡・戦艦は 1 段 0.2 倍・水上機母艦は駆逐艦と同じ 0.5 倍） */
const FACTOR = {
  cl: ['1.2', '1.4', '1.6', '1.8', '2'],
  ca: ['1.2', '1.4', '1.6', '1.8', '2'],
  bb: ['1.2', '1.4', '1.6', '1.8', '2'],
  av: ['1.5', '2', '2.5', '3', '3.5'],
} as const;
const HULLS = {
  cl: ['900', '1,080', '1,260', '1,440', '1,620', '1,800'],
  ca: ['1,100', '1,320', '1,540', '1,760', '1,980', '2,200'],
  bb: ['2,200', '2,640', '3,080', '3,520', '3,960', '4,400'],
  av: ['800', '1,200', '1,600', '2,000', '2,400', '2,800'],
} as const;
/** 九三式で沈む本数（0 番目が今・k 番目が応急修理 Lv{k}。水上機母艦は v0.13.1 IP3-3b のユーザーの決め U-A25「魚雷にも耐える」で Lv3・4 は 3 本・Lv5 は 4 本） */
const SINK = { cl: [2, 2, 2, 2, 2, 2], ca: [2, 2, 2, 2, 2, 2], bb: [3, 3, 3, 3, 3, 3], av: [2, 2, 2, 3, 3, 4] } as const;
/** 応急修理 Lv{k} の九三式の句（本数が前の段と同じなら「still」・増えれば「now」と前の段まで） */
function sinkEn(t: keyof typeof CLS, k: number): string {
  const [was, now] = [SINK[t][k - 1]!, SINK[t][k]!];
  if (now === was) return `${now} Type 93 torpedoes still sink one.`;
  return `It now takes ${now} Type 93 torpedoes to sink one (${k === 1 ? 'stock' : `Lv${k - 1}`}: ${was}).`;
}
/** 速射（毎分の発/門）・超重量弾（威力）・射撃レーダー（散布 m）・搭載機数（機）の段の値（0 番目が今） */
const ROF = ['8', '9', '10', '12'];
const DAMAGE = ['95', '105', '114', '124'];
const SPREAD = ['300', '276', '258', '240'];
const CATS = ['2', '3', '4', '5', '6', '7'];

const DESC = {
  repair: (t: keyof typeof CLS, k: number): string =>
    `Every ${CLS_LOWER[t]} in your docks: hull ×${FACTOR[t][k - 1]} of stock (${lv(k)}${HULLS[t][k - 1]} → ${HULLS[t][k]}). ${sinkEn(t, k)} ${TAIL}`,
  rapid: (k: number): string =>
    `Every light cruiser in your docks loads its 6-inch guns faster (${lv(k)}${ROF[k - 1]} → ${ROF[k]} rounds/min per gun), sinking enemy destroyers, light cruisers and tenders sooner. ${TAIL}`,
  shell: (k: number): string => `Every heavy cruiser in your docks fires 8-inch super-heavy shells (${lv(k)}damage ${DAMAGE[k - 1]} → ${DAMAGE[k]}), sinking ships sooner (a CA flagship too). ${TAIL}`,
  radar: (k: number): string =>
    `Every battleship in your docks lays its 16-inch guns by radar (${lv(k)}spread ${SPREAD[k - 1]} → ${SPREAD[k]}${NBSP}m): more flagship hits cut the torpedoes still needed. ${TAIL}`,
  cats: (k: number): string => `Every seaplane tender in your docks carries 1 more Black Cat (${lv(k)}${CATS[k - 1]} → ${CATS[k]}, launched closer together): more flare and bomb runs. ${TAIL}`,
} as const;

/** 1 本の鎖の行（id は data と同じ: 1 段目は raid_<段>_<鍵>・2 段目から _<k>） */
function track(out: Record<string, AllyRowEn>, t: keyof typeof CLS, key: string, trackName: string, levels: number, desc: (k: number) => string): void {
  for (let k = 1; k <= levels; k++) {
    const name = `${CLS[t]} ${trackName} Lv${k}`;
    out[k === 1 ? `raid_${t}_${key}` : `raid_${t}_${key}_${k}`] = { name, short: name, desc: desc(k) };
  }
}

/** 艦級の補強の 34 行（i18n/en/store の RAID_ALLY_EN に足す） */
export function classUpgradeRowsEn(): Record<string, AllyRowEn> {
  const out: Record<string, AllyRowEn> = {};
  track(out, 'cl', 'rapid', 'rapid fire', 3, DESC.rapid);
  track(out, 'cl', 'repair', 'damage control', 5, (k) => DESC.repair('cl', k));
  track(out, 'ca', 'shell', 'super-heavy shells', 3, DESC.shell);
  track(out, 'ca', 'repair', 'damage control', 5, (k) => DESC.repair('ca', k));
  track(out, 'bb', 'radar', 'fire-control radar', 3, DESC.radar);
  track(out, 'bb', 'repair', 'damage control', 5, (k) => DESC.repair('bb', k));
  track(out, 'av', 'cats', 'Black Cats', 5, DESC.cats);
  track(out, 'av', 'repair', 'damage control', 5, (k) => DESC.repair('av', k));
  return out;
}

/** ドックの番号の並び（1 つは「Dock 2」・2 つから「Docks 2, 3」） */
const docksEn = (docks: readonly number[]): string => (docks.length === 1 ? `Dock ${docks[0]}` : `Docks ${docks.join(', ')}`);
/** 強化の値の語（日本語の STORE_TRACK_WORDS_JA と同じ分かれ: 札の 1 行の頭と尾・説明の列の数の名と単位） */
const WORDS: Readonly<Record<RaidAllyEffectKind, StoreTrackWords>> = {
  ally_torpedo_range: { card: ['Range ', `${NBSP}m`], stat: ['Range', 'm'] },
  ally_hull_factor: { card: ['Hull ', ''], stat: ['Hull', ''] },
  ally_gun_rate: { card: ['Rate ', '/min'], stat: ['Rate', 'per min'] },
  ally_gun_damage: { card: ['Damage ', ''], stat: ['Damage', ''] },
  ally_gun_dispersion: { card: ['Spread ', `${NBSP}m`], stat: ['Spread', 'm'] },
  ally_black_cats: { card: ['Planes ', ''], stat: ['Planes', ''] },
  // v0.13.9 の追加装備
  ally_sonar: { card: ['Hears ', `${NBSP}m`], stat: ['Hears a torpedo at', 'm'] },
  ally_cic: { card: ['Spread ', `${NBSP}m`], stat: ['5-inch spread', 'm'] },
  ally_warhead: { card: ['1 hit = ', ''], stat: ['One hit counts as', ''] },
  ally_flashless: { card: ['Hit by ', '%', 'Hits taken '], stat: ['Shell hits taken', '%'] },
  ally_star_shell: { card: ['Spread ', '%', 'Ally spread '], stat: ['Spread on the lit ship', '%'] },
  ally_gun_reach: { card: ['Range ', `${NBSP}m`], stat: ['6-inch range', 'm'] },
  ally_ready_ammo: { card: ['Rate ', '/min'], stat: ['5-inch rate', 'per min'] },
  ally_pump: { card: ['Heal ', '%/min'], stat: ['Hull back per minute', '%'] },
  ally_ship_aa: { card: ['AA ', `${NBSP}m`], stat: ['Anti-aircraft range', 'm'] },
  ally_torpedo_hits: { card: ['Sinks at ', ' hits'], stat: ['Type 93 hits to sink', ''] },
  ally_second_battery: { card: ['', ' mounts', 'Own aim: '], stat: ['Mounts on another target', ''] },
  ally_power: { card: ['Guns ', '%', 'Crippled guns '], stat: ['Guns when crippled', '%'] },
  ally_cat_radar: { card: ['Launch ', `${NBSP}s`], stat: ['Launch after', 's'] },
  ally_cat_call: { card: ['Every ', `${NBSP}s`, 'Flare every '], stat: ['Lights the flagship every', 's'] },
  ally_cat_bomb: { card: ['Damage ', ''], stat: ['Bomb damage', ''] },
  // v0.14.0 の魚雷艇
  pt_engine: { card: ['Speed ', `${NBSP}kt`, 'Top speed '], stat: ['Top speed', 'kt'] },
  pt_smoke: { card: ['Smoke ', `${NBSP}s`], stat: ['Smoke lasts', 's'] },
  pt_torpedo: { card: ['Speed ', `${NBSP}kt`], stat: ['Torpedo speed', 'kt'] },
  pt_hull: { card: ['Hull ', ''], stat: ['Hull', ''] },
  pt_rocket: { card: ['Salvos ', '', 'Salvos a night '], stat: ['Salvos a squad a night', ''] },
};
/** 説明の列の 2 つ目の数の名と単位（日本語の STORE_TRACK_SECOND_JA） */
const SECOND: Readonly<Record<StoreTrackSecondKind, readonly [string, string]>> = {
  ally_cic: ['Torpedo spacing', 'deg'], ally_power: ['Speed when crippled', '%'], ally_cat_radar: ['Air speed', 'kt'], ally_hull_factor: ['Type 93 hits to sink', ''],
  pt_smoke: ['Next smoke in', 's'], pt_rocket: ['Enemy guns silent for', 's'],
};

/** 時代の面をまだ勝っていない品（v0.14.0。日本語の storeStageLockedJa） */
const stageLocked = (stage: number): string => `Clear stage${NBSP}${stage} to unlock`;
const SHIP = { dd: 'Fletcher class', cl: 'Cleveland class', ca: 'Baltimore class', bb: 'North Carolina class', av: 'Curtiss (tender)' } as const;

/** ストアの殴り込みのタブの艦級と強化の行（v0.13.1 IP3-4。日本語は config/store-raid-config） */
export const STORE_RAID_EN = {
  /** 艦級のタブの題（113 px のタブ。20 px で 0.8 倍まで縮める） */
  cls: { dd: 'Destroyer', cl: 'Lt cruiser', ca: 'Hv cruiser', bb: 'Battleship', av: 'Tender' } as const,
  ship: SHIP,
  locked: 'Locked',
  chipSub: (level: number, levels: number): string => `Lv ${level}/${levels}`,
  header: (t: RaidUpgradeClass, open: boolean, docks: readonly number[], stage = 0): string => {
    if (stage > 0) return `${t === 'pt' ? 'PT boats' : SHIP[t]}${SEP}${stageLocked(stage)}`;
    if (t === 'pt') return `PT boats${SEP}Every squad`;
    const ship = SHIP[t];
    if (!open) return `${ship}${SEP}${t === 'dd' ? 'Deploy to unlock' : 'Refit to unlock'}`;
    return docks.length === 0 ? `${ship}${SEP}None in docks` : `${ship}${SEP}${docksEn(docks)}`;
  },
  /** 強化の名（説明の列の題） */
  track: {
    ally_torpedo_range: 'Long-range attack', ally_hull_factor: 'Damage control', ally_gun_rate: 'Rapid fire', ally_gun_damage: 'Super-heavy shells', ally_gun_dispersion: 'Fire-control radar', ally_black_cats: 'Black Cats',
    // v0.13.9 の追加装備
    ally_sonar: 'Sonar watch', ally_cic: 'Combat info center', ally_warhead: 'Big warhead',
    ally_flashless: 'Flashless powder', ally_star_shell: 'Star shells', ally_gun_reach: 'Mk 8 radar',
    ally_ready_ammo: 'Ready ammunition', ally_pump: 'Damage pumps', ally_ship_aa: 'VT fuze',
    ally_torpedo_hits: 'Torpedo defense', ally_second_battery: '5-inch director', ally_power: 'Backup power',
    ally_cat_radar: 'Search radar', ally_cat_call: 'PT guide radio', ally_cat_bomb: '1,000 lb bombs',
    pt_engine: 'Engine overhaul', pt_smoke: 'Large smoke generator', pt_torpedo: 'Mk 13 torpedoes', pt_hull: 'Hull armor', pt_rocket: 'Rockets',
  } as const satisfies Readonly<Record<RaidAllyEffectKind, string>>,
  /** 強化の札の短い名（狭い札で 16 px 以上に収まる 14 字まで） */
  card: {
    ally_torpedo_range: 'Long range', ally_hull_factor: 'Damage control', ally_gun_rate: 'Rapid fire', ally_gun_damage: 'Heavy shells', ally_gun_dispersion: 'Gun radar', ally_black_cats: 'Black Cats',
    ally_sonar: 'Sonar watch', ally_cic: 'CIC', ally_warhead: 'Big warhead',
    ally_flashless: 'Flashless', ally_star_shell: 'Star shells', ally_gun_reach: 'Mk 8 radar',
    ally_ready_ammo: 'Ready ammo', ally_pump: 'Pumps', ally_ship_aa: 'VT fuze',
    ally_torpedo_hits: 'Torp. defense', ally_second_battery: '5-in director', ally_power: 'Backup power',
    ally_cat_radar: 'Search radar', ally_cat_call: 'PT guide', ally_cat_bomb: '1,000 lb bombs',
    pt_engine: 'Engines', pt_smoke: 'Big smoke', pt_torpedo: 'Mk 13 torp.', pt_hull: 'Hull armor', pt_rocket: 'Rockets',
  } as const satisfies Readonly<Record<RaidAllyEffectKind, string>>,
  words: WORDS,
  second: SECOND,
  /** 応急修理の説明の沈む本数を、いま持っている水中防御の本数に（日本語の storeRepairSinkJa） */
  repairSink: (text: string, hits: number): string => text.replace(/\b\d+(?= Type 93 torpedoes still sink one)/, String(hits)),
  needs: (t: RaidTierId): string => (t === 'dd' ? 'Deploy Dock 1 first' : `Needs a ${CLS_LOWER[t]}`),
  /** v0.14.0: 時代の面をまだ勝っていない品の値段の所と、主ボタンの 2 行目 */
  stageLocked,
  stageNeeds: (stage: number): string => `Clear stage${NBSP}${stage} first`,
  /** IP3-4b: 最大の段・まだ届いていない艦級の主ボタン・財布の下の引いた点と交換の後の点 */
  max: 'Max',
  goto: (n: number): string => `Go to Dock ${n}`,
  spent: (n: number, f: string): string => `−${pts(n, f)}`,
  after: (n: number, f: string): string => `→ ${pts(n, f)}`,
};
