// 殴り込みの装備の時代の表（v0.14.0。data/store.json の raid_eras）の読み出しと Boot の検査 V-S11:
// V-S11 時代（ちょうど core/raid-eras の RAID_ERA_IDS の順・鍵は id・unlock_stage・name_ja・source・開く面は基本が 0 で、後の時代ほど大きい整数）と、時代を持つ補強の鎖
//   （鎖は 1 つの時代の中で閉じている＝前の品が補強なら同じ艦級・同じ時代・後の時代の鎖の頭は前の品 null）。鎖を時代ごとに分けるのは core/raid-allies の raidUpgradeChains。
// 魚雷艇の補強の id が任務の装備の品と重ならないことは V-S5（config/raid-store-data。持ち物は 1 つの財布で分け合う）が見る。window を読まない（tests と scripts から読める）。
import type { RaidAlly } from '../core/raid-allies';
import { RAID_ERA_IDS, type RaidEra } from '../core/raid-eras';

type Rec = Record<string, unknown>;
type Bad = (code: string, msg: string) => never;
const ERA_KEYS = ['id', 'unlock_stage', 'name_ja', 'source'] as const;
/** 開く面の上限（core/raid-progress の RAID_STAGE_CAP の手前） */
const STAGE_MAX = 998;

/** 時代の表（検査込み） */
export function readRaidEras(raw: unknown, bad: Bad): readonly RaidEra[] {
  if (!(Array.isArray(raw) && raw.length === RAID_ERA_IDS.length)) return bad('V-S11', `raid_eras はちょうど ${RAID_ERA_IDS.join('・')} の ${RAID_ERA_IDS.length} つ`);
  let before = -1;
  return raw.map((x: unknown, i): RaidEra => {
    const r = (typeof x === 'object' && x !== null && !Array.isArray(x) ? x : {}) as Rec;
    const at = `raid_eras[${i}]`;
    const ks = Object.keys(r);
    if (!(ks.length === ERA_KEYS.length && ERA_KEYS.every((k) => k in r))) bad('V-S11', `${at} の鍵はちょうど ${ERA_KEYS.join('・')}（今 ${ks.join('・') || 'なし'}）`);
    const id = RAID_ERA_IDS[i]!;
    if (r['id'] !== id) bad('V-S11', `${at}.id は ${id}（時代の順。今 ${String(r['id'])}）`);
    const u = r['unlock_stage'];
    if (!(typeof u === 'number' && Number.isInteger(u) && u > before && u <= STAGE_MAX && (i > 0 || u === 0))) return bad('V-S11', `${at}.unlock_stage は基本が 0・後の時代ほど大きい ${STAGE_MAX} までの整数（前の時代 ${before < 0 ? 'なし' : before}・今 ${String(u)}）`);
    before = u;
    if (!(typeof r['name_ja'] === 'string' && r['name_ja'] !== '')) bad('V-S11', `${at}.name_ja は空でない文字列`);
    if (!(typeof r['source'] === 'string' && r['source'].startsWith('design'))) bad('V-S11', `${at}.source は design で始める`);
    return { id, unlockStage: u, nameJa: r['name_ja'] as string };
  });
}

/** 時代の表と補強の鎖のつながり（V-S11）: 前の品が補強なら同じ艦級・同じ時代、後の時代の鎖の頭は前の品を持たない（面を勝つことだけが鍵） */
export function checkRaidEraChains(allies: readonly RaidAlly[], chains: readonly (readonly RaidAlly[])[], bad: Bad): void {
  for (const a of allies) {
    if (a.kind !== 'upgrade') continue;
    const req = a.requires === null ? undefined : allies.find((x) => x.id === a.requires);
    if (req?.kind === 'upgrade' && !(req.era === a.era && req.cls === a.cls)) bad('V-S11', `allies.${a.id}.requires（${req.id}）は同じ艦級・同じ時代の品（${String(a.cls)}・${a.era}。今 ${String(req.cls)}・${req.era}）`);
  }
  for (const c of chains) {
    const head = c[0]!;
    if (head.era !== 'base' && head.requires !== null) bad('V-S11', `allies.${head.id}.requires は null（${head.era} の鎖の最初の段＝${head.unlockStage} 面を勝てば交換できる。今 ${head.requires}）`);
  }
}

/** 検査済みの表の時代（画面の名と開く面） */
export function raidEraOf(eras: readonly RaidEra[], id: RaidEra['id']): RaidEra {
  return eras.find((e) => e.id === id)!;
}

/** 時代を読む（V-S11。無ければ基本） */
export function readAllyEra(raw: Rec, eras: readonly RaidEra[], L: string, bad: Bad): RaidEra {
  if (!('era' in raw)) return eras[0]!;
  const e = eras.find((x) => x.id === raw['era']);
  // 基本は鍵を置かない（同じ意味の書き方を 2 つ作らない）
  return e && e.id !== 'base' ? e : bad('V-S11', `${L}.era は ${RAID_ERA_IDS.slice(1).join('・')}（基本の品は鍵ごと置かない。今 ${String(raw['era'])}）`);
}
