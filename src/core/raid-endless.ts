// 殴り込みモードの 11 面からの伸び（v0.10.4 S3。ユーザーの感想 2026-12-08「ステージをクリアしていっても敵旗艦の耐久力が増えるだけなので、敵艦数が増えたり、戦艦の数が増えたりして欲しいです」）。
// data/raid.json の endless.steps（1 面に 1 つ: 艦を足すか、護衛の 1 隻を別の艦に替える）を最後の手作りの面に順に当てて 11 面からの艦隊を組む。steps の後（尾）は今までの伸び（旗艦の本数・速さ・之字）。
// 読みの補助は core/raid-data の物を受け取る（循環の import をしない＝型だけ import）。ほかの記録との突き合わせ（V-G10: 位置の間隔・待ち伏せの道・同じ艦の数）は config/raid-endless-data。
// 魚雷への射撃の上限は systems/raid-setup が raidEndlessDefenseFactor で当てる（1 口あたり 10 面以下・艦隊の合計は 10 面の比の内＝tests/raid-endless）。
// Phaser 非依存・起動時（1 夜の組み立て）にだけ呼ぶ（毎フレームは呼ばない＝配列を作ってよい）。
import type { RaidDataReader } from './raid-air-data';
import type { RaidEscortRule } from './raid-data';

type Rec = Record<string, unknown>;

/** 1 つの面の艦の数の上限の上限（V-G1。data の ships_max はこれ以下） */
export const RAID_SHIPS_CEIL = 24;
/** steps の数の上限（V-G1） */
export const RAID_ENDLESS_STEPS_MAX = 16;
/** 1 つの step が旗艦の沈む本数に足せる上限（V-G1。減らさない＝札の本数が面で戻らない） */
export const RAID_ENDLESS_STEP_HITS_MAX = 8;

/** 1 つの面の変化: 艦を足す（add）か、護衛の escort 番（1〜。0 は旗艦）を enemyId に替える（replace。位置はそのまま）。どちらか一方 */
export interface RaidEndlessStep {
  readonly nameJa: string;
  readonly add: RaidEscortRule | null;
  readonly replace: { readonly escort: number; readonly enemyId: string } | null;
  /** この面で旗艦の沈む本数に足す数（0〜） */
  readonly hitsAdd: number;
}

/** 11 面からの艦隊の伸び（endless の steps と上限） */
export interface RaidEndlessShips {
  readonly steps: readonly RaidEndlessStep[];
  /** 旗艦を含む艦の数の上限（どの面でも） */
  readonly shipsMax: number;
  /** 記録の id ごとの同じ艦の数の上限（史実で描ける数。旗艦も数える） */
  readonly classMax: ReadonlyMap<string, number>;
  /** steps の後の面の名（「〜 +k」） */
  readonly tailNameJa: string;
  /** 魚雷への射撃の艦隊の合計（口の数 × 倍率）の上限: 最後の手作りの面の合計 × この比 */
  readonly defenseFleetMaxRatio: number;
}

/** 11 面からの曲線を測る編成（sim.endless。標準の戦力は 10 面から 0%＝買い足した戦力で測る） */
export interface RaidEndlessSim {
  readonly squads: number;
  readonly destroyers: number;
  readonly upgrades: readonly string[];
  readonly doctrine: string;
  /** 面ごとの勝ちの減り方の帯（勝ち(10+k) ÷ 勝ち(10) が min^k〜max^k の間） */
  readonly decayMin: number;
  readonly decayMax: number;
  /** 銃撃で壊れた魚雷 ÷ 撃った魚雷 は最後の手作りの面 ＋ この点（%）の内 */
  readonly shotDownSlackPct: number;
}

export const RAID_ENDLESS_SHIP_KEYS = ['steps', 'ships_max', 'class_max', 'tail_name_ja', 'torpedo_defense_fleet_max_ratio'] as const;
const STEP_KEYS = ['name_ja', 'add', 'replace', 'flagship_hits_add', 'source'] as const;
const SIM_KEYS = ['squads', 'destroyers', 'upgrades', 'doctrine', 'decay_per_stage', 'shot_down_slack_pct', 'source'] as const;

