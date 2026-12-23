// 37mm・40mm で輸送船を沈める（v0.9.1 IP1。実機 1 回目のユーザーの要望 2026-12-01「機関砲で撃ち続けたら輸送船なら燃料誘爆か、機関部炎上などで沈められるようにしてほしい」と
// 問いの答え「積んでいれば常に（推奨）」）の純粋な規則: 艇の砲の重い組（boats.json の gun_battery.groups の ship_effective。40mm・37mm）の弾が輸送船（enemies.json の記録の
// gun_sinking を持つ艦＝ijn_transport）に当たるたび、輸送船の砲の被害（魚雷の hits_to_sink とは別の溜まり）に 1 発の被害 × 距離の倍率を足す。
//   距離の倍率: full_damage_m 以内は 1、far_damage_m で far_damage_factor、間は直線（遠いほど機関・燃料に届く弾が減る＝設計の既定）。
//   炎上（中破）: 溜まりが sink_damage × fire_fraction（v0.9.1 IP2 から 0.5＝船の HP の半分。実機 2 回目のユーザーの要望「HPが半分になった段階で煙を上げる」）に届いた命中で
//   1 回「輸送船が炎上！」（機関部の火災。乱数なし。中破の絵＝systems/ship-damage-fx もここから。v0.13.1 IP6）。
//   燃料の誘爆: 炎上の後の命中ごとに確率 min(blast_chance_max, (溜まり − 炎上の溜まり) × blast_chance_per_damage) で沈む（炎上の点で 0 から、溜まるほど上がる）。
//   機関部炎上で沈む: 溜まりが sink_damage に届けば必ず沈む（天井）。
// 乱数は seed+50 の系列（TRANSPORT_GUNFIRE_SEED_OFFSET。重い組を積む艇と gun_sinking の輸送船がいる世界だけが起動時に 1 回作る）。重い組の弾が輸送船に当たるたびにちょうど 1 回引く
// （炎上の前も天井の命中も・確率に依らない＝引く回数は当たった数だけ）。軽い組（20mm・12.7mm）の弾と、輸送船でない艦（駆逐艦・巡洋艦・戦艦・駆潜艇）は呼ぶ側が呼ばない＝今どおり効かない。
// Phaser 非依存・確保は create のほか無し。平方根は呼ぶ側（距離は命中の時だけ 1 回）。
import type { SeededRng } from './rng';

/** 乱数の系列 seed+50（+44 弾薬庫・+45 報告・+46 乱射・+47〜+49 救助＝core/night の注。系列は仕組みごとに 1 つ） */
export const TRANSPORT_GUNFIRE_SEED_OFFSET = 50;

/** 命中の結末: 何も起きない・炎上した（1 回）・燃料が誘爆して沈む・機関部炎上で沈む（天井） */
export const TG_NONE = 0;
export const TG_FIRE = 1;
export const TG_BLAST = 2;
export const TG_BURNT = 3;

export interface TransportGunfireParams {
  readonly fireDamage: number;
  readonly sinkDamage: number;
  readonly blastChancePerDamage: number;
  readonly blastChanceMax: number;
  readonly fullDamageM: number;
  readonly farDamageM: number;
  readonly farDamageFactor: number;
}

export interface TransportGunfireState {
  /** 溜まった被害（距離の倍率の後）・重い組の命中の数・炎上した・沈んだ結末（TG_BLAST・TG_BURNT。沈んでいなければ TG_NONE）・引いた回数 */
  damage: number;
  hits: number;
  burning: boolean;
  sunkBy: number;
  draws: number;
}

export function createTransportGunfire(): TransportGunfireState {
  return { damage: 0, hits: 0, burning: false, sunkBy: TG_NONE, draws: 0 };
}

/** 距離 m での 1 発の被害の倍率（full_damage_m 以内は 1・far_damage_m 以遠は far_damage_factor・間は直線） */
export function transportDamageFactor(p: TransportGunfireParams, rangeM: number): number {
  if (rangeM <= p.fullDamageM) return 1;
  if (rangeM >= p.farDamageM) return p.farDamageFactor;
  return 1 + ((p.farDamageFactor - 1) * (rangeM - p.fullDamageM)) / (p.farDamageM - p.fullDamageM);
}

