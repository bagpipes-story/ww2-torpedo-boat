// 艦の傷みの絵（systems/ship-damage-fx）が世界から読む物の形と、砲で撃てる輸送船・味方の輸送船を同じ形に見せる口（v0.13.16 で分けた）。読むだけ。
/** 船体の絵（位置・向き・大きさ・見え方を読む。沈む絵の縮みと薄れもここから。書くのは色だけ） */
export type Hull = {
  readonly visible: boolean; readonly alpha: number; readonly x: number; readonly y: number; readonly rotation: number; readonly displayWidth: number; readonly displayHeight: number;
  setTint(color: number): unknown;
};

/** 艦 1 隻（任務の entities/destroyer がそのまま満たす。out は沈み始めたか去った・sinking は沈み始めた・gunShare は砲で失った割合＝殴り込みの艦と輸送船だけ） */
export interface DamagedShip {
  readonly sprite: Hull;
  readonly hitsTaken: number;
  readonly out: boolean;
  readonly sinking: boolean;
  readonly spec: { readonly hitsToSink: number };
  readonly gunShare?: number;
}

/** 37mm・40mm で傷んだ輸送船（v0.9.1 IP1・IP2。systems/transport-gunfire の溜まり）・味方の輸送船（jp_04。systems/world-landing） */
interface GunnedTransport { readonly index: number; readonly state: { readonly damage: number }; readonly p: { readonly sinkDamage: number } }
interface LandingTransport { readonly hull: Hull; readonly state: { readonly hits: number; readonly sinking: boolean }; readonly p: { readonly hitsToSink: number } }

/** 世界から読む物（MissionWorld がそのまま満たす） */
export interface ShipDamageWorldView {
  readonly destroyers: { readonly ships: readonly DamagedShip[] } | null;
  readonly arms?: { readonly tgun: GunnedTransport | null } | null;
  readonly landing?: LandingTransport | null;
}

/** 砲で撃てる輸送船（魚雷の本数に加えて、37mm・40mm の溜まりの割合も読む） */
export function gunnedShip(s: DamagedShip, tg: GunnedTransport): DamagedShip {
  return { sprite: s.sprite, spec: s.spec, get hitsTaken() { return s.hitsTaken; }, get out() { return s.out; }, get sinking() { return s.sinking; }, get gunShare() { return tg.state.damage / tg.p.sinkDamage; } };
}

/** 味方の輸送船（jp_04。絵は entities/ally-ship・状態は core/landing） */
export function landingShip(ld: LandingTransport): DamagedShip {
  return { sprite: ld.hull, spec: { hitsToSink: ld.p.hitsToSink }, get hitsTaken() { return ld.state.hits; }, get out() { return ld.state.sinking; }, get sinking() { return ld.state.sinking; } };
}
