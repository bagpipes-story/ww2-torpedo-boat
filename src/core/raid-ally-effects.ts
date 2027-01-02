// 殴り込みの味方の補強の効きの形（core/raid-allies から分けた。v0.13.9）: 形ごとの値の型・艦級ごとの 5 本の鎖の並び・値の向き（小さいほど強い形）・段を比べる数。
// 読むのは core/raid-allies（ここの物を読み直せるように出している）と検査（config/raid-store-data）・当て方（config/raid-class-upgrades）・ストアの画面。Phaser 非依存・乱数なし。
// v0.14.0: 魚雷艇の補強 5 形（core/raid-boat-effects）と、強化の艦級 RaidUpgradeClass（魚雷艇 pt ＋ 友軍艦の 5 つの段）。
import { RAID_BOAT_UPGRADE_KINDS, isRaidBoatEffect, raidBoatEffectNumber, type RaidBoatEffect } from './raid-boat-effects';
import { RAID_TIER_IDS, type RaidTierId } from './raid-refit';

/**
 * 強化の艦級（v0.14.0）: 魚雷艇 pt か、友軍艦の段。pt は段ではない（ドックに入らない・改装の道に無い・世界の RAID_TIER_* の番号を持たない）＝RAID_TIER_IDS には足さない。
 * 並びは友軍艦の 5 つの後に pt（前の版の画面の選びの番号〔ui/store-path-model の packRaidView〕がそのまま読める）
 */
export type RaidUpgradeClass = 'pt' | RaidTierId;
export const RAID_UPGRADE_CLASSES: readonly RaidUpgradeClass[] = [...RAID_TIER_IDS, 'pt'];

/**
 * 補強の効き（v0.10.3）: ally_torpedo_range＝味方の駆逐艦が撃つ距離（raid.json の allies.torpedo_range_m を替える）・ally_hull_factor＝味方の艦級の船体
 * （enemies.json の艦級の記録＝駆逐艦は allies.enemy_id・ほかは allies.refits.<段>.enemy_id の hull_hp に掛ける）。
 * v0.13.1 IP3（U-A22）: ally_gun_rate・ally_gun_damage・ally_gun_dispersion＝艦級の記録の砲 gunId の毎分の発・1 発の被害・散布に掛ける・ally_black_cats＝母艦 1 隻のブラックキャットの数。
 * v0.13.1 IP3-3b（ユーザーの決め U-A25「魚雷にも耐える」）: 応急修理の torpedoHitsToSink＝その段の艦を沈める九三式の本数（raid.json の allies.refits.<段>.torpedo_hits_to_sink を替える。
 * 軽巡から上の段だけ・無ければ今の本数＝今は水上機母艦の鎖だけが持つ。検査は config/raid-store-data の V-S8）
 * v0.13.9 の 15 形（値と検査は config/raid-fittings-store-data・当て方は config/raid-class-upgrades。世界の規則は core/raid-fittings ほか）:
 *   駆逐艦 ally_sonar＝九三式を聞きつける距離 m・ally_cic＝主砲の散布と 10 本の魚雷の隣どうしの間隔（扇の全体の幅ではない）・ally_warhead＝命中 1 本を何本ぶんに数えるか
 *   軽巡 ally_flashless＝敵弾が当たる長さの倍率・ally_star_shell＝照らした艦へ撃つ友軍艦の砲の散布の倍率・ally_gun_reach＝砲の届く距離に足す m（gunId は見せる値の砲。記録の砲はみな延びる）
 *   重巡 ally_ready_ammo＝両用砲の毎分の発・ally_pump＝毎分直る船体の %・ally_ship_aa＝水上機を撃てる距離 m
 *   戦艦 ally_torpedo_hits＝沈むまでの九三式の本数・ally_second_battery＝別の的を撃つ両用砲の数・ally_power＝中破・大破で失う速力と砲を取り戻す割合
 *   水上機母艦 ally_cat_radar＝ブラックキャットの発進の秒と速さ・ally_cat_call＝旗艦を照らす間の秒・ally_cat_bomb＝爆弾 1 発の被害
 */
export type RaidAllyEffect =
  | { readonly kind: 'ally_torpedo_range'; readonly rangeM: number }
  | { readonly kind: 'ally_hull_factor'; readonly factor: number; readonly torpedoHitsToSink?: number }
  | { readonly kind: 'ally_gun_rate' | 'ally_gun_damage' | 'ally_gun_dispersion'; readonly gunId: string; readonly factor: number }
  | { readonly kind: 'ally_black_cats'; readonly count: number }
  | RaidFittingEffect
  | RaidBoatEffect;
/** v0.13.9 の追加装備の効き（上の表の 15 形） */
export type RaidFittingEffect =
  | { readonly kind: 'ally_sonar'; readonly hearM: number }
  | { readonly kind: 'ally_cic'; readonly gunId: string; readonly factor: number; readonly spreadDeg: number }
  | { readonly kind: 'ally_warhead' | 'ally_flashless' | 'ally_star_shell'; readonly factor: number }
  | { readonly kind: 'ally_gun_reach'; readonly gunId: string; readonly addM: number }
  | { readonly kind: 'ally_ready_ammo'; readonly gunId: string; readonly factor: number }
  | { readonly kind: 'ally_pump'; readonly pctPerMin: number }
  | { readonly kind: 'ally_ship_aa'; readonly rangeM: number }
  | { readonly kind: 'ally_torpedo_hits'; readonly hits: number }
  | { readonly kind: 'ally_second_battery'; readonly mounts: number }
  | { readonly kind: 'ally_power'; readonly keep: number }
  | { readonly kind: 'ally_cat_radar'; readonly launchS: number; readonly speedMps: number }
  | { readonly kind: 'ally_cat_call'; readonly everyS: number }
  | { readonly kind: 'ally_cat_bomb'; readonly damage: number };