/** 溜まり damage の時の、炎上の後の 1 発の誘爆の確率（炎上の前の溜まりは 0） */
export function transportBlastChance(p: TransportGunfireParams, damage: number): number {
  if (damage < p.fireDamage) return 0;
  return Math.min(p.blastChanceMax, (damage - p.fireDamage) * p.blastChancePerDamage);
}

/**
 * 重い組の弾 1 発が輸送船に当たった（沈んだ後は何もしない＝TG_NONE・引かない）。damage は組の 1 発の被害、rangeM は命中の時の艇から輸送船の距離。
 * 足す → 天井なら TG_BURNT → 炎上の閾に初めて届いたら TG_FIRE → 炎上の後なら誘爆を引く（TG_BLAST）。乱数はちょうど 1 回（沈んだ後を除く）
 */
export function hitTransportWithGun(s: TransportGunfireState, p: TransportGunfireParams, damage: number, rangeM: number, rng: SeededRng): number {
  if (s.sunkBy !== TG_NONE) return TG_NONE;
  const u = rng.next();
  s.draws++;
  s.hits++;
  s.damage += damage * transportDamageFactor(p, rangeM);
  if (s.damage >= p.sinkDamage) {
    s.burning = true;
    s.sunkBy = TG_BURNT;
    return TG_BURNT;
  }
  if (!s.burning) {
    if (s.damage < p.fireDamage) return TG_NONE;
    s.burning = true;
    return TG_FIRE;
  }
  if (u < transportBlastChance(p, s.damage)) {
    s.sunkBy = TG_BLAST;
    return TG_BLAST;
  }
  return TG_NONE;
}

// ---------- data の読み出し（enemies.json の記録の gun_sinking） ----------

const KEYS = ['fire_fraction', 'sink_damage', 'blast_chance_per_damage', 'blast_chance_max', 'full_damage_m', 'far_damage_m', 'far_damage_factor'] as const;

/** 検査込み（V-G1）: 鍵はちょうど KEYS と source、sink_damage > 0・0 < fire_fraction < 1（炎上の溜まり＝sink_damage × fire_fraction）、確率は 0 以上（上限は 0〜1）、0 ≤ full < far、倍率は 0〜1。無ければ null（その艦は砲で沈まない） */
export function transportGunfireParamsFromData(raw: unknown, at: string): TransportGunfireParams | null {
  if (raw === undefined || raw === null) return null;
  const bad = (msg: string): never => {
    throw new Error(`enemies.json の ${at}.gun_sinking: ${msg}（V-G1。core/transport-gunfire）`);
  };
  if (typeof raw !== 'object') return bad('object');
  const r = raw as Record<string, unknown>;
  for (const k of Object.keys(r)) if (k !== 'source' && !(KEYS as readonly string[]).includes(k)) bad(`知らない鍵 ${k}`);
  if (typeof r['source'] !== 'string' || !r['source'].startsWith('design')) bad('source は design で始める');
  for (const k of KEYS) if (typeof r[k] !== 'number' || !Number.isFinite(r[k] as number)) bad(`${k} は数`);
  const n = (k: (typeof KEYS)[number]): number => r[k] as number;
  if (!(n('sink_damage') > 0 && n('fire_fraction') > 0 && n('fire_fraction') < 1)) bad('sink_damage は正、fire_fraction は 0〜1 の間（両端を除く）');
  if (!(n('blast_chance_per_damage') >= 0 && n('blast_chance_max') >= 0 && n('blast_chance_max') <= 1)) bad('blast_chance_per_damage は 0 以上、blast_chance_max は 0〜1');
  if (!(n('full_damage_m') >= 0 && n('far_damage_m') > n('full_damage_m'))) bad('0 ≤ full_damage_m < far_damage_m');
  if (!(n('far_damage_factor') >= 0 && n('far_damage_factor') <= 1)) bad('far_damage_factor は 0〜1');
  return {
    fireDamage: n('sink_damage') * n('fire_fraction'),
    sinkDamage: n('sink_damage'),
    blastChancePerDamage: n('blast_chance_per_damage'),
    blastChanceMax: n('blast_chance_max'),
    fullDamageM: n('full_damage_m'),
    farDamageM: n('far_damage_m'),
    farDamageFactor: n('far_damage_factor'),
  };
}