/** endless の steps と上限（V-G1 の形: 1 面に 1 つの変化・add と replace はどちらか一方・本数は減らさない） */
export function raidEndlessShipsFromData(rd: RaidDataReader, el: Rec): RaidEndlessShips {
  const p = 'endless';
  const raw = el['steps'];
  if (!(Array.isArray(raw) && raw.length >= 1 && raw.length <= RAID_ENDLESS_STEPS_MAX)) return rd.bad(`${p}.steps は 1〜${RAID_ENDLESS_STEPS_MAX} 個`);
  const steps = raw.map((s, i): RaidEndlessStep => {
    const at = `${p}.steps[${i}]`;
    const r = rd.block({ s }, 's', STEP_KEYS, at);
    const hasAdd = r['add'] !== null;
    const hasRep = r['replace'] !== null;
    if (hasAdd === hasRep) rd.bad(`${at} は add か replace のどちらか一方（1 面に 1 つの変化）`);
    let add: RaidEscortRule | null = null;
    let replace: RaidEndlessStep['replace'] = null;
    if (hasAdd) {
      const a = rd.block(r, 'add', ['enemy_id', 'station'], `${at}.add`);
      const st = rd.block(a, 'station', ['bearing_deg', 'range_m'], `${at}.add.station`);
      add = { enemyId: rd.str(a, 'enemy_id', `${at}.add`), station: { bearingDeg: rd.num(st, 'bearing_deg', `${at}.add.station`, 0, 360), rangeM: rd.pos(st, 'range_m', `${at}.add.station`) } };
    } else {
      const rp = rd.block(r, 'replace', ['escort', 'enemy_id'], `${at}.replace`);
      replace = { escort: rd.num(rp, 'escort', `${at}.replace`, 1, RAID_SHIPS_CEIL, true), enemyId: rd.str(rp, 'enemy_id', `${at}.replace`) };
    }
    return { nameJa: rd.str(r, 'name_ja', at), add, replace, hitsAdd: rd.num(r, 'flagship_hits_add', at, 0, RAID_ENDLESS_STEP_HITS_MAX, true) };
  });
  const cm = el['class_max'];
  if (!(typeof cm === 'object' && cm !== null && !Array.isArray(cm) && Object.keys(cm).length > 0)) return rd.bad(`${p}.class_max は記録の id → 数`);
  const classMax = new Map<string, number>();
  for (const id of Object.keys(cm)) classMax.set(id, rd.num(cm as Rec, id, `${p}.class_max`, 1, RAID_SHIPS_CEIL, true));
  return {
    steps, shipsMax: rd.num(el, 'ships_max', p, 1, RAID_SHIPS_CEIL, true), classMax, tailNameJa: rd.str(el, 'tail_name_ja', p),
    defenseFleetMaxRatio: rd.num(el, 'torpedo_defense_fleet_max_ratio', p, 0.01, 2),
  };
}

/** sim.endless（V-G1 の形。編成の上限と方針の語は呼ぶ側が渡す） */
export function raidEndlessSimFromData(rd: RaidDataReader, sim: Rec, squadsMax: number, destroyersMax: number, doctrines: readonly string[]): RaidEndlessSim {
  const p = 'sim.endless';
  const r = rd.block(sim, 'endless', SIM_KEYS, p);
  const ups = r['upgrades'];
  if (!(Array.isArray(ups) && ups.every((x) => typeof x === 'string' && x !== '') && new Set(ups).size === ups.length)) return rd.bad(`${p}.upgrades は重ならない補強の id の配列（空でもよい）`);
  const doctrine = rd.str(r, 'doctrine', p);
  if (!doctrines.includes(doctrine)) rd.bad(`${p}.doctrine（${doctrine}）は ${doctrines.join(' / ')}`);
  const d = rd.block(r, 'decay_per_stage', ['min', 'max'], `${p}.decay_per_stage`);
  const decayMin = rd.num(d, 'min', `${p}.decay_per_stage`, 0.01, 0.99);
  const decayMax = rd.num(d, 'max', `${p}.decay_per_stage`, decayMin, 0.99);
  return {
    squads: rd.num(r, 'squads', p, 1, squadsMax, true), destroyers: rd.num(r, 'destroyers', p, 0, destroyersMax, true), upgrades: ups as string[], doctrine, decayMin, decayMax,
    shotDownSlackPct: rd.num(r, 'shot_down_slack_pct', p, 0, 100),
  };
}

