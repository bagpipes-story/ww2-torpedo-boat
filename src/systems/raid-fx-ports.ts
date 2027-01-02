// 殴り込みの出来事の口が呼ぶ絵の側の口（systems/raid-fx-bridge から分けた v0.13.9）: 絵の層（systems/raid-art）・水上機（raid-air-view）・ブラックキャット（raid-cat-view）・
// 砲口の点（raid-ships-view）。型と組の番号だけ＝Phaser 非依存（tests が偽物を渡す）。
/** 絵の層の口（systems/raid-art が満たす。無い間＝作る途中は何もしない） */
export interface RaidFxOut {
  /** 艦・味方の駆逐艦の砲の発射（砲口の閃光と大砲の音。v0.13.9: flash は閃光の大きさの倍＝無閃光火薬の軽巡だけ 1 未満） */
  muzzle(x: number, y: number, flash?: number, deg?: number, calMm?: number): void;
  /** 着弾の水柱（hit は艇・艦に当たった） */
  splash(x: number, y: number, hit: boolean): void;
  /** v0.13.16: 船体への着弾（火の玉と火花。無ければ splash の hit＝tests の偽物） */
  hullHit?(x: number, y: number, calMm: number): void;
  /** 魚雷が艦の船体に当たった（dud は不発＝小さい版。v0.13.9: size は水柱と爆発の大きさの倍＝大型弾頭だけ 1 より大きい） */
  torpedoHit(x: number, y: number, dud: boolean, size?: number): void;
  /** 艇（unit が艇の数より小さい）か味方の駆逐艦が沈み始めた */
  unitSunk(unit: number): void;
  /** 魚雷への射撃で魚雷が壊れた（壊れた所） */
  shotDown(x: number, y: number): void;
  /** v0.10.1 IP2: 主砲の発射（大きい閃光）と着弾（IP3: gunId＝砲の id で外れは高い水柱・直撃は爆発） */
  bigMuzzle(x: number, y: number, deg?: number, calMm?: number): void;
  bigSplash(x: number, y: number, hit: boolean, gunId: string): void;
  /** v0.13.9: 味方の艦 ally が水中聴音で舵を切り始めた・軽巡 ally が星弾で敵の艦 ship を照らした（無くてもよい＝tests の偽物） */
  sonarTurn?(ally: number): void;
  starShell?(ally: number, ship: number): void;
  /** v0.13.9: ブラックキャットが艇の求めで旗艦を照らした（catDrop のすぐ後。無くてもよい） */
  flagCall?(): void;
  /** v0.14.0: 魚雷艇のロケット弾（積んだ夜だけ。無くてもよい）: 隊 squad が斉射を始めた・枠 slot の 1 発が (x, y) の艇から出た・1 発が着いた（hit＝船体に当たった） */
  rocketSalvo?(squad: number): void;
  rocketLaunch?(slot: number, x: number, y: number): void;
  rocketImpact?(x: number, y: number, hit: boolean): void;
}

/**
 * v0.10.4 S2: 水上機の絵の口（systems/raid-air-view が満たす。機・照明弾・落ちる爆弾は絵が状態を読む＝ここは出来事の瞬間だけ）。hits は当たった艇の数（0 なら水柱）。
 * v0.10.4 S2b: 照明弾と投下の音・撃墜の見た目
 */
export interface RaidAirOut {
  bombImpact(x: number, y: number, hits: number): void;
  flare(x: number, y: number): void;
  bombRelease(x: number, y: number): void;
  planeDown(x: number, y: number): void;
}

/** v0.13.1 S2（U-A20）: ブラックキャットの絵の口（systems/raid-cat-view が満たす。機の位置は絵が状態を読む＝ここは発進と投下の瞬間だけ） */
export interface RaidCatOut {
  catLaunch(cat: number): void;
  /** 的の艦 ship の上で照明弾と爆弾を落とした（(x, y) は機の位置） */
  catDrop(cat: number, ship: number, x: number, y: number): void;
  /** v0.13.1 IP2: 爆弾 bomb が着いた（hit＝的の艦に当たった） */
  catBomb(cat: number, ship: number, bomb: number, hit: boolean): void;
}

/** 砲口の点（v0.13.9: flash は撃った艦の閃光の大きさの倍。muzzleOf が書く） */
export interface RaidMuzzlePoint {
  x: number;
  y: number;
  flash: number;
  /** v0.13.16: 撃つ向き（度。分からなければ NaN）と口径 mm（0 は分からない） */
  deg?: number;
  cal?: number;
}

/** v0.13.9: 味方の艦の別の砲の組（戦艦の両用砲指揮装置）の番号。muzzleOfGroup の艦の番号は敵の艦の後ろに味方の艦を続けて数える */
export const RAID_GROUP_BATTERY = 3;

/** 砲口の点の口（systems/raid-ships-view が満たす）: (x, y) にいる艦の出たばかりの弾の砲口を out へ（無ければ (x, y)） */
export interface RaidMuzzleAim {
  muzzleOf(x: number, y: number, out: RaidMuzzlePoint): RaidMuzzlePoint;
  /** v0.10.1 IP2: 艦 ship の砲の組 group（1＝priority・2＝main）の出たばかりの弾の砲口を out へ（無ければ (x, y)） */
  muzzleOfGroup(ship: number, group: number, x: number, y: number, out: { x: number; y: number; deg?: number; cal?: number }): { x: number; y: number; deg?: number; cal?: number };
}
