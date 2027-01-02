// 殴り込みの補強の段の鎖の検査（v0.14.0 で config/raid-store-data から分けた。中身は v0.13.0 IP1〜v0.13.9 のまま・魚雷艇 pt と時代 era を足した）:
// V-S8 (艦級, 時代, 効きの形) ごとに 1 本の鎖（最初の段の前の品は、基本の駆逐艦だけ駆逐艦の品・ほかは null。次の段は同じ鎖の 1 つ前の段）で、段が上がるほどゲームが使う値（raidUpgradeValue＝四捨五入込み）が強い。
// V-S10 艦級ごとの基本の鎖はちょうど RAID_CLASS_UPGRADE_KINDS の 5 本（その順）・後の時代の鎖は艦級と時代ごとに 5 本まで（無くてもよい）・1 本は RAID_UPGRADE_LEVELS_MAX 段まで。
// V-S11 時代と鎖のつながりは config/raid-era-data。例外は鍵を名指す日本語。window を読まない。
import type { GameData } from './game-data';
import { checkBoatChain } from './raid-boat-store-data';
import { raidUpgradeValue } from './raid-class-upgrades';
import { checkRaidEraChains } from './raid-era-data';
import { checkFittingChains } from './raid-fittings-store-data';
import { RAID_CLASS_UPGRADE_KINDS, RAID_LOWER_IS_BETTER, RAID_UPGRADE_CLASSES, RAID_UPGRADE_LEVELS_MAX, raidUpgradeChains, raidUpgradeStrength, type RaidAlly } from '../core/raid-allies';
import type { RaidRules } from '../core/raid-data';
import { RAID_ERA_IDS } from '../core/raid-eras';
import type { RaidTierId } from '../core/raid-refit';

type Bad = (code: string, msg: string) => never;
/** 艦級と時代ごとの鎖の上限（画面の枠は 5 つ） */
const CHAINS_MAX = 5;

/** 応急修理の鎖の九三式の本数（V-S8。v0.13.1 IP3-3b・U-A25）: 置くなら全部の段・段が上がって減らない・一番上の段は今の本数より多い */
function checkTorpedoHits(rules: RaidRules, chain: readonly RaidAlly[], bad: Bad): void {
  const hits = chain.map((u) => (u.effect?.kind === 'ally_hull_factor' ? u.effect.torpedoHitsToSink : undefined));
  if (hits.every((h) => h === undefined)) return;
  const head = chain[0]!;
  const miss = chain.find((_, k) => hits[k] === undefined);
  if (miss) bad('V-S8', `allies.${miss.id}.effect.torpedo_hits_to_sink が無い（${head.id} の鎖は全部の段に置く＝効くのは一番上の段だけ）`);
  for (let k = 1; k < chain.length; k++) if (hits[k]! < hits[k - 1]!) bad('V-S8', `allies.${chain[k]!.id}.effect.torpedo_hits_to_sink（${hits[k]!}）は 1 つ前の段の ${hits[k - 1]!} 以上`);
  const now = rules.allies.refits[head.tier as Exclude<RaidTierId, 'dd'>].torpedoHitsToSink;
  if (!(hits[hits.length - 1]! > now)) bad('V-S8', `${head.id} の鎖の torpedo_hits_to_sink は一番上の段で今の本数（${now}）より多い（全部同じなら置かない）`);
}

/** 鎖の最初の段の前の品（V-S8）。基本の駆逐艦だけは駆逐艦の品・ほかは null（その艦級へ届く・魚雷艇は初めから・後の時代は面を勝つ） */
function checkHead(allies: readonly RaidAlly[], u: RaidAlly, bad: Bad): void {
  if (u.cls !== 'dd' || u.era !== 'base') {
    if (u.requires !== null) bad('V-S8', `allies.${u.id}.requires は null（${String(u.cls)} の最初の段＝${u.cls === 'pt' ? '初めから' : 'その艦級へ改装すれば'}交換できる。今 ${String(u.requires)}）`);
    return;
  }
  const req = allies.find((a) => a.id === u.requires);
  if (!req || req.kind !== 'destroyer') bad('V-S8', `allies.${u.id}.requires は駆逐艦の品（${String(u.requires)}）`);
}

/** 段の鎖 1 本（V-S8） */
function checkChain(data: GameData, rules: RaidRules, allies: readonly RaidAlly[], chain: readonly RaidAlly[], bad: Bad): void {
  checkTorpedoHits(rules, chain, bad);
  checkBoatChain(chain, (msg) => bad('V-S8', msg));
  checkHead(allies, chain[0]!, bad);
  for (let k = 1; k < chain.length; k++) {
    const u = chain[k]!;
    const prev = chain[k - 1]!;
    if (u.requires !== prev.id) bad('V-S8', `allies.${u.id}.requires は同じ効き（${u.effect!.kind}）の 1 つ前の段 ${prev.id}（${String(u.requires)}）`);
    const e = u.effect!;
    const e0 = chain[0]!.effect!;
    if ('gunId' in e && 'gunId' in e0 && e.gunId !== e0.gunId) bad('V-S8', `allies.${u.id}.effect.gun_id は鎖の最初の段 ${chain[0]!.id} と同じ砲 ${e0.gunId}（効くのは一番上の段だけ＝違う砲なら下の段の効きが消える。今 ${e.gunId}）`);
    if (!(raidUpgradeStrength(u) > raidUpgradeStrength(prev))) bad('V-S8', `allies.${u.id} は 1 つ前の段 ${prev.id} より強い（range_m・count・factor が増える・散布などの小さいほど強い形は減る）`);
    const v = raidUpgradeValue(data, rules, u);
    const v0 = raidUpgradeValue(data, rules, prev);
    if (!(RAID_LOWER_IS_BETTER.has(e.kind) ? v < v0 : v > v0)) bad('V-S8', `allies.${u.id} の値 ${v} は 1 つ前の段 ${prev.id} の ${v0} より強い（散布などは小さく・ほかは大きく。船体・被害・散布は四捨五入した値で比べる）`);
  }
  if (chain.length > RAID_UPGRADE_LEVELS_MAX) bad('V-S10', `allies.${chain[0]!.id} の鎖は ${RAID_UPGRADE_LEVELS_MAX} 段まで（今 ${chain.length} 段）`);
}

/** 補強の鎖の全部（V-S8・V-S10・V-S11） */
export function checkRaidUpgradeChains(data: GameData, rules: RaidRules, allies: readonly RaidAlly[], bad: Bad): void {
  const chains = raidUpgradeChains(allies);
  checkRaidEraChains(allies, chains, bad);
  checkFittingChains(chains, (msg) => bad('V-S8', msg));
  for (const chain of chains) checkChain(data, rules, allies, chain, bad);
  for (const cls of RAID_UPGRADE_CLASSES) {
    for (const era of RAID_ERA_IDS) {
      const kinds = chains.filter((c) => c[0]!.cls === cls && c[0]!.era === era).map((c) => c[0]!.effect!.kind);
      const want = RAID_CLASS_UPGRADE_KINDS[cls];
      if (era === 'base' && !(kinds.length === want.length && kinds.every((k, i) => k === want[i]))) bad('V-S10', `${cls} の補強の鎖はちょうど ${want.join(' → ')} の順（今 ${kinds.join(' → ') || 'なし'}）`);
      if (era !== 'base' && kinds.length > CHAINS_MAX) bad('V-S10', `${cls} の ${era} の補強の鎖は ${CHAINS_MAX} 本まで（今 ${kinds.length} 本）`);
    }
  }
}