/** steps の数を超えた分（尾の k'）。k は 面 − 手作りの面の数（1〜） */
export function raidEndlessTailK(s: RaidEndlessShips, k: number): number {
  return Math.max(0, k - s.steps.length);
}

/** 最後の手作りの面の護衛に最初の min(k, steps) 個の変化を順に当てた護衛（base は書き換えない）。replace は位置を保つ */
export function raidEndlessEscorts(base: readonly RaidEscortRule[], steps: readonly RaidEndlessStep[], k: number): RaidEscortRule[] {
  const out = base.slice();
  const n = Math.min(Math.max(0, k), steps.length);
  for (let i = 0; i < n; i++) {
    const st = steps[i]!;
    if (st.add !== null) out.push(st.add);
    else if (st.replace !== null) {
      const j = st.replace.escort - 1;
      const was = out[j];
      if (was === undefined) throw new Error(`endless.steps[${i}].replace.escort（${st.replace.escort}）はその面の護衛（${out.length} 隻）の外（core/raid-endless）`);
      out[j] = { enemyId: st.replace.enemyId, station: was.station };
    }
  }
  return out;
}

/** 旗艦の沈む本数に足す数: steps の間はその面までの hitsAdd の和、尾は 1 面ごとに tailHitsAdd */
export function raidEndlessHitsAdd(s: RaidEndlessShips, tailHitsAdd: number, k: number): number {
  let sum = 0;
  const n = Math.min(Math.max(0, k), s.steps.length);
  for (let i = 0; i < n; i++) sum += s.steps[i]!.hitsAdd;
  return sum + tailHitsAdd * raidEndlessTailK(s, k);
}

/** 面の名: steps の間は step の名、尾は「tailNameJa +k'」 */
export function raidEndlessNameJa(s: RaidEndlessShips, k: number): string {
  if (k >= 1 && k <= s.steps.length) return s.steps[k - 1]!.nameJa;
  return `${s.tailNameJa} +${raidEndlessTailK(s, k)}`;
}

/**
 * 魚雷への射撃の倍率の上限: 1 口あたりは最後の手作りの面の倍率 lastFactor（と面の倍率 baseFactor）を超えず、艦隊の合計（口の数 × 倍率）は 最後の手作りの面の合計（baseMouths × lastFactor）× maxRatio まで
 * （艦が増えれば口も増えるので、倍率を下げて合計を抑える。v0.10.3 IP1 の画面写しの 100 本中 42 本の再発を防ぐ）
 */
export function raidEndlessDefenseFactor(baseFactor: number, lastFactor: number, baseMouths: number, mouths: number, maxRatio: number): number {
  const perMouth = Math.min(baseFactor, lastFactor);
  if (!(mouths > 0)) return perMouth;
  return Math.min(perMouth, (lastFactor * baseMouths * maxRatio) / mouths);
}

/** 描いた船体（記録の長さ・幅 × 絵の倍率）と旗艦からの位置 */
export interface RaidHullAt {
  readonly lengthM: number;
  readonly beamM: number;
  readonly bearingDeg: number;
  readonly rangeM: number;
}

