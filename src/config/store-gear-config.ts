// ストアの「艇の装備」のタブの表（v0.13.7）: 品の種類（effect.kind から）と名・効きの数の名・品の絵と艇の上の付く所。
// ユーザーの要望（2026-12-23）「ストアの装備は今後増える可能性があります。」＝品を 1 つ足す手順:
//   (1) data/store.json の items に 1 件（形と値段の検査は config/store-data の V-S1〜V-S4。同じ鍵を触る 2 品目は V-S3 で止まる＝今 2 品目を足せるのは足し算の形〔重い砲 boat_gun_heavy〕だけ。
//       2 つ目の魚雷・もっと大きいタンクなどは、段〔殴り込みの強化のように requires〕か排他〔付けると前の品が外れる〕の規則を先に作る）
//   (2) 下の STORE_GEAR_ART に 1 行（id → 描き手の名と艇の上の付く所）と assets/store-gear-* に描き手（無い間は種類の印の付いた木箱の絵で、種類の付く所へ）
//   (3) 英語: i18n/en/store の STORE_SHORT_EN・STORE_NAME_EN・STORE_DESC_EN に 1 行ずつ（tests/i18n-raid-store が無い行を名指す）
//   (4) data のバイトの基準 tests/data-bytes と、任務ごとに効く品の表 tests/custom-loadout を更新
//   (5) 新しい effect.kind なら STORE_CATEGORY と ui/store-gains の case（足すまで型検査を通らない）
// 画面の側は何件でも同じ形（9 でも 30 でも。札の帯が横に払える）。値は見せ方だけ（ゲームの強さは data/*.json）。値の import なし（tests が node で読める）。
import type { StoreEffectKind, StoreItem } from '../core/store';

/** 品の種類（帯と札の並びの順） */
export type StoreCat = 'torp' | 'gun' | 'eng' | 'elec' | 'crew';
export const STORE_CATS: readonly StoreCat[] = ['torp', 'gun', 'eng', 'elec', 'crew'];
export const STORE_CATEGORY: Readonly<Record<StoreEffectKind, StoreCat>> = {
  mission_torpedo: 'torp',
  boat_torpedo_count: 'torp',
  boat_gun_heavy: 'gun',
  mission_fuel_factor: 'eng',
  boat_engine: 'eng',
  boat_smoke: 'elec',
  mission_radar: 'elec',
  boat_crew: 'crew',
};

/** 種類の名（英語は i18n/en/store-stage の STORE_STAGE_EN.cat） */
export const STORE_CAT_JA: Readonly<Record<StoreCat, string>> = { torp: '魚雷', gun: '機銃・砲', eng: '機関・燃料', elec: '電探・煙幕', crew: '乗員' };

/** 効きの数の名と単位（ui/store-gains が data から数を入れる） */
export type StoreGainKey = 'speed' | 'duds' | 'range' | 'torpedoes' | 'heavy' | 'magazine' | 'fuel' | 'top' | 'accel' | 'smoke' | 'recharge' | 'ship' | 'sweep' | 'reload' | 'douse';
export const STORE_GAIN_JA: Readonly<Record<StoreGainKey, readonly [label: string, unit: string]>> = {
  speed: ['雷速', 'kt'],
  duds: ['不発', '%'],
  range: ['射程', 'm'],
  torpedoes: ['魚雷', '本'],
  heavy: ['重い砲', '発/分'],
  magazine: ['弾倉', '発'],
  fuel: ['燃料の割当', ''],
  top: ['最大速力', 'kt'],
  accel: ['加速', ''],
  smoke: ['煙幕', '秒'],
  recharge: ['次の煙幕まで', '秒'],
  ship: ['映る距離', 'm'],
  sweep: ['掃引', '秒'],
  reload: ['弾倉交換', '秒'],
  douse: ['消火', '秒'],
};

/** 米の艇（図に描ける艇。並びは「積める艇」の順）と名（固有名詞＝どちらの言語も同じ） */
export type StoreBoatId = 'us_elco77' | 'us_elco80' | 'us_higgins78';
export const STORE_BOAT_IDS: readonly StoreBoatId[] = ['us_elco77', 'us_elco80', 'us_higgins78'];
export const STORE_BOAT_NAME: Readonly<Record<StoreBoatId, string>> = { us_elco77: 'Elco 77', us_elco80: 'Elco 80', us_higgins78: 'Higgins 78' };

/** はじめから立っている重い砲（boats.json の guns と同じ＝tests/store-gains が結ぶ）。図の艇に描き、艇の名の下の一言にも出す（売っている砲と同じ絵なので、買った物と取り違えない） */
export const STORE_STANDING_GUNS: Readonly<Record<StoreBoatId, readonly ('37mm' | '40mm')[]>> = { us_elco77: [], us_elco80: ['37mm', '40mm'], us_higgins78: ['40mm'] };

/**
 * 図に出す艇（品の boats の中だけ＝付かない艇に付けて見せない）: 砲の品は重い砲の無い Elco 77（買った砲がはっきり見える）、ほかは Elco 80、
 * どちらにも付かなければ品の艇のうち表の順の 1 つ目
 */
