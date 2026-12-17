// 殴り込みの味方（v0.10.2）の表と殴り込みの夜の点（data/store.json の allies・raid_points）の読み出しと Boot の検査 V-S5〜V-S7。例外は鍵を名指す日本語（config/store-data と同じ作法）。
// V-S5 形（鍵はちょうど id・kind・name_ja・desc_ja・price・requires・source／id は空でなく重複せず、任務の装備の品 items の id とも重ならない＝持ち物 owned は 1 つの財布で分け合う／
//      kind は squad・destroyer／値段は正の整数／source は design）・V-S6 数と順（隊の品は raid.json の squads_max − squads_start 個・駆逐艦の品は destroyers_max 個＝全部買うとちょうど全戦力。
//      種類ごとに 1 本の鎖: 最初の品は requires が null、次の品は同じ種類の 1 つ前の品）・V-S7 raid_points（hit・escort_sunk・win は 0 以上の整数・source は design）。
// v0.10.3（ユーザーの決め U-A9）: kind upgrade（駆逐艦の補強）は鍵に short_ja・effect を足す。V-S8 補強（前の品は駆逐艦の品・効きの形は 2 つで 1 つずつ・
//      ally_torpedo_range の range_m は今の allies.lit_torpedo_range_m〔照らされている時の撃つ距離。v0.10.3 IP1〕より遠く味方の駆逐艦の魚雷の射程〔既定の速さ〕の内・ally_hull_factor の factor は 1 より大きく hull_hp × factor が整数）。
// v0.13.0 IP1（ユーザーの要望「駆逐艦の耐久力も1.5倍ずつ増えるように追加購入できるように…上限は5段階」）: 同じ効きの補強は段の鎖（応急修理 Lv1〜Lv5）にできる＝V-S8 は
//      効きの形ごとに 1 本の鎖（最初の段の前の品は駆逐艦の品・次の段は同じ効きの 1 つ前の段）で、段が上がるほど強い（range_m・factor が増える）。factor の船体は四捨五入
//      （config/raid-loadout の applyRaidUpgrades。300 × 3.375 = 1,012.5 → 1,013）なので「整数」の決まりは「hull_hp × factor が hull_hp より大きい有限の数」に替えた。
// 任務の装備の検査（V-S1〜V-S4）と組み立て（config/custom-loadout）はこの表を読まない＝任務の世界は変わらない。window を読まない（tests と scripts から読める）。
import type { GameData } from './game-data';
import { getTorpedoRecord } from './game-data';
import { getRaidRules, raidHullHp } from './raid-data';
import { getStoreCatalogue } from './store-data';
import {
  RAID_ALLY_COUNT_KINDS, RAID_ALLY_EFFECT_KINDS, RAID_ALLY_KINDS, raidUpgradeChains, raidUpgradeStrength, type RaidAlly, type RaidAllyCatalogue, type RaidAllyEffect, type RaidAllyKind, type RaidPointsRule,
} from '../core/raid-allies';

type Rec = Record<string, unknown>;

const ALLY_KEYS = ['id', 'kind', 'name_ja', 'desc_ja', 'price', 'requires', 'source'] as const;
/** 補強（kind upgrade。v0.10.3）は短い名と効きも持つ */
const UPGRADE_KEYS = [...ALLY_KEYS, 'short_ja', 'effect'] as const;
/** 効きの形ごとの鍵（kind を除く） */
const EFFECT_KEYS: Readonly<Record<RaidAllyEffect['kind'], readonly string[]>> = { ally_torpedo_range: ['range_m'], ally_hull_factor: ['factor'] };
const POINT_KEYS = ['hit', 'escort_sunk', 'win', 'source'] as const;

const isObj = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isDesign = (v: unknown): boolean => isStr(v) && v.startsWith('design');
const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function bad(code: string, msg: string): never {
  throw new Error(`store.json ${code}: ${msg}（v0.10.2 殴り込みの味方）`);
}