export type RaidAllyEffectKind = RaidAllyEffect['kind'];
/** 説明の列の 2 つ目の数（config/raid-class-upgrades の raidUpgradeSecondBase・Value）が小さいほど強い形: CIC の魚雷の間隔・煙幕を次に張れるまでの秒（v0.14.0） */
export const RAID_SECOND_LOWER_IS_BETTER: ReadonlySet<RaidAllyEffectKind> = new Set<RaidAllyEffectKind>(['ally_cic', 'pt_smoke']);

/** 艦級ごとの 5 本の鎖の効きの形（並びが鎖の並び＝特別の強化 → 応急修理 → 追加装備 3 本。V-S10。v0.13.1 IP3・ユーザーの決め U-A22、v0.13.9 で 2 → 5。数でなく表の形） */
export const RAID_TIER_UPGRADE_KINDS: Readonly<Record<RaidTierId, readonly RaidAllyEffectKind[]>> = {
  dd: ['ally_torpedo_range', 'ally_hull_factor', 'ally_sonar', 'ally_cic', 'ally_warhead'],
  cl: ['ally_gun_rate', 'ally_hull_factor', 'ally_flashless', 'ally_star_shell', 'ally_gun_reach'],
  ca: ['ally_gun_damage', 'ally_hull_factor', 'ally_ready_ammo', 'ally_pump', 'ally_ship_aa'],
  bb: ['ally_gun_dispersion', 'ally_hull_factor', 'ally_torpedo_hits', 'ally_second_battery', 'ally_power'],
  av: ['ally_black_cats', 'ally_hull_factor', 'ally_cat_radar', 'ally_cat_call', 'ally_cat_bomb'],
};
/** 強化の艦級ごとの基本の 5 本の鎖（v0.14.0: 友軍艦の 5 つは上の表のまま・魚雷艇 pt を足した）。後の時代（core/raid-eras）の鎖は 1〜5 本で、形は data に出る順 */
export const RAID_CLASS_UPGRADE_KINDS: Readonly<Record<RaidUpgradeClass, readonly RaidAllyEffectKind[]>> = { ...RAID_TIER_UPGRADE_KINDS, pt: RAID_BOAT_UPGRADE_KINDS };
/** 効きの形の並び（前の 6 形 → v0.13.9 の 15 形を艦級の順に → v0.14.0 の魚雷艇の 5 形） */
export const RAID_ALLY_EFFECT_KINDS: readonly RaidAllyEffectKind[] = [
  'ally_torpedo_range', 'ally_hull_factor', 'ally_gun_rate', 'ally_gun_damage', 'ally_gun_dispersion', 'ally_black_cats',
  'ally_sonar', 'ally_cic', 'ally_warhead', 'ally_flashless', 'ally_star_shell', 'ally_gun_reach', 'ally_ready_ammo', 'ally_pump', 'ally_ship_aa',
  'ally_torpedo_hits', 'ally_second_battery', 'ally_power', 'ally_cat_radar', 'ally_cat_call', 'ally_cat_bomb', ...RAID_BOAT_UPGRADE_KINDS,
];
/**
 * 値が小さいほど強い効きの形（v0.13.9。散布・受ける敵弾・星弾の散布・発進の秒・旗艦を照らす間）。ほかは大きいほど強い。向きの表はこの 1 つだけ＝段の強さ（raidUpgradeStrength）・
 * 「1 つ前の段より強い」の検査（V-S8）・ストアの説明の数の「下がるほど良い」が読む
 */
export const RAID_LOWER_IS_BETTER: ReadonlySet<RaidAllyEffectKind> = new Set<RaidAllyEffectKind>(['ally_gun_dispersion', 'ally_cic', 'ally_flashless', 'ally_star_shell', 'ally_cat_radar', 'ally_cat_call']);

/** 効きの主な数（data の値そのまま。v0.13.9） */
export function raidEffectNumber(e: RaidAllyEffect): number {
  if (isRaidBoatEffect(e)) return raidBoatEffectNumber(e);
  switch (e.kind) {
    case 'ally_torpedo_range':
    case 'ally_ship_aa':
      return e.rangeM;
    case 'ally_black_cats':
      return e.count;
    case 'ally_sonar':
      return e.hearM;
    case 'ally_gun_reach':
      return e.addM;
    case 'ally_pump':
      return e.pctPerMin;
    case 'ally_torpedo_hits':
      return e.hits;
    case 'ally_second_battery':
      return e.mounts;
    case 'ally_power':
      return e.keep;
    case 'ally_cat_radar':
      return e.launchS;
    case 'ally_cat_call':
      return e.everyS;
    case 'ally_cat_bomb':
      return e.damage;
    default:
      return e.factor;
  }
}