/** 旗艦からの位置（艦首の向きを 0° とした方位・距離）→ 前へ（along）・右舷へ（across）の m */
function stationXY(bearingDeg: number, rangeM: number): { along: number; across: number } {
  const a = (bearingDeg * Math.PI) / 180;
  return { along: rangeM * Math.cos(a), across: rangeM * Math.sin(a) };
}

/**
 * 2 隻の位置の余白（m。0 以上なら離れている）: 艦隊の進む向きに対して船体が −z・0・+z 度に向いた 3 つの姿で、前後か左右のどちらかで
 * 描いた船体の外形（回した長方形の半分の幅の和）より 2 × slackM 以上離れているか（位置を保つ遊び slackM の分は両方が寄りうる）
 */
export function raidStationClearance(a: RaidHullAt, b: RaidHullAt, slackM: number, zigzagDeg: number): number {
  const pa = stationXY(a.bearingDeg, a.rangeM);
  const pb = stationXY(b.bearingDeg, b.rangeM);
  const dAlong = Math.abs(pa.along - pb.along);
  const dAcross = Math.abs(pa.across - pb.across);
  let worst = Infinity;
  for (const th of [-zigzagDeg, 0, zigzagDeg]) {
    const c = Math.abs(Math.cos((th * Math.PI) / 180));
    const s = Math.abs(Math.sin((th * Math.PI) / 180));
    const halfAlong = (h: RaidHullAt): number => (h.lengthM / 2) * c + (h.beamM / 2) * s;
    const halfAcross = (h: RaidHullAt): number => (h.lengthM / 2) * s + (h.beamM / 2) * c;
    const m = Math.max(dAlong - halfAlong(a) - halfAlong(b), dAcross - halfAcross(a) - halfAcross(b)) - 2 * slackM;
    if (m < worst) worst = m;
  }
  return worst;
}

/** 奇襲と側面の隊が待つ弧（旗艦からの半径・艦首から測った方位の範囲。両舷） */
export interface RaidCorridorArc {
  readonly radiusM: number;
  readonly fromDeg: number;
  readonly toDeg: number;
}

/**
 * 待つ弧の上の静音の艇が護衛に見つからない余白（m）: 護衛ごとに、弧（両舷・stepDeg おき）の上の点への距離 − その護衛が静音の艇を見つける距離、の最小。
 * stations と detectM は同じ並び（旗艦は入れない）。負なら弧のどこかが護衛の見つける距離の内
 */
export function raidCorridorMargin(stations: readonly { readonly bearingDeg: number; readonly rangeM: number }[], detectM: readonly number[], arc: RaidCorridorArc, stepDeg: number): number {
  let worst = Infinity;
  const steps = Math.max(1, Math.ceil((arc.toDeg - arc.fromDeg) / stepDeg));
  for (let i = 0; i < stations.length; i++) {
    const p = stationXY(stations[i]!.bearingDeg, stations[i]!.rangeM);
    for (const side of [1, -1]) {
      for (let k = 0; k <= steps; k++) {
        const b = side * (arc.fromDeg + ((arc.toDeg - arc.fromDeg) * k) / steps);
        const q = stationXY(b, arc.radiusM);
        const m = Math.hypot(p.along - q.along, p.across - q.across) - detectM[i]!;
        if (m < worst) worst = m;
      }
    }
  }
  return worst;
}

/**
 * 「旗艦」の札を出す面か（v0.10.4 S3。ユーザーの決め U-A16: 18 面から大和型の武蔵が入る＝上から見ると大和と同じ形。systems/raid-flag-label）:
 * 手作りの面（1〜handmadeStages）の後の面で、旗艦（並びの 0 番）と同じ記録の艦が護衛にいる時だけ（手作りの 6〜9 面にも旗艦と同じ型の護衛はいるが、絵は前のまま）
 */
export function raidFlagLabelOn(stage: number, handmadeStages: number, enemyIds: readonly string[]): boolean {
  if (!(stage > handmadeStages)) return false;
  for (let i = 1; i < enemyIds.length; i++) if (enemyIds[i] === enemyIds[0]) return true;
  return false;
}