function exactKeys(r: Rec, keys: readonly string[], at: string, code: string): void {
  const ks = Object.keys(r);
  const extra = ks.filter((k) => !keys.includes(k));
  const missing = keys.filter((k) => !(k in r));
  if (extra.length > 0 || missing.length > 0) bad(code, `${at} の鍵はちょうど ${keys.join('・')}（余り ${extra.join('・') || 'なし'}・欠け ${missing.join('・') || 'なし'}）`);
}

/** 補強の効き（V-S8。範囲は data の今の値に照らす） */
function readEffect(data: GameData, raw: unknown, L: string): RaidAllyEffect {
  if (!isObj(raw)) return bad('V-S8', `${L}.effect は object`);
  const kind = raw['kind'];
  if (!(RAID_ALLY_EFFECT_KINDS as readonly unknown[]).includes(kind)) return bad('V-S8', `${L}.effect.kind は ${RAID_ALLY_EFFECT_KINDS.join('・')}（${String(kind)}）`);
  const k = kind as RaidAllyEffect['kind'];
  exactKeys(raw, ['kind', ...EFFECT_KEYS[k]], `${L}.effect`, 'V-S8');
  const al = getRaidRules(data).allies;
  if (k === 'ally_torpedo_range') {
    const torp = getTorpedoRecord(data, al.torpedoId);
    const maxM = torp.settings[torp.default_setting]!.range_m;
    const r = raw['range_m'];
    if (!(typeof r === 'number' && Number.isFinite(r) && r > al.litTorpedoRangeM && r <= maxM)) bad('V-S8', `${L}.effect.range_m は今の allies.lit_torpedo_range_m（${al.litTorpedoRangeM}）より遠く ${al.torpedoId} の射程（${maxM}）の内`);
    return { kind: k, rangeM: r as number };
  }
  const f = raw['factor'];
  const hp = raidHullHp(data, al.enemyId);
  if (!(typeof f === 'number' && Number.isFinite(f) && f > 1 && Math.round(hp * f) > hp)) bad('V-S8', `${L}.effect.factor は 1 より大きく、hull_hp（${hp}）× factor の四捨五入が hull_hp より大きい`);
  return { kind: k, factor: f as number };
}

function readAlly(data: GameData, raw: unknown, i: number, seen: Set<string>, itemIds: ReadonlySet<string>): RaidAlly {
  const at = `allies[${i}]`;
  if (!isObj(raw)) return bad('V-S5', `${at} は object`);
  exactKeys(raw, raw['kind'] === 'upgrade' ? UPGRADE_KEYS : ALLY_KEYS, at, 'V-S5');
  const id = raw['id'];
  if (!isStr(id)) return bad('V-S5', `${at}.id は空でない文字列`);
  if (seen.has(id)) bad('V-S5', `allies の id（${id}）が重複している`);
  if (itemIds.has(id)) bad('V-S5', `allies の id（${id}）が items の品と重なる（持ち物は 1 つの財布で分け合う）`);
  seen.add(id);
  const L = `allies.${id}`;
  const kind = raw['kind'];
  if (!(RAID_ALLY_KINDS as readonly unknown[]).includes(kind)) bad('V-S5', `${L}.kind は ${RAID_ALLY_KINDS.join('・')}（${String(kind)}）`);
  for (const k of ['name_ja', 'desc_ja']) if (!isStr(raw[k])) bad('V-S5', `${L}.${k} は空でない文字列`);
  if (!(isNonNegInt(raw['price']) && raw['price'] > 0)) bad('V-S5', `${L}.price は正の整数（点）`);
  const req = raw['requires'];
  if (!(req === null || isStr(req))) bad('V-S5', `${L}.requires は前の品の id か null`);
  if (!isDesign(raw['source'])) bad('V-S5', `${L}.source は design で始める（味方の値はみな設計値）`);
  const upgrade = kind === 'upgrade';
  if (upgrade && !isStr(raw['short_ja'])) bad('V-S5', `${L}.short_ja は空でない文字列`);
  return {
    id, kind: kind as RaidAllyKind, nameJa: raw['name_ja'] as string, descJa: raw['desc_ja'] as string, price: raw['price'] as number, requires: req as string | null,
    shortJa: upgrade ? (raw['short_ja'] as string) : (raw['name_ja'] as string), effect: upgrade ? readEffect(data, raw['effect'], L) : null,
  };
}