export function storeShownBoat(item: Pick<StoreItem, 'boats' | 'effect'>): StoreBoatId {
  const fits = STORE_BOAT_IDS.filter((b) => item.boats.includes(b));
  if (STORE_CATEGORY[item.effect.kind] === 'gun' && fits.includes('us_elco77')) return 'us_elco77';
  return fits.includes('us_elco80') ? 'us_elco80' : fits[0]!; // 図に描ける艇が 1 つはある（config/store-data の V-S2）
}

/**
 * 艇の上の付く所（艇の単位: 艇の長さ 800・原点は艇尾の喫水線・y は上へ）: 絵の床の中心 (x, y) と箱の幅 w（0 は箱を置かない＝架台の魚雷・乗員）・輪の中心の高さ cy と半径 rx・ry。
 * cut は船腹を開けて中に見せる（機関・燃料）、flip は左右を返す、look は箱の絵でない見せ方（dome レーダーの覆い・rack 架台の魚雷・crew 艦橋の 2 人）
 */
export interface StoreFit {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly flip?: true;
  readonly cut?: true;
  readonly look?: 'dome' | 'rack' | 'crew';
}
/** 品の絵: art は assets/store-gear-* の描き手の名（'' は木箱と種類の印） */
export interface StoreGearArt {
  readonly art: string;
  /** 艇の上の絵が札と違う時の描き手の名（左右を返す品の、字の無い絵） */
  readonly onBoat?: string;
  readonly fit: StoreFit;
}

/** 種類ごとの付く所（表に無い新しい品） */
export const STORE_FIT_BY_CAT: Readonly<Record<StoreCat, StoreFit>> = {
  torp: { x: 380, y: 74, w: 90, cy: 88, rx: 56, ry: 30 },
  gun: { x: 668, y: 84, w: 90, cy: 102, rx: 50, ry: 32 },
  eng: { x: 172, y: 11, w: 80, cy: 28, rx: 54, ry: 27, cut: true },
  elec: { x: 410, y: 190, w: 80, cy: 208, rx: 46, ry: 32 },
  crew: { x: 458, y: 140, w: 0, cy: 156, rx: 52, ry: 32, look: 'crew' },
};

/** 品の id → 絵と付く所（data/store.json の items の順） */
export const STORE_GEAR_ART: Readonly<Record<string, StoreGearArt>> = {
  fuel_tank: { art: 'fuel_tank', fit: { x: 306, y: 12, w: 96, cy: 29, rx: 58, ry: 27, cut: true } },
  smoke_large: { art: 'smoke_large', onBoat: 'smoke_fitted', fit: { x: 40, y: 52, w: 88, cy: 66, rx: 46, ry: 28, flip: true } },
  torp_mk13: { art: 'torp_mk13', fit: { x: 556, y: 0, w: 0, cy: 92, rx: 98, ry: 28, look: 'rack' } },
  torp_rack6: { art: 'torp_rack6', fit: { x: 380, y: 0, w: 0, cy: 84, rx: 98, ry: 28, look: 'rack' } },
  gun_37mm: { art: 'gun_37mm', fit: { x: 668, y: 82, w: 104, cy: 104, rx: 58, ry: 36 } },
  gun_40mm: { art: 'gun_40mm', fit: { x: 92, y: 53, w: 150, cy: 84, rx: 64, ry: 46, flip: true } },
  engine_tuned: { art: 'engine_tuned', fit: { x: 172, y: 11, w: 96, cy: 28, rx: 58, ry: 27, cut: true } },
  radar_so: { art: 'radar_so', fit: { x: 410, y: 226, w: 86, cy: 240, rx: 38, ry: 34, look: 'dome' } },
  crew_veteran: { art: 'crew_veteran', fit: { x: 458, y: 140, w: 0, cy: 156, rx: 52, ry: 32, look: 'crew' } },
};

/** 品の絵と付く所（表に無ければ木箱を種類の付く所へ） */
export function storeGearArt(item: Pick<StoreItem, 'id' | 'effect'>): StoreGearArt {
  return STORE_GEAR_ART[item.id] ?? { art: '', fit: STORE_FIT_BY_CAT[STORE_CATEGORY[item.effect.kind]] };
}
/** 札の順（種類 → 表の順・ご褒美は種類の中の最後）に使う種類の番号 */
export function storeCatIndex(item: Pick<StoreItem, 'effect'>): number {
  return STORE_CATS.indexOf(STORE_CATEGORY[item.effect.kind]);
}

/** 語（英語は i18n/en/store-stage の STORE_STAGE_EN） */
export const storeMissionNoJa = (nos: readonly number[]): string => `任務 ${nos.join('・')}`;
export const STORE_WORKS_JA = '効く任務';
export const STORE_FITS_JA = '積める艇';
/** 今の点で交換できる物が無い間だけ、一番近い（安い）品の印: 札と見出し */
export const STORE_NEXT_JA = '次';
export const STORE_GOAL_JA = '次の目標';
/** 図の艇の名と、その下の一言（立っている重い砲） */
export const storeShownBoatJa = (name: string): string => `図の艇: ${name}`;
export const storeStandingJa = (guns: readonly string[]): string => (guns.length === 0 ? '（標準は重い砲なし）' : `（${guns.join('・')} は標準装備）`);
