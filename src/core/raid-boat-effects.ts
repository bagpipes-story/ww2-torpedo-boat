// 殴り込みの魚雷艇の補強（v0.14.0。ユーザーの要望「シナリオと殴り込みは別にしましょう。シナリオ購入分はシナリオでのみ装備可能。殴り込みはまた新しく購入。…５つ枠があるので、３つは既存の大型煙幕、MK13、機関で残り２つは
// 耐久力上昇とあと一つあなたの方で考えてください」）の効きの形: 機関・大型煙幕・Mk 13 魚雷・船体の補強・ロケット弾。艦級の補強と同じ段の鎖（core/raid-allies）で、買えば全部の隊のどの艇にも効く。
// 値は data/store.json の allies（検査は config/raid-boat-store-data）・当て方は config/raid-boat-upgrades（艇の記録・魚雷の記録・raid.json の player の写し）。Phaser 非依存・乱数なし。

export type RaidBoatEffect =
  /** 機関: 最大速力に足す kt と加速の倍率（任務の機関の整備 boat_engine と同じ当て方＝燃料の曲線の指数を保つ） */
  | { readonly kind: 'pt_engine'; readonly speedAddKt: number; readonly accelFactor: number }
  /** 大型煙幕: 張る実秒・次までの実秒（張り始めから）・隊ごとの煙の玉の数（0 は raid.json の player.smoke_pool のまま＝要る段だけが増やす） */
  | { readonly kind: 'pt_smoke'; readonly durationS: number; readonly cooldownS: number; readonly puffPool: number }
  /** 魚雷: 型と雷速 kt（雷速は data に無ければ型の記録の値） */
  | { readonly kind: 'pt_torpedo'; readonly torpedoId: string; readonly speedKt: number }
  /** 船体の補強: 艇の船体の HP（足す数ではなく合計） */
  | { readonly kind: 'pt_hull'; readonly hullHp: number }
  /**
   * ロケット弾: 1 夜に艇が撃てる斉射の数と、当たった護衛の砲と探照灯が止まる実秒。v0.14.0 の前半では値と鎖だけ
   * （出撃の写しの raid.json の player.rockets まで届く。撃つ世界の規則は次の段で足す＝それまでは夜に何も起きない）
   */
  | { readonly kind: 'pt_rocket'; readonly salvos: number; readonly suppressS: number };
export type RaidBoatEffectKind = RaidBoatEffect['kind'];

/** 魚雷艇の基本の 5 本の鎖（並びが鎖の並び。V-S10） */
export const RAID_BOAT_UPGRADE_KINDS: readonly RaidBoatEffectKind[] = ['pt_engine', 'pt_smoke', 'pt_torpedo', 'pt_hull', 'pt_rocket'];

export function isRaidBoatEffect(e: { readonly kind: string }): e is RaidBoatEffect {
  return (RAID_BOAT_UPGRADE_KINDS as readonly string[]).includes(e.kind);
}

/** 効きの主な数（段を比べる・画面の数。どれも大きいほど強い） */
export function raidBoatEffectNumber(e: RaidBoatEffect): number {
  switch (e.kind) {
    case 'pt_engine':
      return e.speedAddKt;
    case 'pt_smoke':
      return e.durationS;
    case 'pt_torpedo':
      return e.speedKt;
    case 'pt_hull':
      return e.hullHp;
    case 'pt_rocket':
      return e.salvos;
  }
}