function readPoints(raw: unknown): RaidPointsRule {
  if (!isObj(raw)) return bad('V-S7', 'raid_points は object');
  exactKeys(raw, POINT_KEYS, 'raid_points', 'V-S7');
  for (const k of ['hit', 'escort_sunk', 'win']) if (!isNonNegInt(raw[k])) bad('V-S7', `raid_points.${k} は 0 以上の整数（点）`);
  if (!isDesign(raw['source'])) bad('V-S7', 'raid_points.source は design で始める');
  return { hit: raw['hit'] as number, escortSunk: raw['escort_sunk'] as number, win: raw['win'] as number };
}

/** V-S6: 数を足す種類ごとの数（全部買うとちょうど全戦力）と 1 本の鎖（最初は null・次は同じ種類の 1 つ前）。その後に V-S8: 補強は効きの形ごとに 1 本の段の鎖（v0.13.0 IP1） */
function checkChains(allies: readonly RaidAlly[], want: Readonly<Partial<Record<RaidAllyKind, number>>>): void {
  for (const kind of RAID_ALLY_COUNT_KINDS) {
    const list = allies.filter((a) => a.kind === kind);
    if (list.length !== want[kind]) bad('V-S6', `${kind} の品は ${want[kind]} 個（raid.json の上限まで。今 ${list.length} 個）`);
    list.forEach((a, k) => {
      const prev = k === 0 ? null : list[k - 1]!.id;
      if (a.requires !== prev) bad('V-S6', `allies.${a.id}.requires は ${prev === null ? 'null（最初の品）' : `${prev}（同じ種類の 1 つ前）`}（${String(a.requires)}）`);
    });
  }
  for (const chain of raidUpgradeChains(allies)) {
    chain.forEach((u, k) => {
      if (k === 0) {
        const req = allies.find((a) => a.id === u.requires);
        if (!req || req.kind !== 'destroyer') bad('V-S8', `allies.${u.id}.requires は駆逐艦の品（${String(u.requires)}）`);
        return;
      }
      const prev = chain[k - 1]!;
      if (u.requires !== prev.id) bad('V-S8', `allies.${u.id}.requires は同じ効き（${u.effect!.kind}）の 1 つ前の段 ${prev.id}（${String(u.requires)}）`);
      if (!(raidUpgradeStrength(u) > raidUpgradeStrength(prev))) bad('V-S8', `allies.${u.id} は 1 つ前の段 ${prev.id} より強い（range_m・factor が増える）`);
    });
  }
}

let cache: { src: unknown; cat: RaidAllyCatalogue } | null = null;

/** 殴り込みの味方の表と夜の点（検査込み。同じ data の物は 1 回だけ読む）。壊れていれば例外 */
export function getRaidAllyCatalogue(data: GameData): RaidAllyCatalogue {
  const raw = (data as unknown as Rec)['store'];
  if (cache && cache.src === raw) return cache.cat;
  if (!isObj(raw)) return bad('V-S5', 'gameData に store が無い（data/store.json）');
  const list = raw['allies'];
  if (!Array.isArray(list)) return bad('V-S5', 'allies は配列');
  const itemIds = new Set(getStoreCatalogue(data).items.map((x) => x.id));
  const seen = new Set<string>();
  const allies = list.map((x, i) => readAlly(data, x, i, seen, itemIds));
  const pl = getRaidRules(data).player;
  checkChains(allies, { squad: pl.squadsMax - pl.squadsStart, destroyer: getRaidRules(data).allies.destroyersMax });
  const cat: RaidAllyCatalogue = { allies, points: readPoints(raw['raid_points']) };
  cache = { src: raw, cat };
  return cat;
}

/** Boot の検査（1 回。壊れていれば Boot で止まる） */
export function validateRaidAllies(data: GameData): void {
  getRaidAllyCatalogue(data);
}

export function raidAllyById(cat: RaidAllyCatalogue, id: string): RaidAlly | undefined {
  return cat.allies.find((a) => a.id === id);
}
